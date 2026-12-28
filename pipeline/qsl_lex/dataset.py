"""Reading labelled keypoint CSVs."""

import csv
import filecmp
import warnings
from dataclasses import dataclass
from itertools import combinations
from pathlib import Path

import pandas as pd

from .keypoints import FEATURES, LABELLED_COLUMNS

LABELLED_SUFFIX = "_dataset_labeled.csv"

_DTYPES = {
    "class": "category",
    "conf": "float32",
    "word": "category",
    "language": "category",
    "frame": "int32",
    "hand": "int16",
    **{name: "float32" for name in FEATURES},
}


@dataclass(frozen=True)
class LabelledData:
    """One labelled file without its exact duplicate rows."""

    frame: pd.DataFrame
    raw_rows: int

    @property
    def unique_rows(self) -> int:
        return len(self.frame)


def list_labelled_files(directory: str | Path) -> list[Path]:
    """Every labelled CSV in the folder, sorted by name."""
    files = sorted(Path(directory).glob(f"*{LABELLED_SUFFIX}"))
    if not files:
        raise FileNotFoundError(f"no *{LABELLED_SUFFIX} files in {directory}")
    return files


def _has_own_words(path: Path) -> bool:
    """Whether the first word starts with the letters that the file is named after."""
    prefix = path.name.removesuffix(LABELLED_SUFFIX).lower()
    with path.open(newline="", encoding="utf-8") as file:
        first = next(csv.DictReader(file), None)
    return first is not None and first["word"].lower().startswith(prefix)


def find_mislabelled_copies(files: list[Path]) -> dict[Path, Path]:
    """Map each redundant file to the identical file that should be used instead.

    In the source data the X file holds the bytes of the Z file. Reading both would count every
    Z word twice. Of two identical files, the one whose words match its name is kept; if the
    names do not decide it, the first one is.
    """
    copies: dict[Path, Path] = {}
    for first, second in combinations(files, 2):
        if first in copies or second in copies:
            continue
        # filecmp compares sizes before it reads anything, so different files cost nothing.
        if filecmp.cmp(first, second, shallow=False):
            if _has_own_words(second) and not _has_own_words(first):
                copies[first] = second
            else:
                copies[second] = first
    return copies


def find_labelled_files(directory: str | Path) -> list[Path]:
    """Labelled CSVs to read, sorted by name. Copies of another file are left out with a warning."""
    files = list_labelled_files(directory)
    copies = find_mislabelled_copies(files)
    for copy, original in copies.items():
        warnings.warn(
            f"skipping {copy.name}: it is a byte-for-byte copy of {original.name}", stacklevel=2
        )
    return [path for path in files if path not in copies]


def read_labelled(path: str | Path) -> LabelledData:
    """Read one labelled CSV and drop rows that repeat an earlier row in every column."""
    frame = pd.read_csv(
        path,
        usecols=LABELLED_COLUMNS,
        dtype=_DTYPES,
        # Words are data: "null" or "nan" in the word column is a word, not a missing value.
        keep_default_na=False,
        na_filter=False,
    )
    for column in ("class", "word", "language"):
        if "" in frame[column].cat.categories:
            raise ValueError(f"{path}: empty value in column {column!r}")
    raw_rows = len(frame)
    return LabelledData(frame.drop_duplicates(ignore_index=True), raw_rows)
