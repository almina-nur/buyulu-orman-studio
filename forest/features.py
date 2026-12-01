"""Aynı özellik çıkarıcı kayıt sırasında ve FastAPI içinde çalışır."""

from hashlib import sha256

import cv2
import mediapipe as mp
import numpy as np

from .settings import FEATURE_COUNT, FRAME_MAX_SIDE, LANDMARK_MODEL


def asset_digest():
    return sha256(LANDMARK_MODEL.read_bytes()).hexdigest()


def resize_frame(frame):
    height, width = frame.shape[:2]
    ratio = min(1.0, FRAME_MAX_SIDE / max(height, width))
    if ratio == 1.0:
        return frame
    return cv2.resize(
        frame, (max(1, round(width * ratio)), max(1, round(height * ratio))),
        interpolation=cv2.INTER_AREA,
    )


class HandFeatures:
    def __init__(self):
        self.detector = mp.tasks.vision.HandLandmarker.create_from_options(
            mp.tasks.vision.HandLandmarkerOptions(
                base_options=mp.tasks.BaseOptions(model_asset_path=str(LANDMARK_MODEL)),
                running_mode=mp.tasks.vision.RunningMode.IMAGE,
                num_hands=2,
                min_hand_detection_confidence=0.55,
            )
        )

    def close(self):
        self.detector.close()

    def detect(self, rgb):
        rgb = np.ascontiguousarray(resize_frame(rgb))
        image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
        hands = self.detector.detect(image).hand_landmarks
        features = np.zeros(FEATURE_COUNT, dtype=np.float32)
        # Boş veya iki el bulunan kareler bir komut tetikleyemez.
        if len(hands) != 1:
            return features, len(hands)

        height, width = rgb.shape[:2]
        points = np.array([(p.x, p.y, p.z) for p in hands[0]], dtype=np.float32)
        points -= points[0].copy()
        # x ve z genişliğe, y yüksekliğe göre ölçeklenir.
        points[:, 1] *= height / width
        palm_size = np.linalg.norm(points[[5, 9, 13, 17], :2], axis=1).mean()
        if not np.isfinite(points).all() or palm_size < 1e-5:
            return features, len(hands)
        features[0] = 1
        features[1:] = (points / palm_size).ravel()
        return features, len(hands)
