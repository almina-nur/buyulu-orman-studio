"""Bir çekim oturumunda dengeli beş sınıf kaydeder. Kareleri diske yazmaz."""

import argparse
import csv
from datetime import datetime, timezone
import time
from uuid import uuid4

import cv2

from .features import HandFeatures, resize_frame
from .settings import DATA, FEATURE_COLUMNS, FEATURE_VERSION, IDLE, LABELS


def capture(camera, detector, label, hint, target, expected_hands, rate):
    samples = []
    started = False
    next_sample = 0.0
    state = "Ready"
    while len(samples) < target:
        ok, frame = camera.read()
        if not ok:
            raise RuntimeError("Kameradan kare okunamadı.")
        frame = resize_frame(frame)
        now = time.monotonic()
        if started and now >= next_sample:
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            vector, count = detector.detect(rgb)
            expected_vector = bool(expected_hands)
            valid = count == expected_hands and bool(vector[0]) == expected_vector
            state = "Recording" if valid else f"Beklenen el: {expected_hands}"
            if valid:
                samples.append(vector.tolist())
            next_sample = time.monotonic() + 1 / rate

        preview = cv2.flip(frame, 1)
        cv2.putText(preview, f"{label} / {hint}", (10, 25),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 1, cv2.LINE_AA)
        cv2.putText(preview, f"{state}  {len(samples)}/{target}  SPACE / ESC", (10, 50),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.50, (153, 255, 176), 1, cv2.LINE_AA)
        cv2.imshow("Buyulu Orman - Veri Toplama", preview)
        key = cv2.waitKey(1) & 0xFF
        if key == 27:
            raise KeyboardInterrupt
        if key == 32 and not started:
            started = True
            next_sample = time.monotonic() + 1.25
            state = "Pozu hazirla..."
    return samples


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--camera", type=int, default=0)
    parser.add_argument("--samples", type=int, default=40, help="Oturum başına, sınıf başına.")
    parser.add_argument("--rate", type=float, default=7, help="Saniyedeki üst örnek sınırı.")
    parser.add_argument("--note", default="", help="Işık, el ve açı gibi kısa bir oturum notu.")
    args = parser.parse_args()
    if args.samples < 10 or not 0 < args.rate <= 15:
        parser.error("--samples en az 10, --rate 0'dan büyük ve en çok 15 olmalı.")

    session_id = uuid4().hex[:12]
    phases = [
        (LABELS[0], "Isaret parmagi", args.samples, 1),
        (LABELS[1], "V isareti", args.samples, 1),
        (LABELS[2], "Basparmak yukari", args.samples, 1),
        (LABELS[3], "Acik avuc", args.samples, 1),
        (IDLE, "Notr el: yumruk, yan el", args.samples // 2, 1),
        (IDLE, "Bos kadraj", args.samples - args.samples // 2, 0),
    ]
    detector = HandFeatures()
    camera = cv2.VideoCapture(args.camera)
    rows = []
    try:
        if not camera.isOpened():
            raise RuntimeError("Kamera açılamadı. İzni ve --camera indeksini kontrol et.")
        for label, hint, target, hands in phases:
            print(f"{label} — {hint}. Boşluk tuşuyla başlat.", flush=True)
            for sample in capture(camera, detector, label, hint, target, hands, args.rate):
                timestamp = datetime.now(timezone.utc).isoformat(timespec="seconds")
                rows.append([session_id, timestamp, args.note, FEATURE_VERSION, label, *sample])
    except KeyboardInterrupt:
        print("Çekim iptal edildi. Bu oturum için dosya oluşturulmadı.")
        return
    finally:
        camera.release()
        detector.close()
        cv2.destroyAllWindows()

    DATA.mkdir(exist_ok=True)
    destination = DATA / f"{session_id}.csv"
    temporary = destination.with_suffix(".tmp")
    with temporary.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(["session_id", "captured_at", "note", "feature_version", "label", *FEATURE_COLUMNS])
        writer.writerows(rows)
    temporary.replace(destination)
    print(f"{len(rows)} örnek kaydedildi: {destination}")


if __name__ == "__main__":
    main()
