"""How close sign languages are in their use of handshapes."""

import numpy as np
from numpy.typing import ArrayLike

METRIC = "1 - Jensen-Shannon distance (base 2) between handshape frequency distributions"


def similarity_matrix(counts: ArrayLike) -> np.ndarray:
    """Compare the rows of a (language, handshape) count table.

    Counts become frequencies first, so the amount of data per language does not matter.
    1 means identical frequencies, 0 means that no handshape is shared.
    """
    counts = np.asarray(counts, dtype=float)
    if counts.ndim != 2:
        raise ValueError(f"expected a 2-D table, got {counts.ndim} dimension(s)")
    if (counts < 0).any():
        raise ValueError("counts cannot be negative")
    totals = counts.sum(axis=1, keepdims=True)
    if (totals == 0).any():
        raise ValueError("every row needs at least one count")
    frequencies = counts / totals

    matrix = np.eye(len(frequencies))
    for i, p in enumerate(frequencies):
        for j in range(i):
            matrix[i, j] = matrix[j, i] = 1 - _js_distance(p, frequencies[j])
    return matrix


def _js_distance(p: np.ndarray, q: np.ndarray) -> float:
    middle = (p + q) / 2
    divergence = (_kl_divergence(p, middle) + _kl_divergence(q, middle)) / 2
    # Rounding errors can push the divergence slightly outside its true range of 0 to 1.
    return float(np.sqrt(np.clip(divergence, 0, 1)))


def _kl_divergence(p: np.ndarray, q: np.ndarray) -> float:
    used = p > 0
    return float(np.sum(p[used] * np.log2(p[used] / q[used])))
