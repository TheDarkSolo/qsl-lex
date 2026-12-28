"""What the labelled data says about handshapes across language sets.

Writes the numbers behind the Findings page of the web application. The method and the checks
are described in docs/FINDINGS.md.

    python -m qsl_lex.findings LABELLED_DIR OUT_JSON
"""

import argparse
import json
from collections.abc import Callable, Sequence
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass
from itertools import combinations
from pathlib import Path

import numpy as np
import pandas as pd

from .aggregate import slugify
from .dataset import find_labelled_files, read_labelled
from .keypoints import FEATURES
from .similarity import similarity_matrix

SEED = 2026
MIN_WORDS = 1000  # smaller sets give shares that are mostly noise
MIN_SHARED_WORDS = 500  # the same limit for a pair of sets
MIN_SETS = 20  # a word needs this many sets to be ranked
MIN_SETS_IN_CHECK = 15  # checks throw rows away, so a word can lose some sets
MIN_CONFIDENCE = 0.9
EDGE = 0.2  # part of each video that the "middle" check cuts off at both ends
POSITION_BINS = 10
MIN_VIDEO_FRAMES = 20  # a shorter video cannot be split into ten parts
TOP_WORDS = 12
TOP_PAIRS = 10
TOP_HANDSHAPES = 10

# Rows that each count table keeps. "all" is the main result, the others are checks.
CHECKS: dict[str, Callable[[pd.DataFrame], pd.Series]] = {
    "all": lambda rows: pd.Series(True, index=rows.index),
    "confident": lambda rows: rows["conf"] >= MIN_CONFIDENCE,
    "middle": lambda rows: rows["position"].between(EDGE, 1 - EDGE),
    "strict": lambda rows: (
        (rows["conf"] >= MIN_CONFIDENCE) & rows["position"].between(EDGE, 1 - EDGE)
    ),
}

# Three of the most common classes have samples that all look like an open hand. Merging them
# shows whether a result depends on the classifier telling them apart.
OPEN_HANDS = ("e", "ej", "ij")

# Country of each set whose name points to one. "Urdu" names no country, and International Signs
# has none, so both are left out of the comparison of neighbours.
COUNTRIES = {
    "Bulgarian": "Bulgaria",
    "Croatian": "Croatia",
    "Czech": "Czechia",
    "Estonian": "Estonia",
    "Finnish": "Finland",
    "French": "France",
    "Icelandic": "Iceland",
    "Italian": "Italy",
    "Japanese": "Japan",
    "Latvian": "Latvia",
    "Lithuanian": "Lithuania",
    "Polish": "Poland",
    "Romanian": "Romania",
    "Slovak": "Slovakia",
    "Turkish": "Turkey",
    "Ukrainian": "Ukraine",
}

# Land borders between the countries of the large sets. Overseas territories are not counted.
BORDERS = {
    frozenset(pair)
    for pair in (
        ("Argentina", "Brazil"),
        ("Austria", "Czechia"),
        ("Austria", "Germany"),
        ("Austria", "Italy"),
        ("Belarus", "Latvia"),
        ("Belarus", "Lithuania"),
        ("Belarus", "Poland"),
        ("Belarus", "Russia"),
        ("Belarus", "Ukraine"),
        ("China", "India"),
        ("China", "Russia"),
        ("Czechia", "Germany"),
        ("Czechia", "Poland"),
        ("Estonia", "Latvia"),
        ("Estonia", "Russia"),
        ("France", "Germany"),
        ("France", "Italy"),
        ("France", "Spain"),
        ("Germany", "Poland"),
        ("Greece", "Turkey"),
        ("Latvia", "Lithuania"),
        ("Latvia", "Russia"),
        ("Lithuania", "Poland"),
        ("Lithuania", "Russia"),
        ("Poland", "Russia"),
        ("Poland", "Ukraine"),
        ("Portugal", "Spain"),
        ("Romania", "Ukraine"),
        ("Russia", "Ukraine"),
        ("Syria", "Turkey"),
    )
}


@dataclass(frozen=True)
class Table:
    """Labelled hands counted by (language set, word, handshape)."""

    languages: list[str]
    words: list[str]
    handshapes: list[str]
    counts: np.ndarray  # rows of (language, word, handshape, hands), as positions in the lists

    def usage(self) -> np.ndarray:
        """Hands per (language, handshape)."""
        table = np.zeros((len(self.languages), len(self.handshapes)), dtype=np.int64)
        np.add.at(table, (self.counts[:, 0], self.counts[:, 2]), self.counts[:, 3])
        return table

    def main_handshapes(self) -> np.ndarray:
        """Most frequent handshape per (language, word), or -1. Ties go to the first name."""
        language, word, handshape, hands = self.counts.T
        order = np.lexsort((handshape, -hands, word, language))
        language, word, handshape = language[order], word[order], handshape[order]
        first = np.ones(len(order), dtype=bool)
        first[1:] = (language[1:] != language[:-1]) | (word[1:] != word[:-1])
        main = np.full((len(self.languages), len(self.words)), -1)
        main[language[first], word[first]] = handshape[first]
        return main


@dataclass(frozen=True)
class Source:
    """Everything the findings need from the labelled files."""

    tables: dict[str, Table]  # one per entry of CHECKS
    positions: np.ndarray  # hands per (language, tenth of the video, handshape)
    copies: np.ndarray  # (language, word) pairs that reuse the video of an earlier word


# ---------------------------------------------------------------------------------------------
# Reading


def read_source(labelled_dir: str | Path, workers: int = 3) -> Source:
    files = find_labelled_files(labelled_dir)
    with ProcessPoolExecutor(workers) as pool:
        parts = list(pool.map(_summarise_file, files))
    counts = {check: pd.concat([part[0][check] for part in parts]) for check in CHECKS}
    positions = pd.concat([part[1] for part in parts])
    videos = pd.concat([part[2] for part in parts])

    names = [sorted(counts["all"][column].unique()) for column in ("language", "word", "class")]
    codes = [{name: i for i, name in enumerate(column)} for column in names]

    def encode(frame: pd.DataFrame, columns: Sequence[str]) -> np.ndarray:
        lookup = dict(zip(("language", "word", "class"), codes, strict=True))
        values = [frame[c].map(lookup[c]) if c in lookup else frame[c] for c in columns]
        return np.stack([column.to_numpy(dtype=np.int64) for column in values], axis=1)

    tables = {
        check: Table(*names, encode(frame, ("language", "word", "class", "hands")))
        for check, frame in counts.items()
    }
    profile = np.zeros((len(names[0]), POSITION_BINS, len(names[2])), dtype=np.int64)
    language, part, handshape, hands = encode(positions, ("language", "part", "class", "hands")).T
    np.add.at(profile, (language, part, handshape), hands)

    videos = videos.sort_values(["language", "word"])
    copies = videos[videos.duplicated(["language", "video"])]
    return Source(tables, profile, encode(copies, ("language", "word")))


def _summarise_file(path: Path) -> tuple[dict[str, pd.DataFrame], pd.DataFrame, pd.DataFrame]:
    data = read_labelled(path).frame
    rows = pd.DataFrame(
        {
            # Plain strings, because every file has its own categories.
            **{column: data[column].astype(str) for column in ("language", "word", "class")},
            "conf": data["conf"],
            "frame": data["frame"],
            "video": pd.util.hash_pandas_object(data[FEATURES], index=False),
        }
    )
    return summarise_rows(rows)


def summarise_rows(
    rows: pd.DataFrame,
) -> tuple[dict[str, pd.DataFrame], pd.DataFrame, pd.DataFrame]:
    """Count the rows of whole words: one table per check, one by position, one of videos."""
    entries = rows.groupby(["language", "word"], sort=False)
    first, last = entries["frame"].transform("min"), entries["frame"].transform("max")
    length = last - first
    rows = rows.assign(position=((rows["frame"] - first) / length.where(length > 0)).fillna(0.5))

    def count(selected: pd.DataFrame, columns: list[str]) -> pd.DataFrame:
        return selected.groupby(columns, observed=True).size().rename("hands").reset_index()

    tables = {
        check: count(rows[keep(rows)], ["language", "word", "class"])
        for check, keep in CHECKS.items()
    }
    long = rows[length >= MIN_VIDEO_FRAMES]
    part = (long["position"] * POSITION_BINS).astype(int).clip(upper=POSITION_BINS - 1)
    positions = count(long.assign(part=part), ["language", "part", "class"])
    # A sum does not depend on the order of the rows. Overflow is harmless in a hash.
    videos = entries["video"].sum().reset_index()
    return tables, positions, videos


# ---------------------------------------------------------------------------------------------
# Statistics


def compare_pairs(main: np.ndarray, sets: Sequence[int], n_handshapes: int) -> pd.DataFrame:
    """How often two sets give a word the same main handshape, and how often chance would.

    Chance is the average over all ways to shuffle the words of a set while its main handshapes
    stay the same. That average needs no simulation: it is the sum over handshapes of the
    product of their shares in the two sets, taken over the words that both sets have.
    """
    result = []
    for a, b in combinations(sets, 2):
        shared = (main[a] >= 0) & (main[b] >= 0)
        n = int(shared.sum())
        if n == 0:
            continue
        shares = [np.bincount(main[s, shared], minlength=n_handshapes) / n for s in (a, b)]
        observed = float((main[a, shared] == main[b, shared]).mean())
        result.append((a, b, n, observed, float(shares[0] @ shares[1])))
    frame = pd.DataFrame(result, columns=["a", "b", "words", "observed", "chance"])
    frame["ratio"] = frame["observed"] / frame["chance"]
    frame["kappa"] = (frame["observed"] - frame["chance"]) / (1 - frame["chance"])
    return frame


def beats_shuffles(
    main: np.ndarray, pairs: pd.DataFrame, rng: np.random.Generator, shuffles: int = 1000
) -> np.ndarray:
    """For each pair, the share of shuffles with fewer matches than the real data."""
    result = []
    for a, b in zip(pairs["a"], pairs["b"], strict=True):
        shared = (main[a] >= 0) & (main[b] >= 0)
        left, right = main[a, shared], main[b, shared]
        matches = (left == right).sum()
        below = sum(int((rng.permutation(left) == right).sum() < matches) for _ in range(shuffles))
        result.append(below / shuffles)
    return np.array(result)


def word_agreement(
    main: np.ndarray, sets: Sequence[int], n_handshapes: int
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """For each word: hands per handshape over sets, number of sets, agreement above chance.

    Agreement is the share of pairs of sets that give the word the same main handshape. Chance
    is what the overall main handshapes of the same sets would give.
    """
    main = main[list(sets)]
    votes, n = _votes(main, n_handshapes)
    return votes, n, _agreement_rate(votes, n) - _chance_rate(main, n_handshapes)


def _votes(main: np.ndarray, n_handshapes: int) -> tuple[np.ndarray, np.ndarray]:
    """Sets per (word, main handshape), and sets per word."""
    words = np.broadcast_to(np.arange(main.shape[1]), main.shape)
    known = main >= 0
    cells = words[known] * n_handshapes + main[known]
    votes = np.bincount(cells, minlength=main.shape[1] * n_handshapes)
    votes = votes.reshape(main.shape[1], n_handshapes)
    return votes, votes.sum(axis=1)


def _agreement_rate(votes: np.ndarray, n: np.ndarray) -> np.ndarray:
    return (votes * (votes - 1)).sum(axis=1) / np.maximum(n * (n - 1), 1)


def _chance_rate(main: np.ndarray, n_handshapes: int) -> np.ndarray:
    """Expected agreement of each word if every set drew from its own main handshapes."""
    has = main >= 0
    n = has.sum(axis=0)
    shares = np.stack(
        [np.bincount(m[m >= 0], minlength=n_handshapes) / max((m >= 0).sum(), 1) for m in main]
    )
    total, squares = has.T @ shares, has.T @ shares**2
    return ((total**2).sum(axis=1) - squares.sum(axis=1)) / np.maximum(n * (n - 1), 1)


def shuffled_maximum(
    main: np.ndarray,
    sets: Sequence[int],
    n_handshapes: int,
    eligible: np.ndarray,
    rng: np.random.Generator,
    shuffles: int = 200,
) -> float:
    """Agreement above chance that the best word reaches in only 5% of the shuffles.

    Comparing with the best word of each shuffle allows for the thousands of words we look at.
    """
    main = main[list(sets)]
    # Shuffling moves handshapes between words of a set, so the chance rate stays the same.
    chance = _chance_rate(main, n_handshapes)[eligible]
    best = []
    for _ in range(shuffles):
        shuffled = main.copy()
        for row in shuffled:
            words = np.flatnonzero(row >= 0)
            row[words] = row[rng.permutation(words)]
        votes, n = _votes(shuffled[:, eligible], n_handshapes)
        best.append((_agreement_rate(votes, n) - chance).max())
    return float(np.quantile(best, 0.95))


def rank_correlation(x: pd.Series, y: pd.Series) -> float:
    """Spearman correlation."""
    return float(np.corrcoef(x.rank(), y.rank())[0, 1])


def country_of(name: str) -> str | None:
    """Country of a set: the part in brackets, or the country that the name points to."""
    if name.endswith(")"):
        return name[name.index("(") + 1 : -1]
    return COUNTRIES.get(name)


def without_set_levels(pairs: pd.DataFrame) -> np.ndarray:
    """Ratio of each pair minus what is usual for its two sets.

    A noisy set has low ratios with every partner. The level of each set comes from a least
    squares fit in which a pair is the sum of its two sets.
    """
    sets = sorted({*pairs["a"], *pairs["b"]})
    member = np.stack([(pairs["a"] == s) | (pairs["b"] == s) for s in sets], axis=1).astype(float)
    ratio = pairs["ratio"].to_numpy()
    levels, *_ = np.linalg.lstsq(member, ratio, rcond=None)
    return ratio - member @ levels


def neighbour_test(
    pairs: pd.DataFrame, languages: list[str], rng: np.random.Generator, shuffles: int = 5000
) -> tuple[pd.DataFrame, float]:
    """Mark pairs with a land border and test the difference of their mean ratio.

    Returns the pairs of sets with a known country, and a p-value. Pairs that share a set are
    not independent, so the test shuffles whole countries between sets, not single pairs.
    """
    country = [country_of(name) for name in languages]
    known = [country[a] is not None and country[b] is not None for a, b in _ids(pairs)]
    pairs = pairs[known].reset_index(drop=True)
    sets = sorted({*pairs["a"], *pairs["b"]})
    position = {s: i for i, s in enumerate(sets)}
    border = np.array([[_border(country[a], country[b]) for b in sets] for a in sets])
    a, b = (pairs[column].map(position).to_numpy() for column in ("a", "b"))
    ratio = pairs["ratio"].to_numpy()

    def difference(order: np.ndarray) -> float:
        touching = border[order[a], order[b]]
        return ratio[touching].mean() - ratio[~touching].mean()

    real = difference(np.arange(len(sets)))
    larger = sum(difference(rng.permutation(len(sets))) >= real for _ in range(shuffles))
    return pairs.assign(border=border[a, b]), (larger + 1) / (shuffles + 1)


def _ids(pairs: pd.DataFrame) -> zip:
    return zip(pairs["a"], pairs["b"], strict=True)


def _border(first: str | None, second: str | None) -> bool:
    return frozenset((first, second)) in BORDERS


# ---------------------------------------------------------------------------------------------
# Findings


def build_findings(source: Source) -> dict:
    """All findings as one JSON-ready object. The same source always gives the same numbers."""
    table = source.tables["all"]
    words_per_set = (table.main_handshapes() >= 0).sum(axis=1)
    large = [i for i, n in enumerate(words_per_set) if n >= MIN_WORDS]
    mains = {check: t.main_handshapes() for check, t in source.tables.items()}
    n = len(table.handshapes)
    keys, pairs = _well_covered(
        {check: compare_pairs(main, large, n) for check, main in mains.items()}
    )
    return {
        "settings": {
            "sets": len(table.languages),
            "largeSets": len(large),
            "minWords": MIN_WORDS,
            "minConfidence": MIN_CONFIDENCE,
            "edge": EDGE,
            "minSets": MIN_SETS,
            "minSharedWords": MIN_SHARED_WORDS,
        },
        "words": _words(source, mains, large),
        "agreement": _agreement(source, mains, keys, pairs),
        "neighbours": _neighbours(table, pairs),
        "spoken": _spoken(table, pairs),
        "frequency": _frequency(source.tables, pairs),
        "common": _common(source, mains, large),
        "unusual": _unusual(source, mains, large),
        "pairs": _pair_list(table, pairs),
    }


def _words(source: Source, mains: dict[str, np.ndarray], large: list[int]) -> dict:
    table = source.tables["all"]
    n_handshapes = len(table.handshapes)
    everyone = range(len(table.languages))
    runs = {check: (main, everyone) for check, main in mains.items()}
    runs["large"] = (mains["all"], large)

    ranked = word_agreement(mains["all"], everyone, n_handshapes)[1] >= MIN_SETS
    results, passed = {}, ranked.copy()
    thresholds = {}
    for check, (main, sets) in runs.items():
        votes, sets_with, excess = word_agreement(main, sets, n_handshapes)
        eligible = ranked & (sets_with >= (MIN_SETS if check == "all" else MIN_SETS_IN_CHECK))
        rng = np.random.default_rng(SEED)
        limit = shuffled_maximum(main, sets, n_handshapes, eligible, rng)
        above = eligible & (excess > limit)
        results[check] = (votes, sets_with, excess)
        thresholds[check] = {"words": int(eligible.sum()), "above": int(above.sum())}
        # The main handshape has to stay the same as well, not only the strength of agreement.
        passed &= above & (votes.argmax(axis=1) == results["all"][0].argmax(axis=1))

    votes, sets_with, excess = results["all"]
    chosen: list[int] = []
    for word in np.argsort(-excess, kind="stable"):
        if len(chosen) == TOP_WORDS:
            break
        # Two forms of one word usually show the same video, so only the stronger one is listed.
        if passed[word] and not any(_same_stem(table.words[word], table.words[o]) for o in chosen):
            chosen.append(int(word))

    def score(check: str, word: int) -> dict:
        main_handshape = results["all"][0][word].argmax()
        check_votes, check_sets, _ = results[check]
        return {"same": int(check_votes[word, main_handshape]), "sets": int(check_sets[word])}

    return {
        "ranked": thresholds["all"]["words"],
        "aboveChance": thresholds["all"]["above"],
        "passedAll": int(passed.sum()),
        "medianSame": float(np.median(votes.max(axis=1)[ranked] / sets_with[ranked]).round(3)),
        "top": [
            {
                "word": table.words[word],
                "handshape": table.handshapes[votes[word].argmax()],
                **score("all", word),
                "checks": {check: score(check, word) for check in runs if check != "all"},
            }
            for word in chosen
        ],
        "checks": {check: value for check, value in thresholds.items() if check != "all"},
    }


def _same_stem(first: str, second: str) -> bool:
    """Whether one word begins with the other, such as "knit" and "knitting"."""
    return first.startswith(second) or second.startswith(first)


def _pair_summary(pairs: pd.DataFrame) -> dict:
    return {
        "pairs": len(pairs),
        "observed": round(float(pairs["observed"].mean()), 4),
        "chance": round(float(pairs["chance"].mean()), 4),
        "ratio": round(float(pairs["ratio"].mean()), 3),
        "kappa": round(float(pairs["kappa"].mean()), 4),
        "aboveChance": int((pairs["observed"] > pairs["chance"]).sum()),
    }


def _agreement(
    source: Source, mains: dict[str, np.ndarray], keys: pd.DataFrame, pairs: dict[str, pd.DataFrame]
) -> dict:
    table = source.tables["all"]
    beaten = beats_shuffles(mains["all"], pairs["all"], np.random.default_rng(SEED))

    one_word_per_video = mains["all"].copy()
    one_word_per_video[source.copies[:, 0], source.copies[:, 1]] = -1
    merged = mains["all"].copy()
    open_hands = [i for i, name in enumerate(table.handshapes) if name in OPEN_HANDS]
    if open_hands:
        merged[np.isin(merged, open_hands)] = open_hands[0]
    sets = sorted({*keys["a"], *keys["b"]})
    extra = {
        name: keys.merge(compare_pairs(main, sets, len(table.handshapes)), on=["a", "b"])
        for name, main in (("oneWordPerVideo", one_word_per_video), ("openHandsMerged", merged))
    }
    checks = {**{check: pairs[check] for check in CHECKS if check != "all"}, **extra}
    return {
        **_pair_summary(pairs["all"]),
        "beatShuffles99": int((beaten >= 0.99).sum()),
        "checks": {check: _pair_summary(frame) for check, frame in checks.items()},
    }


def _well_covered(
    pairs: dict[str, pd.DataFrame],
) -> tuple[pd.DataFrame, dict[str, pd.DataFrame]]:
    """Pairs with enough shared words in the main result, ranked by ratio in every check.

    All tables keep the same pairs in the same order. Returns the pairs and the tables.
    """
    keys = pairs["all"].loc[pairs["all"]["words"] >= MIN_SHARED_WORDS, ["a", "b"]]
    keys = keys.reset_index(drop=True)
    frames = {check: keys.merge(frame, on=["a", "b"], how="left") for check, frame in pairs.items()}
    return keys, {
        check: frame.assign(rank=frame["ratio"].rank(ascending=False, method="first").astype(int))
        for check, frame in frames.items()
    }


def _pair_list(table: Table, pairs: dict[str, pd.DataFrame]) -> list[dict]:
    """Every compared pair, the closest first."""
    base = pairs["all"]
    similarity = similarity_matrix(table.usage())
    country = [country_of(name) for name in table.languages]
    rows = []
    for i in base.sort_values("rank").index:
        a, b = int(base.at[i, "a"]), int(base.at[i, "b"])
        known = country[a] is not None and country[b] is not None
        rows.append(
            {
                "a": slugify(table.languages[a]),
                "b": slugify(table.languages[b]),
                "words": int(base.at[i, "words"]),
                "observed": round(float(base.at[i, "observed"]), 4),
                "chance": round(float(base.at[i, "chance"]), 4),
                "ratio": round(float(base.at[i, "ratio"]), 3),
                "similarity": round(float(similarity[a, b]), 4),
                # None: the name of a set does not say which country it comes from.
                "border": _border(country[a], country[b]) if known else None,
            }
        )
    return rows


def _neighbours(table: Table, pairs: dict[str, pd.DataFrame]) -> dict:
    base = pairs["all"]
    worst = pd.concat([frame["rank"] for frame in pairs.values()], axis=1).max(axis=1)
    always = base[worst <= TOP_PAIRS].sort_values("rank")

    def means(frame: pd.DataFrame) -> dict:
        known, p = neighbour_test(frame, table.languages, np.random.default_rng(SEED))
        border = known["border"]
        return {
            "neighbours": round(float(known.loc[border, "ratio"].mean()), 3),
            "others": round(float(known.loc[~border, "ratio"].mean()), 3),
            "p": round(p, 4),
            "neighbourPairs": int(border.sum()),
            "otherPairs": int((~border).sum()),
        }

    results = {check: means(frame) for check, frame in pairs.items()}
    extra = {
        "setLevelsRemoved": means(base.assign(ratio=without_set_levels(base))),
        "withoutClosest": means(base.drop(index=always.index)),
    }
    return {
        **results["all"],
        "topRank": TOP_PAIRS,
        "alwaysInTop": [
            {
                "a": slugify(table.languages[int(row["a"])]),
                "b": slugify(table.languages[int(row["b"])]),
                "rank": int(row["rank"]),
                "worstRank": int(worst[i]),
            }
            for i, row in always.iterrows()
        ],
        "checks": {
            **{check: value for check, value in results.items() if check != "all"},
            **extra,
        },
    }


def _spoken(table: Table, pairs: dict[str, pd.DataFrame]) -> dict:
    """Pairs of sets named after the same spoken language."""
    base = pairs["all"]
    spoken = [name.split(" (")[0] for name in table.languages]

    def typical(s: int) -> float:
        return round(float(base.loc[(base["a"] == s) | (base["b"] == s), "ratio"].mean()), 3)

    rows = []
    for i, row in base.iterrows():
        a, b = int(row["a"]), int(row["b"])
        if spoken[a] != spoken[b]:
            continue
        rows.append(
            {
                "a": slugify(table.languages[a]),
                "b": slugify(table.languages[b]),
                "spoken": spoken[a],
                "words": int(row["words"]),
                "ratio": round(float(row["ratio"]), 3),
                "rank": int(row["rank"]),
                "typicalA": typical(a),
                "typicalB": typical(b),
                "checks": {
                    check: {
                        "ratio": round(float(frame.loc[i, "ratio"]), 3),
                        "rank": int(frame.loc[i, "rank"]),
                        "words": int(frame.loc[i, "words"]),
                    }
                    for check, frame in pairs.items()
                    if check != "all"
                },
            }
        )
    rows.sort(key=lambda row: row["rank"])
    return {
        "pairs": rows,
        "allPairs": len(base),
        "typical": round(float(base["ratio"].mean()), 3),
        "checks": {
            check: {"typical": round(float(frame["ratio"].mean()), 3)}
            for check, frame in pairs.items()
            if check != "all"
        },
    }


def _frequency(tables: dict[str, Table], pairs: dict[str, pd.DataFrame]) -> dict:
    """Whether sets with similar handshape frequencies also agree on single words."""
    languages = tables["all"].languages
    results, frames = {}, {}
    for check, frame in pairs.items():
        matrix = similarity_matrix(tables[check].usage())
        frame = frame.assign(
            similarity=[matrix[a, b] for a, b in zip(frame["a"], frame["b"], strict=True)]
        )
        frame["similarityRank"] = frame["similarity"].rank(ascending=False, method="first")
        frames[check] = frame
        results[check] = {
            "correlation": round(rank_correlation(frame["similarity"], frame["ratio"]), 3)
        }
    base = frames["all"]
    # The example is the pair whose word matches fall furthest behind its frequency rank, among
    # the ten pairs with the most similar frequencies.
    example = base[base["similarityRank"] <= 10].sort_values("rank").index[-1]

    def describe(frame: pd.DataFrame) -> dict:
        row = frame.loc[example]
        return {
            "similarity": round(float(row["similarity"]), 3),
            "similarityRank": int(row["similarityRank"]),
            "ratio": round(float(row["ratio"]), 3),
            "rank": int(row["rank"]),
        }

    return {
        **results["all"],
        "example": {
            "a": slugify(languages[int(base.loc[example, "a"])]),
            "b": slugify(languages[int(base.loc[example, "b"])]),
            **describe(base),
        },
        "checks": {
            check: {**results[check], "example": describe(frame)}
            for check, frame in frames.items()
            if check != "all"
        },
    }


def _concentration(usage: np.ndarray, top: np.ndarray) -> dict:
    """How much the given handshapes cover, over all sets together and in each set."""
    shares = usage / usage.sum(axis=1, keepdims=True)
    cumulative = np.sort(shares, axis=1)[:, ::-1].cumsum(axis=1)
    # Rounding can leave a sum a hair under one half.
    needed = (cumulative < 0.5 - 1e-12).sum(axis=1) + 1
    in_sets = shares[:, top].sum(axis=1)
    return {
        "share": round(float(usage[:, top].sum() / usage.sum()), 4),
        "lowest": round(float(in_sets.min()), 4),
        "highest": round(float(in_sets.max()), 4),
        "halfMin": int(needed.min()),
        "halfMax": int(needed.max()),
    }


def _main_usage(main: np.ndarray, n_handshapes: int) -> np.ndarray:
    """Words per (language, main handshape)."""
    return np.stack([np.bincount(row[row >= 0], minlength=n_handshapes) for row in main])


def _common(source: Source, mains: dict[str, np.ndarray], large: list[int]) -> dict:
    table = source.tables["all"]
    usage = table.usage()
    shares = usage / usage.sum(axis=1, keepdims=True)
    order = np.argsort(-usage.sum(axis=0), kind="stable")
    ranks = np.argsort(np.argsort(-shares, axis=1, kind="stable"), axis=1)
    top = order[:5]
    return {
        **_concentration(usage, top),
        "handshapes": len(table.handshapes),
        "top": [
            {
                "handshape": table.handshapes[h],
                "share": round(float(usage[:, h].sum() / usage.sum()), 4),
                "lowest": round(float(shares[:, h].min()), 4),
                "highest": round(float(shares[:, h].max()), 4),
                "inTopTen": int((ranks[:, h] < 10).sum()),
            }
            for h in order[:TOP_HANDSHAPES]
        ],
        "checks": {
            **{
                check: _concentration(source.tables[check].usage(), top)
                for check in CHECKS
                if check != "all"
            },
            "large": _concentration(usage[large], top),
            "mainOnly": _concentration(_main_usage(mains["all"], len(table.handshapes)), top),
        },
    }


def _unusual(source: Source, mains: dict[str, np.ndarray], large: list[int]) -> dict:
    """The large set least similar to the others, and the handshape that sets it apart."""
    table = source.tables["all"]
    usage = {check: t.usage()[large] for check, t in source.tables.items()}
    usage["mainOnly"] = _main_usage(mains["all"], len(table.handshapes))[large]

    def mean_similarity(counts: np.ndarray) -> np.ndarray:
        return (similarity_matrix(counts).sum(axis=1) - 1) / (len(large) - 1)

    similarity = {check: mean_similarity(counts) for check, counts in usage.items()}
    row = int(similarity["all"].argmin())
    base = usage["all"] / usage["all"].sum(axis=1, keepdims=True)
    handshape = int((base[row] - np.median(base, axis=0)).argmax())
    others = [i for i in range(len(large)) if i != row]

    def describe(check: str) -> dict:
        share = usage[check][:, handshape] / usage[check].sum(axis=1)
        return {
            "share": round(float(share[row]), 4),
            "typical": round(float(np.median(share[others])), 4),
            "nextHighest": round(float(share[others].max()), 4),
            "similarity": round(float(similarity[check][row]), 3),
            "typicalSimilarity": round(float(np.median(similarity[check])), 3),
            "similarityRankFromLast": int((similarity[check] < similarity[check][row]).sum()) + 1,
        }

    profile = source.positions[large]
    profile = profile[:, :, handshape] / np.maximum(profile.sum(axis=2), 1)
    return {
        "set": slugify(table.languages[large[row]]),
        "handshape": table.handshapes[handshape],
        **describe("all"),
        "profile": {
            "set": profile[row].round(4).tolist(),
            "typical": np.median(profile[others], axis=0).round(4).tolist(),
            "highestOther": profile[others].max(axis=0).round(4).tolist(),
        },
        "checks": {check: describe(check) for check in usage if check != "all"},
    }


# ---------------------------------------------------------------------------------------------


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Compute the numbers of the Findings page.")
    parser.add_argument("labelled_dir", type=Path, help="folder with *_dataset_labeled.csv files")
    parser.add_argument("out_json", type=Path, help="JSON file to write")
    parser.add_argument("--workers", type=int, default=3, help="files read at the same time")
    args = parser.parse_args(argv)
    findings = build_findings(read_source(args.labelled_dir, args.workers))
    text = json.dumps(findings, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    args.out_json.write_text(text, encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
