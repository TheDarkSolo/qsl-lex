import json
import shutil

import numpy as np
import pandas as pd
import pytest

from qsl_lex import findings
from qsl_lex.findings import (
    Table,
    compare_pairs,
    country_of,
    main,
    neighbour_test,
    shuffled_maximum,
    summarise_rows,
    without_set_levels,
    word_agreement,
)
from qsl_lex.keypoints import LABELLED_COLUMNS

RNG_SEED = 5


def random_main(n_sets, n_words, n_handshapes, seed=RNG_SEED):
    return np.random.default_rng(seed).integers(0, n_handshapes, (n_sets, n_words))


def test_main_handshape_is_the_most_frequent_and_ties_go_to_the_first_name():
    counts = np.array([[0, 0, 1, 5], [0, 0, 0, 2], [0, 1, 1, 3], [0, 1, 0, 3]])
    table = Table(["Turkish"], ["apple", "tree", "missing"], ["ej", "fk"], counts)
    assert table.main_handshapes().tolist() == [[1, 0, -1]]
    assert table.usage().tolist() == [[5, 8]]


def test_chance_is_the_average_over_shuffles():
    left, right = random_main(2, 60, 3)
    left[:20] = right[:20]
    pair = compare_pairs(np.stack([left, right]), [0, 1], 3).iloc[0]
    rng = np.random.default_rng(1)
    shuffled = np.mean([(rng.permutation(left) == right).mean() for _ in range(4000)])
    assert pair["chance"] == pytest.approx(shuffled, abs=0.005)
    assert pair["observed"] == (left == right).mean()


def test_only_words_that_both_sets_have_are_compared():
    pair = compare_pairs(np.array([[0, 1, -1, 1], [0, 0, 1, -1]]), [0, 1], 2).iloc[0]
    assert (pair["words"], pair["observed"]) == (2, 0.5)


def test_a_word_that_all_sets_share_stands_out_from_the_shuffles():
    sets = random_main(12, 300, 6)
    sets[:, 7] = 2
    votes, n, excess = word_agreement(sets, range(12), 6)
    limit = shuffled_maximum(
        sets, range(12), 6, np.ones(300, dtype=bool), np.random.default_rng(0), shuffles=50
    )
    assert votes[7, 2] == n[7] == 12
    assert np.flatnonzero(excess > limit).tolist() == [7]
    assert excess[np.arange(300) != 7].mean() == pytest.approx(0, abs=0.01)


def test_country_comes_from_the_name_or_is_unknown():
    names = ["German (Austria)", "Croatian", "Urdu", "International Signs"]
    assert [country_of(name) for name in names] == ["Austria", "Croatia", None, None]


def test_neighbours_are_marked_and_sets_without_a_country_are_left_out():
    languages = ["French", "Italian", "Japanese", "Urdu"]
    pairs = pd.DataFrame(
        [(0, 1, 2.0), (0, 2, 1.0), (1, 2, 1.0), (0, 3, 9.0)], columns=["a", "b", "ratio"]
    )
    known, p = neighbour_test(pairs, languages, np.random.default_rng(0), shuffles=200)
    assert known["border"].tolist() == [True, False, False]
    assert 0.2 < p < 0.5  # one of the three possible places for the only border


def test_a_set_that_is_low_with_everyone_does_not_count_against_a_pair():
    level = [0.5, 0.7, 0.9, 0.2]
    pairs = pd.DataFrame(
        [(a, b, level[a] + level[b]) for a in range(4) for b in range(a)],
        columns=["a", "b", "ratio"],
    )
    assert without_set_levels(pairs) == pytest.approx(0, abs=1e-9)


def test_the_middle_check_drops_both_ends_of_each_word():
    rows = pd.DataFrame(
        {
            "language": "Turkish",
            "word": ["apple"] * 11 + ["tree"],
            "class": "ej",
            "conf": [1.0] * 5 + [0.6] * 7,
            "frame": [*range(100, 111), 3],
            "video": np.arange(12, dtype=np.uint64),
        }
    )
    tables, positions, videos = summarise_rows(rows)
    hands = {check: dict(zip(t["word"], t["hands"], strict=True)) for check, t in tables.items()}
    assert hands == {
        "all": {"apple": 11, "tree": 1},
        "confident": {"apple": 5},
        "middle": {"apple": 7, "tree": 1},
        "strict": {"apple": 3},
    }
    assert positions.empty  # both words are shorter than 20 frames
    assert len(videos) == 2


@pytest.fixture
def labelled(tmp_path, monkeypatch):
    """Six sets with random handshapes, of which "sun" always gets the same one."""
    for name, value in {
        "MIN_WORDS": 10,
        "MIN_SHARED_WORDS": 10,
        "MIN_SETS": 5,
        "MIN_SETS_IN_CHECK": 5,
        "TOP_PAIRS": 2,
    }.items():
        monkeypatch.setattr(findings, name, value)
    rng = np.random.default_rng(RNG_SEED)
    folder = tmp_path / "labelled"
    folder.mkdir()
    rows = []
    for language in ("French", "Italian", "Japanese", "Polish", "Turkish", "Ukrainian"):
        for word in ["sun", *(f"s{i:03}" for i in range(80))]:
            handshape = "fk" if word == "sun" else rng.choice(["dk", "e", "ej", "fk", "hk", "mv"])
            hand = rng.uniform(-1, 1, 42).round(3)
            rows += [[handshape, 1.0, word, language, frame, 0, *hand] for frame in range(25)]
    path = folder / "s_dataset_labeled.csv"
    pd.DataFrame(rows, columns=LABELLED_COLUMNS).to_csv(path, index=False)
    return folder


def test_command_writes_the_same_findings_every_time(labelled, tmp_path):
    outputs = [tmp_path / "first.json", tmp_path / "second.json"]
    for output in outputs:
        assert main([str(labelled), str(output), "--workers", "1"]) == 0
    assert outputs[0].read_bytes() == outputs[1].read_bytes()

    result = json.loads(outputs[0].read_text())
    assert [item["word"] for item in result["words"]["top"]] == ["sun"]
    assert result["words"]["top"][0] | {"checks": None} == {
        "word": "sun",
        "handshape": "fk",
        "same": 6,
        "sets": 6,
        "checks": None,
    }
    assert result["agreement"]["pairs"] == len(result["pairs"]) == 15
    borders = {(p["a"], p["b"]) for p in result["pairs"] if p["border"]}
    assert borders == {("french", "italian"), ("polish", "ukrainian")}
    assert len(result["unusual"]["profile"]["set"]) == 10


def test_a_folder_without_files_is_an_error(labelled, tmp_path):
    shutil.rmtree(labelled)
    labelled.mkdir()
    with pytest.raises(FileNotFoundError):
        main([str(labelled), str(tmp_path / "out.json")])
