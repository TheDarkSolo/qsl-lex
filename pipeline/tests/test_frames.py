import cv2
import numpy as np
import pytest

from qsl_lex.frames import VideoError, iter_frames, save_frames


@pytest.fixture
def video(tmp_path):
    """Ten grey frames; the brightness of each one tells its number."""
    path = tmp_path / "clip.avi"
    writer = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"MJPG"), 10, (64, 48))
    for number in range(10):
        writer.write(np.full((48, 64, 3), number * 20, np.uint8))
    writer.release()
    return path


def test_yields_every_frame_in_order(video):
    frames = list(iter_frames(video))
    assert [number for number, _ in frames] == list(range(10))
    for number, image in frames:
        assert image.shape == (48, 64, 3)
        assert image.mean() == pytest.approx(number * 20, abs=3)


def test_step_keeps_source_frame_numbers(video):
    frames = list(iter_frames(video, step=4))
    assert [number for number, _ in frames] == [0, 4, 8]
    assert frames[1][1].mean() == pytest.approx(80, abs=3)


def test_max_frames_limits_the_frames_returned(video):
    assert [number for number, _ in iter_frames(video, step=3, max_frames=2)] == [0, 3]


@pytest.mark.parametrize("options", [{"step": 0}, {"max_frames": 0}])
def test_rejects_values_below_one(video, options):
    with pytest.raises(ValueError):
        next(iter_frames(video, **options))


def test_a_file_that_is_not_a_video_raises(tmp_path):
    broken = tmp_path / "broken.mp4"
    broken.write_bytes(b"not a video")
    with pytest.raises(VideoError):
        next(iter_frames(broken))


def test_save_frames_writes_readable_images(video, tmp_path):
    paths = save_frames(video, tmp_path / "out" / "frames", step=5)
    assert [path.name for path in paths] == ["frame_000000.png", "frame_000005.png"]
    assert cv2.imread(str(paths[1])).mean() == pytest.approx(100, abs=3)
