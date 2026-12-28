import numpy as np
import pytest

from qsl_lex.keypoints import FEATURES, KEYPOINT_COLUMNS, LABELLED_COLUMNS, mirror, normalise


@pytest.fixture
def points():
    return np.random.default_rng(0).integers(0, 200, size=(21, 2))


def test_columns_follow_the_record_layout():
    assert FEATURES[:4] == ["x1", "y1", "x2", "y2"]
    assert FEATURES[-2:] == ["x21", "y21"]
    assert len(FEATURES) == 42
    assert KEYPOINT_COLUMNS == ["word", "language", "frame", "hand", *FEATURES]
    assert LABELLED_COLUMNS == ["class", "conf", *KEYPOINT_COLUMNS]


def test_normalise_divides_wrist_offsets_by_the_largest_one():
    points = np.full((21, 2), 100)
    points[1] = [109, 100]
    points[2] = [100, 48]
    features = normalise(points)
    assert features.shape == (42,)
    assert features[2] == 9 / 52
    assert features[5] == -1.0
    assert np.count_nonzero(features) == 2


def test_normalise_ignores_position_and_size(points):
    features = normalise(points)
    assert features[:2].tolist() == [0.0, 0.0]
    assert np.abs(features).max() == 1.0
    np.testing.assert_allclose(normalise(points * 3 + [40, 7]), features)


def test_normalise_accepts_unsigned_pixels(points):
    np.testing.assert_array_equal(normalise(points.astype(np.uint16)), normalise(points))


def test_normalise_of_coinciding_points_is_zero():
    assert not normalise(np.full((21, 2), 5)).any()


def test_normalise_rejects_a_wrong_shape():
    with pytest.raises(ValueError, match="shape"):
        normalise(np.zeros((20, 2)))


def test_mirror_flips_only_x_and_leaves_its_input_alone(points):
    features = normalise(points)
    before = features.copy()
    flipped = mirror(features)
    np.testing.assert_array_equal(flipped[0::2], -features[0::2])
    np.testing.assert_array_equal(flipped[1::2], features[1::2])
    np.testing.assert_array_equal(features, before)
    np.testing.assert_array_equal(mirror(np.stack([features, flipped])), [flipped, features])
