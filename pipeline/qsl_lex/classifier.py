"""The handshape classifier: 21 hand keypoints in, a handshape name out.

It learns from labels that another classifier made. Its scores say how often it repeats those
labels. They do not say how often either of the two is right.
"""

import argparse
import json
import warnings
from collections import Counter
from collections.abc import Callable
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from sklearn.base import BaseEstimator
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import precision_recall_fscore_support
from sklearn.model_selection import ShuffleSplit, StratifiedGroupKFold
from sklearn.neighbors import KNeighborsClassifier
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer, StandardScaler

from .dataset import find_labelled_files, read_labelled
from .keypoints import FEATURES, KEYPOINT_COLUMNS, LABELLED_COLUMNS, N_LANDMARKS

WORD_GROUP = "word_group"
WEIGHT = "weight"
# The source files hold no label with a confidence below this.
MIN_CONFIDENCE = 0.5
TEST_FOLDS = 5
COMPARISON_PER_CLASS = 3000
MAIN_CONFUSIONS = 15

_FINGERTIPS = [4, 8, 12, 16, 20]
# Landmark that each of the landmarks 1..20 is joined to: every finger is a chain from the wrist.
_PARENTS = [0 if i % 4 == 1 else i - 1 for i in range(1, N_LANDMARKS)]


def load_training_sample(labelled_dir: str | Path, per_class: int, seed: int) -> pd.DataFrame:
    """Read all usable labelled files and keep at most ``per_class`` random rows of each class.

    Files that are copies of another file and exact duplicate rows are left out. Two columns are
    added. ``word_group`` joins words that share a video (see ``split_by_word``). ``weight`` is
    how many source rows one sampled row stands for, which undoes the cap when scores are averaged.
    """
    rng = np.random.default_rng(seed)
    sample = pd.DataFrame()
    class_rows: Counter[str] = Counter()
    word_hands = []
    for path in find_labelled_files(labelled_dir):
        frame = read_labelled(path).frame
        class_rows.update(frame["class"].value_counts().to_dict())
        hands = pd.util.hash_pandas_object(frame[FEATURES], index=False)
        word_hands.append(
            pd.DataFrame({"word": frame["word"].astype(str), "hand": hands}).drop_duplicates()
        )
        frame["order"] = rng.random(len(frame))
        # Capping after every file keeps memory flat.
        sample = _cap(pd.concat([sample, _cap(frame, per_class)]), per_class)

    groups = _word_groups(pd.concat(word_hands, ignore_index=True))
    sample = sample.drop(columns="order").reset_index(drop=True)
    sample[WORD_GROUP] = sample["word"].map(groups).astype("int32")
    sample[WEIGHT] = sample["class"].map(class_rows) / sample["class"].map(
        sample["class"].value_counts()
    )
    return sample


def _cap(frame: pd.DataFrame, per_class: int) -> pd.DataFrame:
    """The rows with the smallest random ``order`` in each class, with plain text columns."""
    rank = frame.groupby("class", observed=True)["order"].rank(method="first")
    kept = frame[rank <= per_class]
    # Categories differ from file to file, and pandas cannot join them without losing the type.
    return kept.astype({"class": str, "word": str, "language": str})


def _word_groups(word_hands: pd.DataFrame) -> dict[str, int]:
    """Number the groups of words that are linked by at least one identical hand."""
    words, word_names = pd.factorize(word_hands["word"])
    hands, hand_values = pd.factorize(word_hands["hand"])
    size = len(word_names) + len(hand_values)
    links = coo_matrix(
        (np.ones(len(words), dtype=np.int8), (words, hands + len(word_names))), shape=(size, size)
    )
    _, group = connected_components(links, directed=False)
    return dict(zip(word_names, group[: len(word_names)].tolist(), strict=True))


def split_by_word(frame: pd.DataFrame, seed: int) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Split into about 80% training and 20% test rows that have no word in common.

    Frames of one video are nearly the same picture, so a word must be on one side only. Words
    with the same meaning often share one video, so whole word groups move together.
    """
    folds = StratifiedGroupKFold(TEST_FOLDS, shuffle=True, random_state=seed)
    with warnings.catch_warnings():
        # Some classes have fewer rows than folds. They still go to one side or the other.
        warnings.filterwarnings("ignore", message="The least populated class")
        train_rows, test_rows = next(folds.split(frame, frame["class"], frame[WORD_GROUP]))
    return frame.iloc[train_rows], frame.iloc[test_rows]


def hand_geometry(keypoints: np.ndarray) -> np.ndarray:
    """Add bone directions, bone lengths and fingertip distances to the 42 coordinates."""
    points = keypoints.reshape(-1, N_LANDMARKS, 2)
    bones = points[:, 1:] - points[:, _PARENTS]
    lengths = np.linalg.norm(bones, axis=2)
    # A bone that points at the camera has almost no length, and its direction is only noise.
    directions = bones / np.maximum(lengths, 1e-3)[:, :, None]
    tips = points[:, _FINGERTIPS]
    first, second = np.triu_indices(len(_FINGERTIPS), 1)
    spread = np.linalg.norm(tips[:, first] - tips[:, second], axis=2)
    parts = [keypoints, directions.reshape(len(points), -1), lengths, spread]
    return np.concatenate(parts, axis=1).astype("float32")


def _network(
    seed: int, hidden: tuple[int, ...] = (512, 512), epochs: int = 12, batch: int = 1024
) -> Pipeline:
    return Pipeline(
        [
            ("geometry", FunctionTransformer(hand_geometry)),
            ("scale", StandardScaler()),
            (
                "model",
                MLPClassifier(
                    hidden,
                    batch_size=batch,
                    learning_rate_init=2e-3,
                    max_iter=epochs,
                    random_state=seed,
                ),
            ),
        ]
    )


def _fit(model: Pipeline, frame: pd.DataFrame) -> Pipeline:
    options = {}
    if WEIGHT in frame and not isinstance(model[-1], KNeighborsClassifier):
        # Full weights would drown the rare classes, no weights would make them as likely as the
        # common ones. The square root is between the two.
        weight = np.sqrt(frame[WEIGHT].to_numpy())
        options["model__sample_weight"] = weight / weight.mean()
    with warnings.catch_warnings():
        # The number of epochs is a time budget, so stopping before convergence is expected.
        warnings.filterwarnings("ignore", message="Stochastic Optimizer: Maximum iterations")
        # With fewer rows than one batch, a batch of all rows is what we want.
        warnings.filterwarnings("ignore", message="Got `batch_size` less than 1")
        return model.fit(_features(frame), frame["class"].to_numpy(dtype=object), **options)


def _features(frame: pd.DataFrame) -> np.ndarray:
    return frame[FEATURES].to_numpy(dtype="float32")


def train(frame: pd.DataFrame, seed: int) -> Pipeline:
    """Fit the classifier on labelled rows."""
    return _fit(_network(seed), frame)


def evaluate(model: BaseEstimator, frame: pd.DataFrame) -> dict:
    """Compare predictions with the labels in ``frame``.

    With a ``weight`` column, every average is an estimate for the full source data. Recall and
    the shares in ``confusions`` are within one class, so the weights do not change them.
    """
    truth = frame["class"].to_numpy(dtype=object)
    weight = frame[WEIGHT].to_numpy() if WEIGHT in frame else np.ones(len(frame))
    probabilities = model.predict_proba(_features(frame))
    ranked = model.classes_[np.argsort(-probabilities, axis=1)[:, :3]]
    predicted = ranked[:, 0]

    classes, support = np.unique(truth.astype(str), return_counts=True)
    precision, recall, f1, _ = precision_recall_fscore_support(
        truth, predicted, labels=classes, sample_weight=weight, zero_division=0
    )
    class_weight = pd.Series(weight).groupby(truth).sum()
    return {
        "rows": len(frame),
        "words": int(frame["word"].nunique()),
        "classes": len(classes),
        "top1": _rounded(np.average(predicted == truth, weights=weight)),
        "top3": _rounded(np.average((ranked == truth[:, None]).any(axis=1), weights=weight)),
        "macroF1": _rounded(f1.mean()),
        "meanRecall": _rounded(recall.mean()),
        "majorityClass": str(class_weight.idxmax()),
        "majorityBaseline": _rounded(class_weight.max() / class_weight.sum()),
        "perClass": {
            str(name): {
                "testRows": int(rows),
                "recall": _rounded(class_recall),
                "precision": _rounded(class_precision),
            }
            for name, rows, class_recall, class_precision in zip(
                classes, support, recall, precision, strict=True
            )
        },
        "confusions": _confusions(truth, predicted, weight),
    }


def _confusions(truth: np.ndarray, predicted: np.ndarray, weight: np.ndarray) -> list[dict]:
    """The label pairs that account for most of the disagreement, largest first."""
    pairs = pd.DataFrame({"source": truth, "model": predicted, "weight": weight})
    totals = pairs.groupby("source")["weight"].sum()
    wrong = pairs[pairs["source"] != pairs["model"]]
    counts = wrong.groupby(["source", "model"])["weight"].sum()
    top = counts.sort_values(ascending=False, kind="stable").head(MAIN_CONFUSIONS)
    return [
        {
            "source": source,
            "model": model,
            "shareOfSource": _rounded(count / totals[source]),
            "shareOfDisagreement": _rounded(count / counts.sum()),
        }
        for (source, model), count in top.items()
    ]


def _rounded(value: float) -> float:
    return round(float(value), 4)


def save_model(model: BaseEstimator, path: str | Path) -> None:
    """Write a trained model to a joblib file."""
    joblib.dump(model, path, compress=3)


def load_model(path: str | Path) -> BaseEstimator:
    """Read a model written by ``save_model``.

    Loading a joblib file can run any code stored in it. Only load model files that you made
    yourself or that come from someone you trust.
    """
    return joblib.load(path)


def classify_csv(
    keypoints_csv: str | Path,
    model: BaseEstimator,
    output_csv: str | Path,
    chunk_size: int = 50_000,
    min_confidence: float = MIN_CONFIDENCE,
) -> int:
    """Label every row of a keypoint CSV and return the number of rows written.

    ``conf`` is the probability that the model gives its own choice. Rows below
    ``min_confidence`` are left out, as they are in the source files. The keypoint columns are
    copied as text, so they stay exactly as they were.
    """
    written = 0
    # Everything is read as text. Otherwise the word "null" would become a missing value.
    chunks = pd.read_csv(
        keypoints_csv,
        usecols=KEYPOINT_COLUMNS,
        dtype=str,
        keep_default_na=False,
        chunksize=chunk_size,
    )
    with chunks, open(output_csv, "w", newline="", encoding="utf-8") as output:
        pd.DataFrame(columns=LABELLED_COLUMNS).to_csv(output, index=False)
        for chunk in chunks:
            if chunk.empty:
                continue
            probabilities = model.predict_proba(_features(chunk))
            chunk["class"] = model.classes_[probabilities.argmax(axis=1)]
            chunk["conf"] = probabilities.max(axis=1)
            kept = chunk.loc[chunk["conf"] >= min_confidence, LABELLED_COLUMNS]
            kept.to_csv(output, index=False, header=False)
            written += len(kept)
    return written


def _candidates(seed: int) -> dict[str, Callable[[], Pipeline]]:
    """Models worth comparing, from the simplest to the one in use."""

    def plain(model: BaseEstimator) -> Pipeline:
        return Pipeline([("model", model)])

    def without_geometry(hidden: tuple[int, ...]) -> Pipeline:
        network = _network(seed, hidden)
        return Pipeline(network.steps[1:])

    return {
        "5 nearest neighbours": lambda: plain(
            KNeighborsClassifier(5, weights="distance", algorithm="brute", n_jobs=2)
        ),
        "gradient boosting, 60 rounds": lambda: plain(
            HistGradientBoostingClassifier(
                learning_rate=0.05,
                max_iter=60,
                min_samples_leaf=50,
                l2_regularization=1.0,
                early_stopping=False,
                random_state=seed,
            )
        ),
        "network 128": lambda: without_geometry((128,)),
        "network 512-512": lambda: without_geometry((512, 512)),
        "network 512-512 with hand geometry": lambda: _network(seed),
    }


def _summary(scores: dict) -> dict:
    return {name: scores[name] for name in ("top1", "top3", "macroF1", "meanRecall")}


def _smaller(frame: pd.DataFrame, per_class: int, seed: int) -> pd.DataFrame:
    """Cap an already sampled frame further and keep the weights right."""
    order = pd.Series(np.random.default_rng(seed).random(len(frame)), index=frame.index)
    small = frame[order.groupby(frame["class"]).rank(method="first") <= per_class]
    class_rows = frame.groupby("class")[WEIGHT].sum()
    counts = small["class"].value_counts()
    return small.assign(**{WEIGHT: small["class"].map(class_rows / counts)})


def _compare_candidates(frame: pd.DataFrame, seed: int) -> list[dict]:
    fit_rows, check_rows = split_by_word(frame, seed)
    results = []
    for name, build in _candidates(seed).items():
        model = _fit(build(), fit_rows)
        results.append({"name": name, **_summary(evaluate(model, check_rows))})
    return results


def _compare_splits(frame: pd.DataFrame, seed: int) -> dict:
    """Score one model setup on the same rows, split in three ways."""
    rows = ShuffleSplit(1, test_size=1 / TEST_FOLDS, random_state=seed)
    train_rows, test_rows = next(rows.split(frame))
    # Without the groups every word is alone, although another word may show the same video.
    single_words = frame.assign(**{WORD_GROUP: pd.factorize(frame["word"])[0]})
    splits = {
        "byRow": (frame.iloc[train_rows], frame.iloc[test_rows]),
        "byWord": split_by_word(single_words, seed),
        "byWordGroup": split_by_word(frame, seed),
    }
    return {
        name: _summary(evaluate(train(fit_rows, seed), check_rows))
        for name, (fit_rows, check_rows) in splits.items()
    }


def measure(frame: pd.DataFrame, seed: int) -> dict:
    """Train on 80% of the words, test on the rest, and collect every number of docs/MODEL.md.

    The candidates are compared on training words only, so the test words play no part in the
    choice between them.
    """
    train_rows, test_rows = split_by_word(frame, seed)
    small = _smaller(train_rows, COMPARISON_PER_CLASS, seed)
    class_words = frame.groupby("class")["word"].nunique()
    class_rows = frame["class"].value_counts()
    return {
        "seed": seed,
        "sample": {
            "rows": len(frame),
            "words": int(frame["word"].nunique()),
            "wordGroups": int(frame[WORD_GROUP].nunique()),
            "classes": len(class_rows),
            "perClass": int(class_rows.max()),
            "cappedClasses": int((frame.groupby("class")[WEIGHT].first() > 1).sum()),
            "sourceRows": round(float(frame[WEIGHT].sum())),
        },
        "rareClasses": {
            str(name): {"rows": int(rows), "words": int(class_words[name])}
            for name, rows in class_rows.items()
            if rows < 200
        },
        "train": {
            "rows": len(train_rows),
            "words": int(train_rows["word"].nunique()),
            "classes": int(train_rows["class"].nunique()),
        },
        "test": evaluate(train(train_rows, seed), test_rows),
        "candidates": {"rows": len(small), "results": _compare_candidates(small, seed)},
        "splits": {"rows": len(small), "results": _compare_splits(small, seed)},
    }


def write_metrics(metrics: dict, path: str | Path) -> None:
    """Write the result of ``measure`` or ``evaluate`` as JSON."""
    Path(path).write_text(json.dumps(metrics, indent=2, ensure_ascii=False) + "\n", "utf-8")


def _main() -> None:
    """Reproduce docs/model-metrics.json and the final model, which is fitted on all words."""
    parser = argparse.ArgumentParser(prog="python -m qsl_lex.classifier", description=_main.__doc__)
    parser.add_argument("labelled_dir", type=Path)
    parser.add_argument("metrics_json", type=Path)
    parser.add_argument("model", type=Path)
    parser.add_argument("--per-class", type=int, default=10_000)
    parser.add_argument("--seed", type=int, default=2026)
    args = parser.parse_args()
    frame = load_training_sample(args.labelled_dir, args.per_class, args.seed)
    write_metrics(measure(frame, args.seed), args.metrics_json)
    save_model(train(frame, args.seed), args.model)


if __name__ == "__main__":
    # A model remembers where its functions live. Started this way, this file is called
    # "__main__", and no other program could load the model. The imported copy has the real name.
    from qsl_lex import classifier

    classifier._main()
