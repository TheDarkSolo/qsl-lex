import numpy as np
import pytest

from qsl_lex.similarity import similarity_matrix


def test_only_frequencies_matter():
    np.testing.assert_allclose(similarity_matrix([[1, 3], [10, 30]]), 1)


def test_nothing_in_common_gives_zero():
    np.testing.assert_allclose(similarity_matrix([[5, 0], [0, 2]]), np.eye(2))


def test_known_value():
    # p = (1, 0), q = (1/2, 1/2), middle = (3/4, 1/4).
    divergence = 0.5 * np.log2(4 / 3) + 0.5 * (0.5 * np.log2(2 / 3) + 0.5 * np.log2(2))
    matrix = similarity_matrix([[1, 0], [1, 1]])
    assert matrix[0, 1] == pytest.approx(1 - np.sqrt(divergence))


def test_symmetric_with_ones_on_the_diagonal():
    counts = np.random.default_rng(0).integers(1, 50, size=(6, 9))
    matrix = similarity_matrix(counts)
    assert np.array_equal(matrix, matrix.T)
    assert np.array_equal(np.diag(matrix), np.ones(6))
    assert ((matrix >= 0) & (matrix <= 1)).all()


@pytest.mark.parametrize("counts", [[[0, 0], [1, 2]], [[-1, 2]], [1, 2]])
def test_rejects_unusable_counts(counts):
    with pytest.raises(ValueError):
        similarity_matrix(counts)
