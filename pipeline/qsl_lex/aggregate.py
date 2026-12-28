"""Turn labelled CSVs into the JSON files that the web application reads.

The format is described in docs/ARCHITECTURE.md.
"""

import json
import os
import re
import tempfile
from collections import defaultdict
from collections.abc import Iterable, Iterator
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass
from functools import partial
from pathlib import Path

import numpy as np

from .dataset import find_labelled_files, read_labelled
from .keypoints import FEATURES, N_LANDMARKS
from .similarity import METRIC, similarity_matrix

TOP_HANDSHAPES = 5

# Positions of landmarks in a hand, counted from 0.
MIDDLE_KNUCKLE = 9
INDEX_KNUCKLE = 5
LITTLE_KNUCKLE = 17
# A hand that points at the camera is so short in the picture that its direction is noise.
MIN_HAND_LENGTH = 0.05

# (language, word) -> {handshape: number of labelled hands}
EntryCounts = dict[tuple[str, str], dict[str, int]]


@dataclass(frozen=True)
class _FileSummary:
    raw_rows: int
    unique_rows: int
    counts: list[tuple[str, str, str, int]]  # language, word, handshape, rows
    points_path: Path
    slices: dict[str, tuple[int, int]]  # handshape -> its rows in the points file


def slugify(name: str) -> str:
    """File name and URL id of a language: "Arabic (Syria)" becomes "arabic-syria"."""
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def build_web_data(labelled_dir: str | Path, out_dir: str | Path, workers: int = 2) -> dict:
    """Write index.json, similarity.json, languages/ and words/ into out_dir.

    The same input always gives the same bytes. Returns the totals of index.json together with
    the number of source files read.
    """
    files = find_labelled_files(labelled_dir)
    with tempfile.TemporaryDirectory(prefix="qsl-lex-") as scratch:
        summaries = _summarise_all(files, Path(scratch), workers)
        entries = _merge_counts(summaries)
        handshapes = _rank_handshapes(entries)
        skeletons = {name: _skeleton(name, summaries) for name in handshapes}

    totals = {
        "rawRecords": sum(s.raw_rows for s in summaries),
        "records": sum(s.unique_rows for s in summaries),
        "languages": len({language for language, _ in entries}),
        "handshapes": len(handshapes),
        "words": len({word for _, word in entries}),
        "entries": len(entries),
    }
    _write_web_data(Path(out_dir), _documents(entries, handshapes, skeletons, totals))
    return {**totals, "files": len(files)}


def _summarise_all(files: list[Path], scratch: Path, workers: int) -> list[_FileSummary]:
    summarise = partial(_summarise_file, scratch=scratch)
    if workers <= 1:
        return [summarise(path) for path in files]
    with ProcessPoolExecutor(workers) as pool:
        return list(pool.map(summarise, files))


def _summarise_file(path: Path, scratch: Path) -> _FileSummary:
    """Count one file and save its keypoints sorted by handshape.

    The keypoints go to disk because the skeletons need the rows of all files, and together
    they are too large to pass between processes or to keep in memory.
    """
    data = read_labelled(path)
    frame = data.frame
    counts = frame.groupby(["language", "word", "class"], observed=True).size()
    codes = frame["class"].cat.codes.to_numpy()
    order = np.argsort(codes, kind="stable")
    points_path = scratch / f"{path.stem}.npy"
    np.save(points_path, frame[FEATURES].to_numpy(dtype=np.float32)[order])

    ends = np.cumsum(np.bincount(codes, minlength=len(frame["class"].cat.categories)))
    starts = [0, *ends[:-1].tolist()]
    names = frame["class"].cat.categories
    return _FileSummary(
        raw_rows=data.raw_rows,
        unique_rows=data.unique_rows,
        counts=[(*key, int(n)) for key, n in counts.items()],
        points_path=points_path,
        slices=dict(zip(names, zip(starts, ends.tolist(), strict=True), strict=True)),
    )


def _merge_counts(summaries: Iterable[_FileSummary]) -> EntryCounts:
    entries: EntryCounts = defaultdict(dict)
    for summary in summaries:
        for language, word, handshape, n in summary.counts:
            entry = entries[language, word]
            entry[handshape] = entry.get(handshape, 0) + n
    return dict(entries)


def _rank_handshapes(entries: EntryCounts) -> list[str]:
    """Handshape names, most frequent first, ties by name."""
    totals: dict[str, int] = defaultdict(int)
    for entry in entries.values():
        for handshape, n in entry.items():
            totals[handshape] += n
    return sorted(totals, key=lambda name: (-totals[name], name))


def align_hands(hands: np.ndarray) -> np.ndarray:
    """Bring (n, 21, 2) hands to one pose: fingers up, index finger on the left, equal size.

    Expects the wrist of every hand at 0,0. Hands without a clear direction are left out, so
    the result can have fewer rows.
    """
    middle = hands[:, MIDDLE_KNUCKLE]
    length = np.linalg.norm(middle, axis=1)
    usable = length >= MIN_HAND_LENGTH
    hands = hands[usable]
    # Unit vector from the wrist to the middle knuckle. Up is negative y.
    ux, uy = (middle[usable] / length[usable, None]).T[:, :, None]
    x, y = hands[..., 0], hands[..., 1]
    aligned = np.stack([ux * y - uy * x, -ux * x - uy * y], axis=-1)
    right = aligned[:, INDEX_KNUCKLE, 0] > aligned[:, LITTLE_KNUCKLE, 0]
    aligned[right, :, 0] *= -1
    return aligned / np.abs(aligned).max(axis=(1, 2), keepdims=True)


def _skeleton(handshape: str, summaries: Iterable[_FileSummary]) -> list[list[float]] | None:
    """The real hand closest to the median hand of the class, computed over all its rows.

    Hands are aligned first: the median of hands that point in different directions looks
    crumpled. The median itself is not used either, because averaging each coordinate on its own
    can give a hand that nobody made. Of equally close hands the first in file order wins.
    """
    parts = []
    for summary in summaries:
        start, end = summary.slices.get(handshape, (0, 0))
        if end > start:
            parts.append(np.load(summary.points_path, mmap_mode="r")[start:end])
    hands = align_hands(np.concatenate(parts).reshape(-1, N_LANDMARKS, 2))
    if len(hands) == 0:
        return None
    distance = np.square(hands - np.median(hands, axis=0)).sum(axis=(1, 2))
    hand = hands[np.argmin(distance)].astype(float).round(3)
    # Adding 0.0 turns -0.0 into 0.0.
    return (hand + 0.0).tolist()


def _documents(
    entries: EntryCounts,
    handshapes: list[str],
    skeletons: dict[str, list[list[float]] | None],
    totals: dict[str, int],
) -> Iterator[tuple[str, object]]:
    """Yield (relative path, content) of every output file. index.json comes last."""
    position = {name: i for i, name in enumerate(handshapes)}
    languages = sorted({language for language, _ in entries})
    ids = {language: slugify(language) for language in languages}
    if len(set(ids.values())) < len(ids):
        raise ValueError("two language names give the same id")

    language_words: dict[str, list] = {language: [] for language in languages}
    letters: dict[str, dict[str, dict]] = defaultdict(lambda: defaultdict(dict))
    usage = np.zeros((len(languages), len(handshapes)), dtype=np.int64)
    words_with: dict[str, set[str]] = defaultdict(set)
    row = {language: i for i, language in enumerate(languages)}

    for (language, word), entry in sorted(entries.items()):
        ranked = sorted(entry.items(), key=lambda item: (-item[1], item[0]))
        top = [[position[name], n] for name, n in ranked[:TOP_HANDSHAPES]]
        frames = sum(entry.values())
        language_words[language].append([word, frames, top])
        letters[_letter(word)][word][ids[language]] = [frames, top]
        for name, n in entry.items():
            usage[row[language], position[name]] += n
            words_with[name].add(word)

    for language in languages:
        yield (
            f"languages/{ids[language]}.json",
            {"id": ids[language], "name": language, "words": language_words[language]},
        )
    for letter in sorted(letters):
        yield f"words/{letter}.json", dict(sorted(letters[letter].items()))
    yield (
        "similarity.json",
        {
            "metric": METRIC,
            "languages": [ids[language] for language in languages],
            "matrix": similarity_matrix(usage).round(4).tolist(),
        },
    )
    yield (
        "index.json",
        {
            "totals": totals,
            "languages": [
                {
                    "id": ids[language],
                    "name": language,
                    "records": int(usage[row[language]].sum()),
                    "words": len(language_words[language]),
                }
                for language in languages
            ],
            "handshapes": [
                {
                    "id": name,
                    "records": int(usage[:, i].sum()),
                    "words": len(words_with[name]),
                    "languages": int(np.count_nonzero(usage[:, i])),
                    "skeleton": skeletons[name],
                }
                for i, name in enumerate(handshapes)
            ],
        },
    )


def _letter(word: str) -> str:
    letter = word[0].lower()
    if not letter.isalnum():
        # The letter becomes a file name, so a slash or a dot must not get through.
        raise ValueError(f"cannot file the word {word!r} under a letter")
    return letter


def _write_web_data(out_dir: Path, documents: Iterable[tuple[str, object]]) -> None:
    """Write the files and remove languages and letters left over from an earlier run."""
    written = set()
    for name, content in documents:
        path = out_dir / name
        path.parent.mkdir(parents=True, exist_ok=True)
        text = json.dumps(content, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
        # Replacing a finished file means that a running web server never reads half of one.
        partial_path = path.with_name(f"{path.name}.tmp")
        partial_path.write_text(text, encoding="utf-8")
        os.replace(partial_path, path)
        written.add(path)
    for folder in ("languages", "words"):
        for path in (out_dir / folder).glob("*.json"):
            if path not in written:
                path.unlink()
