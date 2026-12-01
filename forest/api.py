"""JPEG → 21 nokta → kullanıcı tarafından eğitilmiş sınıf tahmini."""

from contextlib import asynccontextmanager
from io import BytesIO
import logging
from threading import Lock
from time import perf_counter

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from .settings import FEATURE_COUNT, FEATURE_VERSION, GESTURE_MODEL, LABELS, LANDMARK_MODEL, WEB

MAX_BYTES = 220_000
MAX_SIDE = 640


class Prediction(BaseModel):
    label: str
    confidence: float = Field(ge=0, le=1)
    processing_ms: float = Field(ge=0)
    has_hand: bool


class Predictor:
    def __init__(self):
        import joblib
        import numpy as np

        from .features import HandFeatures, asset_digest

        # Yalnızca bu projenin ürettiği, güvenilir joblib dosyasını yükle.
        bundle = joblib.load(GESTURE_MODEL)
        self.model = bundle["model"]
        self.threshold = float(bundle["threshold"])
        if (bundle["feature_version"] != FEATURE_VERSION
                or bundle["landmark_sha256"] != asset_digest()
                or set(self.model.classes_) != set(LABELS)
                or self.model.n_features_in_ != FEATURE_COUNT
                or not 0.60 <= self.threshold <= 0.90):
            raise ValueError("Model bu özellik çıkarıcıyla uyumlu değil. Modeli yeniden eğit.")
        # El yokken özellik çıkarıcı her zaman aynı sıfır vektörünü verir.
        self.empty_probabilities = self.model.predict_proba(np.zeros((1, FEATURE_COUNT), dtype=np.float32))[0]
        self.detector = HandFeatures()
        self.lock = Lock()

    def predict(self, payload):
        import numpy as np

        start = perf_counter()
        try:
            with Image.open(BytesIO(payload)) as image:
                if image.format != "JPEG" or max(image.size) > MAX_SIDE:
                    raise ValueError
                rgb = np.asarray(image.convert("RGB"))
        except (OSError, ValueError, Image.DecompressionBombError) as error:
            raise HTTPException(422, "Geçerli ve en fazla 640 piksel kenarlı JPEG gönder.") from error

        with self.lock:
            features, _ = self.detector.detect(rgb)
        has_hand = bool(features[0])
        probabilities = (self.model.predict_proba(features.reshape(1, -1))[0]
                         if has_hand else self.empty_probabilities)
        best = probabilities.argmax()
        return Prediction(
            label=str(self.model.classes_[best]),
            confidence=float(probabilities[best]),
            processing_ms=round((perf_counter() - start) * 1000, 2),
            has_hand=has_hand,
        )


@asynccontextmanager
async def lifespan(app):
    app.state.predictor = None
    app.state.model_message = "Önce el algılayıcısını indir, veri topla ve kendi modelini eğit."
    if LANDMARK_MODEL.is_file() and GESTURE_MODEL.is_file():
        try:
            app.state.predictor = Predictor()
            app.state.model_message = "Kendi modelin hazır."
        except Exception:
            logging.getLogger(__name__).exception("Model başlatılamadı")
            app.state.model_message = "Model açılamadı. Sunucu günlüğünü ve model sürümünü kontrol et."
    try:
        yield
    finally:
        if app.state.predictor is not None:
            app.state.predictor.detector.close()


app = FastAPI(title="Büyülü Orman Çiçek Tasarlama Stüdyosu", lifespan=lifespan)


@app.get("/api/health")
def health(request: Request):
    predictor = request.app.state.predictor
    return {
        "model_ready": predictor is not None,
        "threshold": predictor.threshold if predictor else None,
        "message": request.app.state.model_message,
        "labels": LABELS,
    }


@app.post("/api/predict", response_model=Prediction)
async def predict(request: Request):
    predictor = request.app.state.predictor
    if predictor is None:
        raise HTTPException(503, request.app.state.model_message)
    if request.headers.get("content-type", "").split(";")[0].strip().lower() != "image/jpeg":
        raise HTTPException(415, "Content-Type image/jpeg olmalı.")
    payload = bytearray()
    async for chunk in request.stream():
        if len(payload) + len(chunk) > MAX_BYTES:
            raise HTTPException(413, "JPEG en fazla 220 KB olabilir.")
        payload.extend(chunk)
    if not payload:
        raise HTTPException(400, "JPEG içeriği boş.")
    return await run_in_threadpool(predictor.predict, payload)


@app.get("/", include_in_schema=False)
def index():
    return FileResponse(WEB / "index.html")


app.mount("/static", StaticFiles(directory=WEB), name="static")
