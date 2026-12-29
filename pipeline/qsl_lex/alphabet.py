"""Outlines of the Kazakh manual alphabet, made from the QazSL images.

Writes the numbers and drawings behind the Alphabet page of the web application. QazSL holds
small black and white outlines, not photos, so no keypoints or handshape classes come from it.
The method is described in docs/ALPHABET.md.

    python -m qsl_lex.alphabet QAZSL_DIR OUT_JSON
"""

import argparse
import csv
import json
import unicodedata
from collections.abc import Sequence
from pathlib import Path

import cv2
import numpy as np

SEED = 2026
SAMPLE = 150  # images of each letter that are compared
NEAREST = 3
SIZE = 50  # width and height of a QazSL image
VIEW_BOX = 200  # width and height of a drawing
ALPHABET = "АӘБВГҒДЕЁЖЗИЙКҚЛМНҢОӨПРСТУҰҮФХҺЦЧШЩЪЫІЬЭЮЯ"
# Letters shown with a movement, from the article that describes QazSL. One image cannot show it.
MOVING = frozenset("ӘҒҚҢӨҰҮҺІЙЦЩ")
NOT_LETTERS = frozenset({"delete", "space", "nothing"})

_PAD = 4
_ZOOM = 8
_SMALLEST_AREA = 10  # in source pixels; anything smaller is noise of the segmentation
_TOLERANCE = 1.0  # how far, in zoomed pixels, a drawn line may be from the traced one


def read_classes(qazsl_dir: Path) -> dict[str, Path]:
    """Map each letter to its folder of images, in the order of the alphabet."""
    with open(qazsl_dir / "classes.csv", encoding="utf-8-sig", newline="") as file:
        labels = {
            unicodedata.normalize("NFC", row["label"]): row["class_id"]
            for row in csv.DictReader(file)
        }
    unknown = sorted(set(labels) - set(ALPHABET) - NOT_LETTERS)
    if unknown:
        raise ValueError(f"not Kazakh letters: {', '.join(unknown)}")
    return {
        letter: qazsl_dir / "gestures_png" / labels[letter]
        for letter in ALPHABET
        if letter in labels
    }


def read_masks(folder: Path, sample: int, rng: np.random.Generator) -> tuple[np.ndarray, int]:
    """Return up to ``sample`` random outlines as true/false images, and the number of files."""
    files = sorted(folder.glob("*.png"))
    if not files:
        raise ValueError(f"no images in {folder}")
    chosen = rng.choice(len(files), min(sample, len(files)), replace=False)
    masks = []
    for position in sorted(chosen):
        image = cv2.imread(str(files[position]), cv2.IMREAD_GRAYSCALE)
        if image is None or image.shape != (SIZE, SIZE):
            raise ValueError(f"not a {SIZE} x {SIZE} image: {files[position]}")
        masks.append(image > 127)
    return np.stack(masks), len(files)


def overlap(first: np.ndarray, second: np.ndarray) -> np.ndarray:
    """Shared area divided by joint area for every pair of outlines, from 0 to 1.

    QazSL images are mirrored at random, so the better of the two directions counts.
    """
    a = first.reshape(len(first), -1).astype("float32")
    best = np.zeros((len(first), len(second)), dtype="float32")
    for turned in (second, second[:, :, ::-1]):
        b = turned.reshape(len(second), -1).astype("float32")
        shared = a @ b.T
        joint = a.sum(axis=1)[:, None] + b.sum(axis=1)[None] - shared
        best = np.maximum(best, shared / np.maximum(joint, 1))
    return best


def trace(mask: np.ndarray) -> str:
    """Draw an outline as an SVG path of VIEW_BOX units. Holes need fill-rule evenodd."""
    image = np.pad(mask.astype("uint8") * 255, _PAD)
    image = cv2.resize(image, None, fx=_ZOOM, fy=_ZOOM, interpolation=cv2.INTER_CUBIC)
    image = cv2.GaussianBlur(image, (0, 0), _ZOOM)
    solid = (image > 127).astype("uint8")
    contours, _ = cv2.findContours(solid, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    unit = VIEW_BOX / len(image)
    parts = []
    for contour in sorted(contours, key=cv2.contourArea, reverse=True):
        if cv2.contourArea(contour) < _SMALLEST_AREA * _ZOOM**2:
            continue
        points = cv2.approxPolyDP(contour, _TOLERANCE, True)[:, 0] * unit
        parts.append("M" + "L".join(f"{x:.0f} {y:.0f}" for x, y in points) + "Z")
    return "".join(parts)


def build_alphabet(qazsl_dir: Path, sample: int = SAMPLE, seed: int = SEED) -> dict:
    """Choose a typical outline of every letter and find the letters with the closest outlines."""
    rng = np.random.default_rng(seed)
    letters = read_classes(qazsl_dir)
    masks, files = {}, {}
    for letter, folder in letters.items():
        masks[letter], files[letter] = read_masks(folder, sample, rng)

    names = list(letters)
    mean = np.zeros((len(names), len(names)))
    typical: list[np.ndarray] = []
    for i, name in enumerate(names):
        for j in range(i, len(names)):
            pairs = overlap(masks[name], masks[names[j]])
            if i == j:
                # An image always matches itself, and that says nothing about the letter.
                np.fill_diagonal(pairs, np.nan)
                chosen = masks[name][int(np.nanmean(pairs, axis=1).argmax())]
                typical.append(_turned_like(chosen, typical))
            mean[i, j] = mean[j, i] = np.nanmean(pairs)

    return {
        "sample": sample,
        "viewBox": VIEW_BOX,
        "missing": [letter for letter in ALPHABET if letter not in letters],
        "letters": [
            {
                "letter": name,
                "moves": name in MOVING,
                "images": files[name],
                "outline": trace(typical[i]),
                "own": round(float(mean[i, i]), 3),
                "nearest": [
                    [names[j], round(float(mean[i, j]), 3)]
                    for j in np.argsort(-mean[i], kind="stable")
                    if j != i
                ][:NEAREST],
            }
            for i, name in enumerate(names)
        ],
    }


def _turned_like(mask: np.ndarray, earlier: list[np.ndarray]) -> np.ndarray:
    """Mirror an outline if that makes it closer to the earlier ones, so letters are comparable."""
    mirrored = mask[:, ::-1]
    as_is = sum((mask & other).sum() / (mask | other).sum() for other in earlier)
    turned = sum((mirrored & other).sum() / (mirrored | other).sum() for other in earlier)
    return mirrored if turned > as_is else mask


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Compute the data of the Alphabet page.")
    parser.add_argument("qazsl_dir", type=Path, help="unpacked QazSL folder with classes.csv")
    parser.add_argument("out_json", type=Path, help="JSON file to write")
    args = parser.parse_args(argv)
    alphabet = build_alphabet(args.qazsl_dir)
    text = json.dumps(alphabet, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    args.out_json.write_text(text, encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
