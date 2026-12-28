"""Turning a folder of sign videos into the keypoint CSV."""

import csv
import logging
import unicodedata
from collections.abc import Callable
from contextlib import AbstractContextManager
from pathlib import Path
from typing import Protocol

import cv2
import numpy as np

from qsl_lex.frames import iter_frames
from qsl_lex.keypoints import FEATURES, KEYPOINT_COLUMNS, normalise
from qsl_lex.landmarks import HandDetector

logger = logging.getLogger(__name__)

VIDEO_SUFFIXES = {".avi", ".m4v", ".mkv", ".mov", ".mp4", ".mpeg", ".mpg", ".webm", ".wmv"}


class Detector(Protocol):
    """Anything that finds hands in a BGR image."""

    def detect(self, frame_bgr: np.ndarray) -> list[np.ndarray]: ...


def extract_video(
    video: str | Path, word: str, language: str, detector: Detector, step: int = 1
) -> list[dict]:
    """Return one keypoint record per hand found in every `step`-th frame of the video."""
    rows = []
    for frame, image in iter_frames(video, step):
        for hand, points in enumerate(detector.detect(image)):
            features = normalise(points)
            # A hand shrunk to a single pixel has no shape to record.
            if not features.any():
                continue
            rows.append(
                {"word": word, "language": language, "frame": frame, "hand": hand}
                | dict(zip(FEATURES, features.tolist(), strict=True))
            )
    return rows


def extract_dataset(
    videos_dir: str | Path,
    output_csv: str | Path,
    step: int = 1,
    detector_factory: Callable[[], AbstractContextManager[Detector]] = HandDetector,
) -> int:
    """Extract every `<videos_dir>/<language>/<word>.<ext>` into one CSV; return the row count.

    A video that cannot be processed is logged and left out as a whole. The rows of each
    video are written before the next one starts, so an interrupted run keeps finished videos.
    """
    if step < 1:
        raise ValueError(f"step must be at least 1, got {step}")
    videos = _find_videos(Path(videos_dir))
    output_csv = Path(output_csv)
    output_csv.parent.mkdir(parents=True, exist_ok=True)
    total = 0
    with output_csv.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, KEYPOINT_COLUMNS)
        writer.writeheader()
        for video in videos:
            word, language = _nfc(video.stem), _nfc(video.parent.name)
            try:
                # A new detector each time: hands tracked in one video must not leak into the next.
                with detector_factory() as detector:
                    rows = extract_video(video, word, language, detector, step)
            except (OSError, RuntimeError, ValueError, cv2.error) as error:
                logger.warning("skipped %s: %s", video, error)
                continue
            writer.writerows(rows)
            file.flush()
            total += len(rows)
            logger.info("%s: %d rows", video, len(rows))
    return total


def _find_videos(videos_dir: Path) -> list[Path]:
    if not videos_dir.is_dir():
        raise NotADirectoryError(f"no such folder of videos: {videos_dir}")
    return sorted(
        path
        for path in videos_dir.glob("*/*")
        if path.suffix.lower() in VIDEO_SUFFIXES and not path.name.startswith(".")
    )


def _nfc(name: str) -> str:
    """macOS may store accented file names decomposed; one word must have one spelling."""
    return unicodedata.normalize("NFC", name)
