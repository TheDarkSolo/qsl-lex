import csv
import logging

import cv2
import numpy as np
import pytest

from qsl_lex.extract import extract_dataset, extract_video
from qsl_lex.keypoints import FEATURES, KEYPOINT_COLUMNS, normalise
from qsl_lex.landmarks import HandDetector

HAND = np.random.default_rng(1).integers(0, 48, size=(21, 2))


class FakeDetector:
    """Finds two hands in every frame it is shown."""

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return None

    def detect(self, frame_bgr):
        return [HAND, HAND[::-1]]


def write_video(path, frames=4):
    path.parent.mkdir(parents=True, exist_ok=True)
    writer = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"MJPG"), 10, (64, 48))
    for _ in range(frames):
        writer.write(np.zeros((48, 64, 3), np.uint8))
    writer.release()
    return path


def read_csv(path):
    with path.open(newline="", encoding="utf-8") as file:
        reader = csv.DictReader(file)
        return reader.fieldnames, list(reader)


def test_extract_video_makes_one_row_per_hand(tmp_path):
    video = write_video(tmp_path / "clip.avi")
    rows = extract_video(video, "zebra", "Turkish", FakeDetector(), step=3)
    assert [(row["frame"], row["hand"]) for row in rows] == [(0, 0), (0, 1), (3, 0), (3, 1)]
    assert list(rows[0]) == KEYPOINT_COLUMNS
    assert (rows[0]["word"], rows[0]["language"]) == ("zebra", "Turkish")
    assert [rows[0][name] for name in FEATURES] == normalise(HAND).tolist()


def test_extract_video_leaves_out_a_hand_without_size(tmp_path):
    class PointDetector(FakeDetector):
        def detect(self, frame_bgr):
            return [np.zeros((21, 2), int), HAND]

    video = write_video(tmp_path / "clip.avi", frames=1)
    rows = extract_video(video, "zebra", "Turkish", PointDetector())
    assert [row["hand"] for row in rows] == [1]


def test_extract_dataset_names_rows_after_folders_and_files(tmp_path):
    videos = tmp_path / "videos"
    write_video(videos / "Arabic (Syria)" / "ice cream.avi", frames=1)
    # A decomposed accent, as macOS may store it.
    write_video(videos / "Turkish" / "cafe\u0301.AVI", frames=2)
    (videos / "Turkish" / "notes.txt").write_text("not a video")
    output = tmp_path / "new" / "keypoints.csv"
    assert extract_dataset(videos, output, detector_factory=FakeDetector) == 6
    header, rows = read_csv(output)
    assert header == KEYPOINT_COLUMNS
    assert [(row["language"], row["word"]) for row in rows] == [
        ("Arabic (Syria)", "ice cream")
    ] * 2 + [("Turkish", "caf\u00e9")] * 4
    assert [float(rows[0][name]) for name in FEATURES] == normalise(HAND).tolist()


def test_a_bad_video_does_not_lose_the_others(tmp_path, caplog):
    videos = tmp_path / "videos"
    write_video(videos / "Turkish" / "a.avi")
    (videos / "Turkish" / "b.avi").write_bytes(b"broken")
    write_video(videos / "Turkish" / "c.avi")
    output = tmp_path / "keypoints.csv"
    with caplog.at_level(logging.WARNING):
        assert extract_dataset(videos, output, detector_factory=FakeDetector) == 16
    assert {row["word"] for row in read_csv(output)[1]} == {"a", "c"}
    assert [record.args[0].name for record in caplog.records] == ["b.avi"]


def test_a_video_that_fails_halfway_is_left_out_whole(tmp_path):
    made = []

    class FailsInFirstVideo(FakeDetector):
        def __init__(self):
            made.append(self)
            self.frames = 0

        def detect(self, frame_bgr):
            self.frames += 1
            if self is made[0] and self.frames == 3:
                raise RuntimeError("graph error")
            return super().detect(frame_bgr)

    videos = tmp_path / "videos"
    write_video(videos / "Turkish" / "a.avi")
    write_video(videos / "Turkish" / "b.avi")
    output = tmp_path / "keypoints.csv"
    assert extract_dataset(videos, output, detector_factory=FailsInFirstVideo) == 8
    assert {row["word"] for row in read_csv(output)[1]} == {"b"}
    assert len(made) == 2


def test_missing_folder_is_an_error(tmp_path):
    with pytest.raises(NotADirectoryError):
        extract_dataset(tmp_path / "nowhere", tmp_path / "out.csv", detector_factory=FakeDetector)


def test_detector_needs_a_with_statement():
    with pytest.raises(RuntimeError, match="with"):
        HandDetector().detect(np.zeros((48, 64, 3), np.uint8))


def test_mediapipe_finds_no_hands_in_a_blank_frame():
    pytest.importorskip("mediapipe")
    with HandDetector() as detector:
        assert detector.detect(np.zeros((240, 320, 3), np.uint8)) == []
