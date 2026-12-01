"""Dengeli oturumları böl, modeli eğit, doğrula ve FastAPI için dışa aktar."""

import argparse
from collections import Counter
import csv
import json

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score
from sklearn.model_selection import train_test_split

from .features import asset_digest
from .settings import (
    DATA, FEATURE_COLUMNS, FEATURE_VERSION, GESTURE_MODEL, IDLE, LABELS, MODELS, RANDOM_STATE,
)


def load_sessions(data_path):
    sessions = {}
    for path in sorted(data_path.glob("*.csv")):
        with path.open(encoding="utf-8", newline="") as handle:
            rows = list(csv.DictReader(handle))
        if not rows:
            raise ValueError(f"Boş CSV: {path.name}")
        session_ids = {row["session_id"] for row in rows}
        counts = Counter(row["label"] for row in rows)
        if len(session_ids) != 1 or set(counts) != set(LABELS) or len(set(counts.values())) != 1:
            raise ValueError(f"Her CSV tek, beş sınıfı dengeli bir oturum olmalı: {path.name}")
        session_id = session_ids.pop()
        if session_id in sessions:
            raise ValueError(f"Tekrarlanan oturum: {session_id}")
        if any(int(row["feature_version"]) != FEATURE_VERSION for row in rows):
            raise ValueError(f"Uyumsuz özellik sürümü: {path.name}")
        features = np.asarray(
            [[float(row[column]) for column in FEATURE_COLUMNS] for row in rows], dtype=np.float32
        )
        if not np.isfinite(features).all():
            raise ValueError(f"Geçersiz özellik değeri: {path.name}")
        sessions[session_id] = (features, np.asarray([row["label"] for row in rows]))
    if len(sessions) < 10:
        raise ValueError(f"En az 10 tamamlanmış oturum gerekiyor. Bulunan: {len(sessions)}")
    return sessions


def split_sessions(session_ids):
    # Her oturum her sınıftan eşit örnek içerdiği için oturum düzeyinde
    # bölmek beş sınıfı üç kümede de tam dengeli tutar. Kare sızıntısını engeller.
    train_ids, holdout_ids = train_test_split(
        sorted(session_ids), test_size=0.40, random_state=RANDOM_STATE
    )
    val_ids, test_ids = train_test_split(holdout_ids, test_size=0.50, random_state=RANDOM_STATE)
    return {"train": train_ids, "validation": val_ids, "test": test_ids}


def unpack(sessions, ids):
    return tuple(np.concatenate(parts) for parts in zip(*(sessions[key] for key in ids)))


def predicted(model, features):
    probabilities = model.predict_proba(features)
    return model.classes_[probabilities.argmax(axis=1)], probabilities.max(axis=1)


def apply_threshold(raw, confidence, features, threshold):
    return np.where((confidence >= threshold) & (features[:, 0] == 1), raw, IDLE)


def evaluate(actual, predicted_labels):
    matrix = confusion_matrix(actual, predicted_labels, labels=LABELS)
    neutral = actual == IDLE
    return {
        "accuracy": float(accuracy_score(actual, predicted_labels)),
        "macro_f1": float(f1_score(actual, predicted_labels, labels=LABELS, average="macro")),
        "neutral_false_activation_rate_per_frame": float(np.mean(predicted_labels[neutral] != IDLE)),
        "classification_report": classification_report(
            actual, predicted_labels, labels=LABELS, output_dict=True, zero_division=0
        ),
        "confusion_matrix": matrix.tolist(),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=lambda p: DATA.parent / p, default=DATA)
    args = parser.parse_args()
    digest = asset_digest()
    sessions = load_sessions(args.data)
    split = split_sessions(sessions)
    x_train, y_train = unpack(sessions, split["train"])
    x_val, y_val = unpack(sessions, split["validation"])
    x_test, y_test = unpack(sessions, split["test"])

    model = RandomForestClassifier(
        n_estimators=160, max_depth=16, min_samples_leaf=2, random_state=RANDOM_STATE, n_jobs=1
    )
    model.fit(x_train, y_train)
    val_raw, val_confidence = predicted(model, x_val)
    scores = [
        (threshold, evaluate(y_val, apply_threshold(val_raw, val_confidence, x_val, threshold)))
        for threshold in (0.60, 0.65, 0.70, 0.75, 0.80, 0.85, 0.90)
    ]
    threshold, val_metrics = max(scores, key=lambda pair: (
        pair[1]["macro_f1"], -pair[1]["neutral_false_activation_rate_per_frame"], pair[0]
    ))

    test_raw, test_confidence = predicted(model, x_test)
    test_labels = apply_threshold(test_raw, test_confidence, x_test, threshold)
    report = {
        "labels_matrix_order": LABELS,
        "random_state": RANDOM_STATE,
        "feature_version": FEATURE_VERSION,
        "landmark_sha256": digest,
        "threshold": threshold,
        "session_split": split,
        "rows": {"train": len(y_train), "validation": len(y_val), "test": len(y_test)},
        "validation_threshold_sweep": [
            {"threshold": value, "macro_f1": metrics["macro_f1"],
             "neutral_false_activation_rate_per_frame": metrics["neutral_false_activation_rate_per_frame"]}
            for value, metrics in scores
        ],
        "validation": val_metrics,
        "test_raw": evaluate(y_test, test_raw),
        "test_thresholded": evaluate(y_test, test_labels),
    }
    MODELS.mkdir(exist_ok=True)
    (MODELS / "metrics.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    with (MODELS / "confusion_matrix.csv").open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(["gercek/tahmin", *LABELS])
        writer.writerows(zip(LABELS, *np.asarray(report["test_thresholded"]["confusion_matrix"]).T))

    temporary = GESTURE_MODEL.with_suffix(".tmp")
    joblib.dump({"model": model, "threshold": threshold, "feature_version": FEATURE_VERSION,
                 "landmark_sha256": digest}, temporary, compress=3)
    temporary.replace(GESTURE_MODEL)
    test_metrics = report["test_thresholded"]
    print(f"Test accuracy: {test_metrics['accuracy']:.3f} | macro F1: {test_metrics['macro_f1']:.3f}")
    print(f"Doğrulama eşiği: {threshold:.2f} | Dışa aktarılan model: {GESTURE_MODEL}")
    print(f"Metrikler: {MODELS / 'metrics.json'}")


if __name__ == "__main__":
    main()
