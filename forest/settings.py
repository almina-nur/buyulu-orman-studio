"""Eğitim ve çıkarımın ortak sözleşmesi."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
MODELS = ROOT / "models"
WEB = ROOT / "web"
LANDMARK_MODEL = MODELS / "hand_landmarker.task"
GESTURE_MODEL = MODELS / "gesture_model.joblib"
LABELS = ("FILIZLEN", "TAC_YAPRAK", "RENK_ISILTI", "TAMAMLA", "BEKLEME")
IDLE = "BEKLEME"
FEATURE_VERSION = 1
FEATURE_COUNT = 1 + 21 * 3
FEATURE_COLUMNS = ["has_hand", *(f"p{i}_{axis}" for i in range(21) for axis in "xyz")]
FRAME_MAX_SIDE = 480
RANDOM_STATE = 42
