"""Orientation-aware features from the studio's 21 normalized hand points."""

import numpy as np


def dot(a, b):
    return np.sum(a * b, axis=-1)


def norm(points):
    return np.linalg.norm(points, axis=-1)


def unit(points):
    return points / np.maximum(norm(points)[..., None], 1e-6)


def describe_gestures(features):
    """Keep the raw coordinates and add finger extension, spread and palm-local axes."""
    points = features[:, 1:].reshape(-1, 21, 3)
    fingers = points[:, np.arange(1, 21).reshape(5, 4)]
    wrist = np.broadcast_to(points[:, None, :1], (len(points), 5, 1, 3))
    segments = np.diff(np.concatenate([wrist, fingers], axis=2), axis=2)
    directions = unit(segments)
    straightness = dot(directions[:, :, 1:], directions[:, :, :-1]).reshape(len(points), -1)
    tips = fingers[:, :, -1]
    base = fingers[:, :, 0]
    reach = norm(tips - base) / np.maximum(norm(segments[:, :, 1:]).sum(axis=2), 1e-6)
    gaps = norm(np.diff(tips, axis=1))

    palm_y = unit(points[:, 9])
    palm_span = points[:, 17] - points[:, 5]
    palm_x = unit(palm_span - palm_y * dot(palm_y, palm_span)[:, None])
    palm_z = np.cross(palm_x, palm_y)
    aligned = np.stack([
        dot(points, palm_x[:, None]), dot(points, palm_y[:, None]), abs(dot(points, palm_z[:, None])),
    ], axis=-1)

    return np.concatenate([features, straightness, reach, gaps,
                           norm(tips), aligned.reshape(len(points), -1)], axis=1)
