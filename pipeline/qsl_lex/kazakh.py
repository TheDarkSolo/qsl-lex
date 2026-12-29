"""The Kazakh words page: handshapes of the surdo.kz dictionary next to the 36 source sets.

The labels of the source sets were made by another classifier. Two classifiers disagree so often
that a set labelled by both looks almost like two languages. So the source sets are labelled again
here, with the model that labelled the Kazakh hands, and only those labels are compared.
"""

import argparse
import csv
import json
import os
from collections.abc import Iterable
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass
from functools import partial
from pathlib import Path

import numpy as np
import pandas as pd

from .aggregate import align_hands, slugify
from .classifier import MIN_CONFIDENCE, load_model
from .dataset import find_labelled_files, read_labelled
from .keypoints import FEATURES, N_LANDMARKS

# A list of handshape shares is rough when it comes from fewer words. See docs/DATA.md.
MIN_SET_WORDS = 1000
MIN_SHARED_WORDS = 100
SMALL_SET_DRAWS = 5
TOP_HANDSHAPES = 3
CHUNK = 50_000
COUNT_COLUMNS = ["language", "word", "class", "n"]


@dataclass(frozen=True)
class DictionaryEntry:
    word: str
    english: str
    # The spelling of the same meaning in the source sets, or "" if there is no clear match.
    project_word: str
    video: str


def read_dictionary(path: str | Path) -> dict[str, DictionaryEntry]:
    """Read the word list, keyed by video id. Every video shows one word."""
    with Path(path).open(newline="", encoding="utf-8") as file:
        entries = [
            DictionaryEntry(row["kazakh"], row["english"], row["project_word"], row["youtube_id"])
            for row in csv.DictReader(file, delimiter="\t")
        ]
    by_video = {entry.video: entry for entry in entries}
    if len(by_video) < len(entries):
        raise ValueError(f"{path}: a video is listed twice")
    return by_video


def relabel_file(path: Path, model_path: str | Path) -> pd.DataFrame:
    """Count the hands of one source file by language, word and the class our model gives."""
    model = load_model(model_path)
    frame = read_labelled(path).frame
    parts = []
    for start in range(0, len(frame), CHUNK):
        rows = frame.iloc[start : start + CHUNK]
        scores = model.predict_proba(rows[FEATURES].to_numpy(dtype="float32"))
        parts.append(
            pd.DataFrame(
                {
                    "language": rows["language"].astype(str).to_numpy(),
                    "word": rows["word"].astype(str).to_numpy(),
                    "class": model.classes_[scores.argmax(axis=1)].astype(str),
                }
            )[scores.max(axis=1) >= MIN_CONFIDENCE]
        )
    return pd.concat(parts).groupby(COUNT_COLUMNS[:3]).size().rename("n").reset_index()


def relabel_sources(
    labelled_dir: str | Path, model_path: str | Path, workers: int = 2
) -> pd.DataFrame:
    """Hands of all source sets by language, word and class, with the labels of our model."""
    files = find_labelled_files(labelled_dir)
    relabel = partial(relabel_file, model_path=model_path)
    if workers <= 1:
        parts = [relabel(path) for path in files]
    else:
        with ProcessPoolExecutor(workers) as pool:
            parts = list(pool.map(relabel, files))
    return pd.concat(parts, ignore_index=True)


def main_handshapes(counts: pd.DataFrame) -> pd.Series:
    """The class with the most hands for each (language, word). Ties go to the first name."""
    ranked = counts.sort_values(["n", "class"], ascending=[False, True], kind="stable")
    return ranked.drop_duplicates(["language", "word"]).set_index(["language", "word"])["class"]


def compare_use(kazakh: pd.DataFrame, sources: pd.DataFrame, rounds: int, seed: int) -> dict:
    """Similarity of the Kazakh set to each large source set, most similar first.

    ``margin`` is half the width of the middle 95% of the values when the Kazakh words are drawn
    again at random. Such draws repeat some words and miss others, which lowers every value a
    little, so the limits themselves would mislead. ``typical`` is the median over the pairs of
    large source sets, with one set of each pair cut to as many words as the Kazakh set has.
    """
    words = sources.groupby("language")["word"].nunique()
    languages = sorted(words[words >= MIN_SET_WORDS].index)
    classes = sorted(set(kazakh["class"]) | set(sources["class"]))
    table = (
        sources[sources["language"].isin(languages)]
        .pivot_table(index="language", columns="class", values="n", aggfunc="sum", fill_value=0)
        .reindex(index=languages, columns=classes, fill_value=0)
        .to_numpy(dtype=float)
    )
    by_word = (
        kazakh.pivot_table(index="word", columns="class", values="n", aggfunc="sum", fill_value=0)
        .reindex(columns=classes, fill_value=0)
        .to_numpy(dtype=float)
    )
    value = _similarity_to(by_word.sum(axis=0), table)
    rng = np.random.default_rng(seed)
    draws = np.array(
        [
            _similarity_to(
                by_word[rng.integers(len(by_word), size=len(by_word))].sum(axis=0), table
            )
            for _ in range(rounds)
        ]
    )
    low, high = np.quantile(draws, [0.025, 0.975], axis=0)
    order = np.argsort(-value, kind="stable")
    typical = _typical_similarity(sources, languages, classes, table, len(by_word), rng)
    return {
        "typical": round(typical, 3),
        "sets": [
            {
                "id": slugify(languages[i]),
                "name": languages[i],
                "similarity": round(float(value[i]), 3),
                "margin": round(float(high[i] - low[i]) / 2, 3),
            }
            for i in order
        ],
    }


def _typical_similarity(
    sources: pd.DataFrame,
    languages: list[str],
    classes: list[str],
    table: np.ndarray,
    n_words: int,
    rng: np.random.Generator,
) -> float:
    values = []
    for i, language in enumerate(languages):
        by_word = (
            sources[sources["language"] == language]
            .pivot_table(index="word", columns="class", values="n", aggfunc="sum", fill_value=0)
            .reindex(columns=classes, fill_value=0)
            .to_numpy(dtype=float)
        )
        for _ in range(SMALL_SET_DRAWS):
            rows = rng.choice(len(by_word), min(n_words, len(by_word)), replace=False)
            values.append(np.delete(_similarity_to(by_word[rows].sum(axis=0), table), i))
    return float(np.median(values))


def _similarity_to(counts: np.ndarray, table: np.ndarray) -> np.ndarray:
    """similarity_matrix() for one row against many, without the pairs that are not needed."""
    p = counts / counts.sum()
    q = table / table.sum(axis=1, keepdims=True)
    middle = (p + q) / 2
    with np.errstate(divide="ignore", invalid="ignore"):
        left = np.where(p > 0, p * np.log2(p / middle), 0).sum(axis=1)
        right = np.where(q > 0, q * np.log2(q / middle), 0).sum(axis=1)
    return 1 - np.sqrt(np.clip((left + right) / 2, 0, 1))


def compare_words(kazakh: pd.Series, sources: pd.Series, rounds: int, seed: int) -> dict:
    """How often a word has the same main handshape in Kazakh and in a source set.

    ``kazakh`` maps source words to a handshape. Chance is what is left when the Kazakh
    handshapes are shuffled between the words. ``p`` is the share of shuffles, counting the real
    order as one of them, that agree at least as well.
    """
    shared = []
    for language, shapes in sources.groupby(level="language"):
        shapes = shapes.droplevel("language")
        words = kazakh.index.intersection(shapes.index)
        if len(words) >= MIN_SHARED_WORDS:
            shared.append((language, kazakh.index.get_indexer(words), shapes[words].to_numpy()))
    if not shared:
        raise ValueError("no source set shares enough words with the Kazakh set")

    def agreement(own: np.ndarray) -> np.ndarray:
        return np.array([np.mean(own[rows] == other) for _, rows, other in shared])

    values = kazakh.to_numpy()
    rng = np.random.default_rng(seed)
    observed = agreement(values)
    shuffled = np.array([agreement(rng.permutation(values)) for _ in range(rounds)])
    means = shuffled.mean(axis=1)
    return {
        "words": len(kazakh),
        "sets": len(shared),
        "sharedMedian": int(np.median([len(rows) for _, rows, _ in shared])),
        "observed": round(float(observed.mean()), 4),
        "chance": round(float(means.mean()), 4),
        "p": round(float((1 + np.sum(means >= observed.mean())) / (rounds + 1)), 4),
        "setsAboveChance": int(np.sum(observed > shuffled.mean(axis=0))),
    }


def sample_hand(hands: np.ndarray) -> list[list[float]] | None:
    """The real hand closest to the median of the given hands, fingers up."""
    aligned = align_hands(hands.reshape(-1, N_LANDMARKS, 2))
    if len(aligned) == 0:
        return None
    distance = np.square(aligned - np.median(aligned, axis=0)).sum(axis=(1, 2))
    # Adding 0.0 turns -0.0 into 0.0.
    return (aligned[np.argmin(distance)].astype(float).round(2) + 0.0).tolist()


def build(
    kazakh_csv: str | Path,
    dictionary_tsv: str | Path,
    sources: pd.DataFrame,
    rounds: int = 1000,
    seed: int = 2026,
) -> dict:
    """Collect everything the page shows. The ``word`` column of the CSV holds video ids."""
    dictionary = read_dictionary(dictionary_tsv)
    frame = read_labelled(kazakh_csv).frame.astype({"class": str, "word": str})
    unknown = sorted(set(frame["word"]) - set(dictionary))
    if unknown:
        raise ValueError(f"videos that are not in the dictionary: {', '.join(unknown[:5])}")
    frame["language"] = "Kazakh"
    counts = frame.groupby(COUNT_COLUMNS[:3]).size().rename("n").reset_index()

    main = main_handshapes(counts).droplevel("language")
    by_meaning = pd.Series(
        {
            entry.project_word: main[video]
            # Sorted, so that of two Kazakh words with one meaning the choice is always the same.
            for video, entry in sorted(
                dictionary.items(), key=lambda item: item[1].word, reverse=True
            )
            if entry.project_word and video in main.index
        }
    )
    shares = sources.pivot_table(
        index="language", columns="class", values="n", aggfunc="sum", fill_value=0
    )
    shares = shares.div(shares.sum(axis=1), axis=0).mean()
    own = counts.groupby("class")["n"].sum()
    return {
        "videos": len(dictionary),
        "hands": int(counts["n"].sum()),
        "handshapes": [
            {
                "id": name,
                "share": round(float(n / own.sum()), 4),
                "others": round(float(shares.get(name, 0)), 4),
            }
            for name, n in sorted(own.items(), key=lambda item: (-item[1], item[0]))
        ],
        "similar": compare_use(counts, sources, rounds, seed),
        "agreement": compare_words(by_meaning, main_handshapes(sources), rounds, seed),
        "words": _words(frame, counts, main, dictionary.values()),
    }


def _words(
    frame: pd.DataFrame, counts: pd.DataFrame, main: pd.Series, entries: Iterable[DictionaryEntry]
) -> list[dict]:
    ranked = counts.sort_values(["n", "class"], ascending=[False, True], kind="stable")
    shapes = {
        video: [[name, int(n)] for name, n in zip(rows["class"], rows["n"], strict=True)]
        for video, rows in ranked.groupby("word", sort=False)
    }
    hands = {
        video: rows.loc[rows["class"] == main[video], FEATURES].to_numpy(dtype=float)
        for video, rows in frame.groupby("word", sort=False)
    }
    return [
        {
            "word": entry.word,
            "english": entry.english,
            "video": entry.video,
            "hands": sum(n for _, n in shapes[entry.video]),
            "shapes": shapes[entry.video][:TOP_HANDSHAPES],
            "hand": sample_hand(hands[entry.video]),
        }
        for entry in entries
        if entry.video in shapes
    ]


def _main() -> None:
    """Write kazakh.json for the web application."""
    parser = argparse.ArgumentParser(prog="python -m qsl_lex.kazakh", description=_main.__doc__)
    parser.add_argument("kazakh_csv", type=Path, help="labelled hands, named after the videos")
    parser.add_argument("dictionary_tsv", type=Path, help="word list with meanings and video ids")
    parser.add_argument("labelled_dir", type=Path, help="labelled CSVs of the source sets")
    parser.add_argument("model", type=Path, help="the model that labelled the Kazakh hands")
    parser.add_argument("output_json", type=Path)
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()
    sources = relabel_sources(args.labelled_dir, args.model, args.workers)
    data = build(args.kazakh_csv, args.dictionary_tsv, sources)
    text = json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    partial_path = args.output_json.with_name(f"{args.output_json.name}.tmp")
    partial_path.write_text(text, encoding="utf-8")
    os.replace(partial_path, args.output_json)


if __name__ == "__main__":
    _main()
