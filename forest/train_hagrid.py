"""Train the studio classifier from a pinned HaGRID sample with subject-disjoint splits.

Run from the project root after installing the requirements and remotezip:
    python -m forest.prepare
    python -m forest.train_hagrid
"""

from binascii import crc32
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import csv
import json
import random
import struct
import time
from urllib.request import Request, urlopen
from zipfile import ZIP_DEFLATED, ZIP_STORED
import zlib

import joblib
import numpy as np
from PIL import Image
from remotezip import RemoteZip
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import FunctionTransformer

from .features import HandFeatures, asset_digest
from .gesture_geometry import describe_gestures
from .settings import DATA, FEATURE_COUNT, FEATURE_VERSION, GESTURE_MODEL, IDLE, LABELS, MODELS, RANDOM_STATE
from .train import apply_threshold, evaluate, predicted

DATASET = "cj-mills/hagrid-sample-30k-384p"
REVISION = "40b00da827c57b98efb5bc73f5abf49307c713d4"
PREFIX = "hagrid-sample-30k-384p"
ARCHIVE = f"https://huggingface.co/datasets/{DATASET}/resolve/{REVISION}/{PREFIX}.zip"
MAPPING = {
    "one": ("FILIZLEN", 620),
    "peace": ("TAC_YAPRAK", 620),
    "like": ("RENK_ISILTI", 620),
    "palm": ("TAMAMLA", 620),
    "fist": (IDLE, 180),
    "ok": (IDLE, 160),
    "call": (IDLE, 150),
    "dislike": (IDLE, 170),
    "three": (IDLE, 140),
    "two_up": (IDLE, 190),
}
RANGE_BLOCKS = 2


def get_range(first, last):
    for attempt in range(3):
        try:
            request = Request(ARCHIVE, headers={"Range": f"bytes={first}-{last}"})
            with urlopen(request, timeout=45) as response:
                if response.status != 206 or not response.headers["Content-Range"].startswith(f"bytes {first}-{last}/"):
                    raise OSError("Dataset server did not honor the requested archive range.")
                data = response.read(last - first + 2)
            if len(data) != last - first + 1:
                raise OSError("Incomplete archive range.")
            return data
        except OSError:
            if attempt == 2:
                raise
            time.sleep(attempt + 1)


def archive_member(block, first, info):
    index = info.header_offset - first
    header = struct.unpack_from("<IHHHHHIIIHH", block, index)
    if header[0] != 0x04034B50:
        raise ValueError("Invalid ZIP local header.")
    start = index + 30 + header[-2] + header[-1]
    encoded = block[start:start + info.compress_size]
    if info.compress_type == ZIP_DEFLATED:
        data = zlib.decompress(encoded, wbits=-15)
    elif info.compress_type == ZIP_STORED:
        data = encoded
    else:
        raise ValueError("Unsupported archive compression.")
    if crc32(data) != info.CRC:
        raise ValueError("Archive file checksum mismatch.")
    return data


def make_tasks():
    tasks = []
    with RemoteZip(ARCHIVE, timeout=45) as archive:
        members = archive.infolist()
        offsets = {member.header_offset: successor.header_offset - 1 for member, successor
                   in zip(members, members[1:])}
        for index, (gesture, (label, quota)) in enumerate(MAPPING.items()):
            annotations = json.loads(archive.read(f"{PREFIX}/ann_train_val/{gesture}.json"))
            directory = f"{PREFIX}/hagrid_30k/train_val_{gesture}/"
            candidates = []
            for member in members:
                if not member.filename.startswith(directory) or not member.filename.endswith(".jpg"):
                    continue
                image_id = member.filename.rsplit("/", 1)[-1][:-4]
                meta = annotations.get(image_id, {})
                # Learn from the same one-hand input accepted by the live service.
                if meta.get("labels") == [gesture] and meta.get("user_id"):
                    candidates.append((member, meta["user_id"]))
            candidates.sort(key=lambda item: item[0].header_offset)
            rng = random.Random(RANDOM_STATE + index)
            for block in range(RANGE_BLOCKS):
                left = len(candidates) * block // RANGE_BLOCKS
                right = len(candidates) * (block + 1) // RANGE_BLOCKS
                length = min(right - left, quota // RANGE_BLOCKS)
                begin = rng.randint(left, right - length)
                items = candidates[begin:begin + length]
                if not items:
                    continue
                first = items[0][0].header_offset
                last_info = items[-1][0]
                # The last image of a class can also be the final ZIP member.
                last = offsets.get(last_info.header_offset,
                                   last_info.header_offset + 30 + len(last_info.filename) + 128 + last_info.compress_size)
                tasks.append((gesture, label, first, last, items))
    return tasks


def extract(task):
    gesture, label, first, last, items = task
    block = get_range(first, last)
    detector = HandFeatures()
    samples = []
    try:
        for member, subject in items:
            data = archive_member(block, first, member)
            with Image.open(BytesIO(data)) as image:
                array = np.asarray(image.convert("RGB"))
            vector, count = detector.detect(array)
            if count == 1 and vector[0] == 1:
                samples.append((vector, label, subject))
    finally:
        detector.close()
    print(f"{gesture}: {len(samples)}/{len(items)} usable examples", flush=True)
    return samples


def add_empty_frames(features, labels, count):
    # A frame with no detected hand always maps to the identical zero vector.
    return (np.concatenate([features, np.zeros((count, FEATURE_COUNT), dtype=np.float32)]),
            np.concatenate([labels, np.full(count, IDLE)]))


def training_rows(digest):
    cache = DATA / f"hagrid-{REVISION[:12]}-features-v{FEATURE_VERSION}.npz"
    if cache.is_file():
        with np.load(cache, allow_pickle=False) as rows:
            if rows["digest"].item() == digest:
                return rows["features"], rows["labels"], rows["groups"]
    tasks = make_tasks()
    print(f"Extracting {sum(len(task[-1]) for task in tasks)} annotated images", flush=True)
    with ThreadPoolExecutor(max_workers=4) as pool:
        samples = [row for batch in pool.map(extract, tasks) for row in batch]
    features, labels, groups = map(np.asarray, zip(*samples))
    DATA.mkdir(exist_ok=True)
    temporary = cache.with_suffix(".tmp.npz")
    np.savez_compressed(temporary, digest=digest, features=features, labels=labels, groups=groups)
    temporary.replace(cache)
    return features, labels, groups


def main():
    digest = asset_digest()
    features, labels, groups = training_rows(digest)
    counts = Counter(labels.tolist())
    if set(counts) != set(LABELS) or min(counts.values()) < 150:
        raise ValueError(f"Insufficient examples in one or more classes: {counts}")

    splitter = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
    folds = [held for _, held in splitter.split(features, labels, groups)]
    indices = {"train": np.concatenate(folds[2:]), "validation": folds[1], "test": folds[0]}
    subjects = {name: set(groups[index]) for name, index in indices.items()}
    assert sum(map(len, subjects.values())) == len(set().union(*subjects.values()))
    x_train, y_train = add_empty_frames(features[indices["train"]], labels[indices["train"]], 100)
    model = make_pipeline(
        FunctionTransformer(describe_gestures, validate=True),
        RandomForestClassifier(
            n_estimators=96, max_depth=10, min_samples_leaf=4, n_jobs=1, random_state=RANDOM_STATE,
        ),
    ).fit(x_train, y_train)

    x_val, y_val = features[indices["validation"]], labels[indices["validation"]]
    val_raw, val_confidence = predicted(model, x_val)
    scores = [(threshold, evaluate(y_val, apply_threshold(val_raw, val_confidence, x_val, threshold)))
              for threshold in (0.60, 0.65, 0.70, 0.75, 0.80, 0.85, 0.90)]
    threshold, val_metrics = max(scores, key=lambda result: (
        result[1]["macro_f1"], -result[1]["neutral_false_activation_rate_per_frame"], result[0],
    ))
    x_test, y_test = features[indices["test"]], labels[indices["test"]]
    raw, confidence = predicted(model, x_test)
    test_metrics = evaluate(y_test, apply_threshold(raw, confidence, x_test, threshold))
    report = {
        "dataset": DATASET,
        "revision": REVISION,
        "original_dataset": "https://github.com/hukenovs/hagrid",
        "labels_matrix_order": LABELS,
        "random_state": RANDOM_STATE,
        "feature_version": FEATURE_VERSION,
        "landmark_sha256": digest,
        "threshold": threshold,
        "real_images_by_class": dict(counts),
        "synthetic_empty_training_rows": 100,
        "split": {name: {"real_images": len(index), "subjects": len(subjects[name]),
                         "classes": dict(Counter(labels[index].tolist()))}
                  for name, index in indices.items()},
        "validation": val_metrics,
        "validation_threshold_sweep": [
            {"threshold": value, "macro_f1": metrics["macro_f1"],
             "neutral_false_activation_rate_per_frame": metrics["neutral_false_activation_rate_per_frame"]}
            for value, metrics in scores
        ],
        "test_thresholded": test_metrics,
    }
    MODELS.mkdir(exist_ok=True)
    (MODELS / "hagrid_metrics.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    with (MODELS / "hagrid_confusion_matrix.csv").open("w", encoding="utf-8", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(["gercek/tahmin", *LABELS])
        writer.writerows(zip(LABELS, *np.asarray(test_metrics["confusion_matrix"]).T))
    temporary = GESTURE_MODEL.with_suffix(".tmp")
    joblib.dump({"model": model, "threshold": threshold, "feature_version": FEATURE_VERSION,
                 "landmark_sha256": digest}, temporary, compress=6)
    temporary.replace(GESTURE_MODEL)
    print(f"Test accuracy: {test_metrics['accuracy']:.3f} | macro F1: {test_metrics['macro_f1']:.3f}"
          f" | threshold: {threshold:.2f} | data: {dict(counts)} | bytes: {GESTURE_MODEL.stat().st_size}")


if __name__ == "__main__":
    main()
