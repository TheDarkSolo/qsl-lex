"""The keypoint record: column names and per-hand normalisation."""

import numpy as np

N_LANDMARKS = 21
FEATURES = [f"{axis}{i}" for i in range(1, N_LANDMARKS + 1) for axis in "xy"]
KEYPOINT_COLUMNS = ["word", "language", "frame", "hand", *FEATURES]
LABELLED_COLUMNS = ["class", "conf", *KEYPOINT_COLUMNS]


def normalise(points: np.ndarray) -> np.ndarray:
    """Turn 21 (x, y) pixel points into 42 features that ignore hand position and size.

    Coordinates become relative to the wrist and are divided by the largest absolute value.
    If all points coincide there is no scale to divide by, and the result is all zeros.
    """
    points = np.asarray(points, dtype=float)
    if points.shape != (N_LANDMARKS, 2):
        raise ValueError(f"expected points of shape ({N_LANDMARKS}, 2), got {points.shape}")
    relative = (points - points[0]).ravel()
    scale = np.abs(relative).max()
    return relative / scale if scale > 0 else relative


def mirror(features: np.ndarray) -> np.ndarray:
    """Flip x, so a left hand looks like a right one. Takes one row or an array of rows."""
    flipped = np.array(features, dtype=float)
    # Subtracting instead of negating keeps the wrist at 0.0 rather than -0.0.
    flipped[..., 0::2] = 0.0 - flipped[..., 0::2]
    return flipped
