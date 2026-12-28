import json
import runpy

import numpy as np
import pandas as pd
import pytest

from qsl_lex import classifier
from qsl_lex.keypoints import FEATURES, KEYPOINT_COLUMNS, LABELLED_COLUMNS

SHAPES = ("flat", "fist", "point")


def make_rows(words, seed=0, frames=12):
    """Labelled rows for a few well separated made-up handshapes, all shapes in every word."""
    centres = np.random.default_rng(99).uniform(-0.8, 0.8, (len(SHAPES), len(FEATURES)))
    rng = np.random.default_rng(seed)
    rows = []
    for word in words:
        for frame in range(frames):
            shape = frame % len(SHAPES)
            hand = centres[shape] + rng.normal(0, 0.05, len(FEATURES))
            rows.append([SHAPES[shape], 0.9, word, "Czech", frame, 0, *hand])
    return pd.DataFrame(rows, columns=LABELLED_COLUMNS)


def with_groups(frame):
    groups = pd.factorize(frame["word"])[0]
    return frame.assign(**{classifier.WORD_GROUP: groups, classifier.WEIGHT: 1.0})


@pytest.fixture(scope="module")
def model():
    return classifier.train(make_rows([f"w{i}" for i in range(40)]), seed=0)


@pytest.fixture
def labelled_dir(tmp_path):
    a = make_rows(["apple", "ant"], seed=1)
    # Two words that show the same video, as synonyms do in the source.
    twin = a[a["word"] == "apple"].assign(word="aardvark")
    z = make_rows(["zebra", "null"], seed=2)
    pd.concat([a, a.head(5), twin]).to_csv(tmp_path / "a_dataset_labeled.csv", index=False)
    for letter in "xz":
        z.to_csv(tmp_path / f"{letter}_dataset_labeled.csv", index=False)
    return tmp_path


@pytest.mark.filterwarnings("ignore:skipping x_dataset")
def test_sample_skips_the_copy_and_duplicates_and_caps_classes(labelled_dir):
    full = classifier.load_training_sample(labelled_dir, per_class=1000, seed=0)
    assert len(full) == 5 * 12
    assert set(full["word"]) == {"apple", "ant", "aardvark", "zebra", "null"}
    assert (full[classifier.WEIGHT] == 1).all()

    capped = classifier.load_training_sample(labelled_dir, per_class=6, seed=0)
    assert capped["class"].value_counts().to_dict() == dict.fromkeys(SHAPES, 6)
    assert capped[classifier.WEIGHT].sum() == pytest.approx(len(full))
    again = classifier.load_training_sample(labelled_dir, per_class=6, seed=0)
    pd.testing.assert_frame_equal(capped, again)


@pytest.mark.filterwarnings("ignore:skipping x_dataset")
def test_words_that_share_a_video_are_in_one_group(labelled_dir):
    sample = classifier.load_training_sample(labelled_dir, per_class=1000, seed=0)
    group = sample.groupby("word")[classifier.WORD_GROUP].first()
    assert group["apple"] == group["aardvark"]
    assert group.nunique() == 4


def test_split_never_puts_one_group_on_both_sides():
    frame = with_groups(make_rows([f"w{i}" for i in range(20)]))
    frame[classifier.WORD_GROUP] //= 2
    train_rows, test_rows = classifier.split_by_word(frame, seed=0)
    assert len(train_rows) + len(test_rows) == len(frame)
    assert len(test_rows) > 0
    assert not set(train_rows[classifier.WORD_GROUP]) & set(test_rows[classifier.WORD_GROUP])


def test_model_learns_separable_shapes(model):
    scores = classifier.evaluate(model, make_rows(["new", "words"], seed=5))
    assert scores["top1"] == 1
    assert scores["macroF1"] == 1
    assert scores["confusions"] == []


class FixedModel:
    """Gives every row the same probabilities."""

    classes_ = np.array(["a", "b", "c", "d"], dtype=object)

    def predict_proba(self, features):
        return np.tile([0.6, 0.3, 0.06, 0.04], (len(features), 1))


def test_evaluate_counts_and_weights():
    frame = make_rows(["w"], frames=4).assign(**{"class": ["a", "a", "b", "d"]})
    scores = classifier.evaluate(FixedModel(), frame)
    assert (scores["top1"], scores["top3"]) == (0.5, 0.75)
    assert scores["perClass"]["b"] == {"testRows": 1, "recall": 0.0, "precision": 0.0}
    assert scores["perClass"]["a"]["precision"] == 0.5
    assert {pair["source"] for pair in scores["confusions"]} == {"b", "d"}

    weighted = classifier.evaluate(FixedModel(), frame.assign(weight=[1, 1, 7, 1]))
    assert (weighted["top1"], weighted["top3"]) == (0.2, 0.9)
    assert (weighted["majorityClass"], weighted["majorityBaseline"]) == ("b", 0.7)
    assert weighted["confusions"][0]["shareOfDisagreement"] == 0.875


def test_classify_csv_keeps_rows_and_survives_a_save(model, tmp_path):
    source = make_rows(["null", "tree"], seed=7)
    source[KEYPOINT_COLUMNS].to_csv(tmp_path / "in.csv", index=False)
    classifier.save_model(model, tmp_path / "model.joblib")
    loaded = classifier.load_model(tmp_path / "model.joblib")

    written = classifier.classify_csv(tmp_path / "in.csv", loaded, tmp_path / "out.csv", 5)
    text = {"dtype": str, "keep_default_na": False}
    result = pd.read_csv(tmp_path / "out.csv", **text)
    assert written == len(result) == len(source)
    assert list(result.columns) == LABELLED_COLUMNS
    assert list(result["class"]) == list(source["class"])
    assert list(result["word"]) == list(source["word"])
    assert result["conf"].astype(float).between(0.5, 1).all()
    copied = result[KEYPOINT_COLUMNS]
    pd.testing.assert_frame_equal(copied, pd.read_csv(tmp_path / "in.csv", **text))


def test_classify_csv_leaves_out_unsure_rows_and_accepts_an_empty_file(tmp_path):
    source, output = tmp_path / "in.csv", tmp_path / "out.csv"
    make_rows(["w"])[KEYPOINT_COLUMNS].to_csv(source, index=False)
    assert classifier.classify_csv(source, FixedModel(), output, 100, min_confidence=0.7) == 0
    assert classifier.classify_csv(source, FixedModel(), output, 100, min_confidence=0.6) == 12

    make_rows([])[KEYPOINT_COLUMNS].to_csv(source, index=False)
    assert classifier.classify_csv(source, FixedModel(), output) == 0
    assert list(pd.read_csv(output).columns) == LABELLED_COLUMNS


def test_measure_reports_every_part(monkeypatch, tmp_path):
    network = classifier._network
    monkeypatch.setattr(
        classifier,
        "_candidates",
        lambda seed: {"small": lambda: network(seed, (8,), epochs=1)},
    )
    frame = with_groups(make_rows([f"w{i}" for i in range(25)]))
    classifier.write_metrics(classifier.measure(frame, seed=0), tmp_path / "metrics.json")
    metrics = json.loads((tmp_path / "metrics.json").read_text("utf-8"))
    assert metrics["train"]["words"] + metrics["test"]["words"] == 25
    assert metrics["sample"]["sourceRows"] == len(frame)
    assert set(metrics["splits"]["results"]) == {"byRow", "byWord", "byWordGroup"}
    assert metrics["candidates"]["results"][0]["name"] == "small"


@pytest.mark.filterwarnings("ignore::RuntimeWarning")
def test_a_model_from_the_module_command_can_be_loaded_elsewhere(monkeypatch, tmp_path):
    # Training is tested above. Here only the way the command saves the model matters.
    frame = with_groups(make_rows(["w1"]))
    monkeypatch.setattr(classifier, "load_training_sample", lambda *args: frame)
    monkeypatch.setattr(classifier, "measure", lambda *args: {})
    path = tmp_path / "model.joblib"
    monkeypatch.setattr(
        "sys.argv", ["classifier", str(tmp_path), str(tmp_path / "m.json"), str(path)]
    )
    runpy.run_module("qsl_lex.classifier", run_name="__main__", alter_sys=True)
    # The functions inside the file must come from the package, not from "__main__".
    assert classifier.load_model(path)[0].func is classifier.hand_geometry
