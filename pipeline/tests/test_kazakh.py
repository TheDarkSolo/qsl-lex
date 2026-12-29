import json

import numpy as np
import pandas as pd
import pytest

from qsl_lex import kazakh
from qsl_lex.keypoints import FEATURES, LABELLED_COLUMNS
from qsl_lex.similarity import similarity_matrix

HEADER = "site_id\tkazakh\tenglish\tproject_word\tyoutube_id\n"


def counts(rows):
    return pd.DataFrame(rows, columns=["language", "word", "class", "n"])


def hand(seed):
    points = np.random.default_rng(seed).uniform(-1, 1, 42)
    points[:2] = 0
    # The middle knuckle is away from the wrist, so the hand has a direction.
    points[18:20] = [0.1, -0.9]
    return points


def write_labelled(path, rows):
    """rows: (class, word, language, frame)"""
    data = [
        [cls, 0.9, word, language, frame, 0, *hand(i)]
        for i, (cls, word, language, frame) in enumerate(rows)
    ]
    pd.DataFrame(data, columns=LABELLED_COLUMNS).to_csv(path, index=False)


def test_dictionary_is_keyed_by_video(tmp_path):
    path = tmp_path / "words.tsv"
    path.write_text(HEADER + "1\tСу\twater\twater\tvid1\n2\tАйран\tayran\t\tvid2\n", "utf-8")
    entries = kazakh.read_dictionary(path)
    assert entries["vid1"] == kazakh.DictionaryEntry("Су", "water", "water", "vid1")
    assert entries["vid2"].project_word == ""


def test_dictionary_with_a_repeated_video_is_refused(tmp_path):
    path = tmp_path / "words.tsv"
    path.write_text(HEADER + "1\tСу\twater\twater\tvid1\n2\tСүт\tmilk\tmilk\tvid1\n", "utf-8")
    with pytest.raises(ValueError, match="listed twice"):
        kazakh.read_dictionary(path)


def test_main_handshape_takes_the_most_hands_and_breaks_ties_by_name():
    main = kazakh.main_handshapes(
        counts([("A", "w", "b", 2), ("A", "w", "a", 2), ("A", "v", "a", 1), ("A", "v", "c", 5)])
    )
    assert main["A", "w"] == "a"
    assert main["A", "v"] == "c"


def test_similarity_to_equals_the_matrix_of_the_other_pages():
    rng = np.random.default_rng(3)
    table = rng.integers(0, 20, (4, 6)).astype(float)
    own = np.array([5.0, 0, 3, 1, 0, 9])
    expected = similarity_matrix(np.vstack([own, table]))[0, 1:]
    assert kazakh._similarity_to(own, table) == pytest.approx(expected)


def test_similar_sets_are_ranked_and_small_sets_left_out(monkeypatch):
    monkeypatch.setattr(kazakh, "MIN_SET_WORDS", 2)
    sources = counts(
        [
            ("Near", "w", "a", 9), ("Near", "v", "b", 1),
            ("Far", "w", "c", 9), ("Far", "v", "b", 1),
            ("Small", "w", "a", 9),
        ]
    )  # fmt: skip
    own = counts([("Kazakh", "x", "a", 8), ("Kazakh", "y", "b", 2), ("Kazakh", "z", "a", 3)])
    result = kazakh.compare_use(own, sources, rounds=50, seed=1)
    assert [item["name"] for item in result["sets"]] == ["Near", "Far"]
    assert 0 < result["sets"][0]["margin"] < 0.5
    assert sum(item["first"] for item in result["sets"]) == pytest.approx(1)
    # Two sets make one pair, and they have a tenth of their hands in common.
    assert result["typical"] == pytest.approx(
        similarity_matrix([[9, 1, 0], [0, 1, 9]])[0, 1], abs=1e-3
    )


def test_word_agreement_is_compared_with_chance(monkeypatch):
    monkeypatch.setattr(kazakh, "MIN_SHARED_WORDS", 4)
    words = [f"w{i}" for i in range(40)]
    shapes = ["a" if i % 2 else "b" for i in range(40)]
    own = pd.Series(shapes, index=words)
    same = main = kazakh.main_handshapes(
        counts([("Same", w, s, 1) for w, s in zip(words, shapes, strict=True)])
    )
    result = kazakh.compare_words(own, same, rounds=99, seed=1)
    assert result["observed"] == 1
    assert result["chance"] == pytest.approx(0.5, abs=0.05)
    assert result["p"] == 0.01
    assert result["setsAboveChance"] == result["sets"] == 1
    with pytest.raises(ValueError, match="enough words"):
        kazakh.compare_words(own.iloc[:2], main, rounds=9, seed=1)


class OneClassModel:
    classes_ = np.array(["a", "b"], dtype=object)

    def predict_proba(self, features):
        # Sure about every hand but the first one.
        scores = np.tile([0.1, 0.9], (len(features), 1))
        scores[0] = [0.45, 0.4]
        return scores


def test_source_rows_get_the_label_of_our_model(tmp_path, monkeypatch):
    path = tmp_path / "w_dataset_labeled.csv"
    write_labelled(path, [("z", "w", "A", i) for i in range(3)])
    monkeypatch.setattr(kazakh, "load_model", lambda _: OneClassModel())
    result = kazakh.relabel_sources(tmp_path, "model", workers=1)
    # The source class "z" is gone, and the unsure hand is left out.
    assert result.to_dict("records") == [{"language": "A", "word": "w", "class": "b", "n": 2}]


def test_build(tmp_path, monkeypatch):
    monkeypatch.setattr(kazakh, "MIN_SET_WORDS", 1)
    monkeypatch.setattr(kazakh, "MIN_SHARED_WORDS", 1)
    write_labelled(
        tmp_path / "k_dataset_labeled.csv",
        [
            ("a", "vid1", "x", 0),
            ("a", "vid1", "x", 1),
            ("b", "vid1", "x", 2),
            ("b", "vid2", "x", 0),
        ],
    )
    words = tmp_path / "words.tsv"
    words.write_text(
        HEADER + "1\tСу\twater\twater\tvid1\n2\tАйран\tayran\t\tvid2\n3\tСүт\tmilk\tmilk\tvid3\n",
        "utf-8",
    )
    sources = counts(
        [("Turkish", "water", "a", 3), ("Turkish", "milk", "b", 1), ("Urdu", "water", "b", 1)]
    )
    data = kazakh.build(tmp_path / "k_dataset_labeled.csv", words, sources, rounds=5)
    assert data["videos"] == 3
    assert data["hands"] == 4
    # The word without any hand is not listed.
    assert [word["word"] for word in data["words"]] == ["Су", "Айран"]
    assert data["words"][0]["shapes"] == [["a", 2], ["b", 1]]
    assert len(data["words"][0]["hand"]) == 21
    assert data["handshapes"][0] == {"id": "a", "share": 0.5, "others": 0.375}
    assert data["similar"]["sets"][0]["id"] == "turkish"
    assert data["agreement"]["words"] == 1
    json.dumps(data, allow_nan=False)


def test_build_refuses_an_unknown_video(tmp_path):
    write_labelled(tmp_path / "k_dataset_labeled.csv", [("a", "other", "x", 0)])
    words = tmp_path / "words.tsv"
    words.write_text(HEADER + "1\tСу\twater\twater\tvid1\n", "utf-8")
    with pytest.raises(ValueError, match="not in the dictionary: other"):
        kazakh.build(tmp_path / "k_dataset_labeled.csv", words, counts([]), rounds=1)


def test_sample_hand_without_a_direction_is_missing():
    assert kazakh.sample_hand(np.zeros((2, len(FEATURES)))) is None
