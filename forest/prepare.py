"""Resmî 21 noktalı el algılayıcısını bir kez indirir."""

from hashlib import sha256
from urllib.request import urlopen

from .settings import LANDMARK_MODEL

URL = (
    "https://storage.googleapis.com/mediapipe-models/"
    "hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"
)


EXPECTED_SHA256 = "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1"


def main():
    LANDMARK_MODEL.parent.mkdir(parents=True, exist_ok=True)
    if LANDMARK_MODEL.is_file():
        print(f"Hazır: {LANDMARK_MODEL}")
        return
    with urlopen(URL, timeout=45) as response:
        blob = response.read(16_000_001)
    if sha256(blob).hexdigest() != EXPECTED_SHA256:
        raise ValueError("İndirilen el algılayıcısı beklenen dosyayla eşleşmiyor.")
    temporary = LANDMARK_MODEL.with_suffix(".tmp")
    temporary.write_bytes(blob)
    temporary.replace(LANDMARK_MODEL)
    print(f"İndirildi: {LANDMARK_MODEL}")


if __name__ == "__main__":
    main()
