"""Reading a video frame by frame."""

from collections.abc import Iterator
from pathlib import Path

import cv2
import numpy as np


class VideoError(OSError):
    """The file cannot be read as a video."""


def iter_frames(
    video: str | Path, step: int = 1, max_frames: int | None = None
) -> Iterator[tuple[int, np.ndarray]]:
    """Yield (frame number, BGR image) for every `step`-th frame, at most `max_frames` of them.

    Frame numbers count from 0 in the source video, whatever the step.
    Raises VideoError if the file does not open or holds no frame that can be decoded.
    """
    if step < 1:
        raise ValueError(f"step must be at least 1, got {step}")
    if max_frames is not None and max_frames < 1:
        raise ValueError(f"max_frames must be at least 1, got {max_frames}")
    capture = cv2.VideoCapture(str(video))
    try:
        if not capture.isOpened():
            raise VideoError(f"cannot open video: {video}")
        number = yielded = 0
        # grab() moves on without the cost of converting frames that the step skips.
        while capture.grab():
            if number % step == 0:
                decoded, image = capture.retrieve()
                if decoded:
                    yield number, image
                    yielded += 1
                    if yielded == max_frames:
                        return
            number += 1
        if yielded == 0:
            raise VideoError(f"no readable frames in video: {video}")
    finally:
        capture.release()


def save_frames(video: str | Path, out_dir: str | Path, step: int = 1) -> list[Path]:
    """Write every `step`-th frame to `out_dir` as a PNG and return the paths in order."""
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    paths = []
    for number, image in iter_frames(video, step):
        path = out_dir / f"frame_{number:06d}.png"
        # imwrite reports a failed write only through its return value.
        if not cv2.imwrite(str(path), image):
            raise OSError(f"cannot write frame: {path}")
        paths.append(path)
    return paths
