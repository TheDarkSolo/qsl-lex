"""Finding hands in an image with MediaPipe."""

from types import TracebackType
from typing import Self

import cv2
import numpy as np


class HandDetector:
    """MediaPipe Hands as a context manager.

    With `static=False` it tracks hands from one frame to the next, so use one detector per
    video and pass the frames in order. Use `static=True` for unrelated images.
    """

    def __init__(
        self, max_hands: int = 2, min_confidence: float = 0.5, static: bool = False
    ) -> None:
        self.max_hands = max_hands
        self.min_confidence = min_confidence
        self.static = static
        self._hands = None

    def __enter__(self) -> Self:
        # MediaPipe is large and slow to import, and only this class needs it.
        import mediapipe as mp

        self._hands = mp.solutions.hands.Hands(
            static_image_mode=self.static,
            max_num_hands=self.max_hands,
            min_detection_confidence=self.min_confidence,
            min_tracking_confidence=self.min_confidence,
        )
        return self

    def __exit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        traceback: TracebackType | None,
    ) -> None:
        hands, self._hands = self._hands, None
        if hands is not None:
            hands.close()

    def detect(self, frame_bgr: np.ndarray) -> list[np.ndarray]:
        """Return one (21, 2) array of integer pixel coordinates per hand found."""
        if self._hands is None:
            raise RuntimeError("use HandDetector in a with statement")
        result = self._hands.process(cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2RGB))
        height, width = frame_bgr.shape[:2]
        size = np.array([width, height])
        hands = []
        for hand in result.multi_hand_landmarks or []:
            points = np.array([(mark.x, mark.y) for mark in hand.landmark])
            # MediaPipe also places landmarks that lie outside the image.
            hands.append(np.clip((points * size).astype(int), 0, size - 1))
        return hands
