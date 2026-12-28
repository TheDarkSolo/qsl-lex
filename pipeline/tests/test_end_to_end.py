"""Every command after keypoint extraction, run in order on a small made-up data set."""

import csv
import json

import numpy as np
import pytest

from qsl_lex.cli import main
from qsl_lex.keypoints import KEYPOINT_COLUMNS, LABELLED_COLUMNS

HANDSHAPES = ["aa1", "bb2", "cc3"]
LANGUAGES = ["Testish", "Testish (North)"]
# Ten words, so that some can be kept out of training for the test.
WORDS = [f"{letter}{name}" for letter in "ab" for name in ("one", "two", "three", "four", "five")]
FRAMES = 6


def hand(handshape: int, rng: np.random.Generator) -> list[float]:
    """A noisy copy of a fixed random hand, with the wrist at 0,0 as in real records."""
    base = np.random.default_rng(100 + handshape).uniform(-0.9, 0.9, 42)
    points = base + rng.normal(0, 0.02, 42)
    points[:2] = 0
    return points.round(6).tolist()


def handshape_of(word: str, language: str) -> int:
    # The first two handshapes are used by both languages and the third by one of them only.
    index = WORDS.index(word)
    return index % 3 if language == LANGUAGES[0] else index % 2


def write_csv(path, columns, rows):
    with path.open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(columns)
        writer.writerows(rows)


def run(*argv) -> None:
    assert main([str(arg) for arg in argv]) == 0


@pytest.fixture(scope="module")
def result(tmp_path_factory):
    """Run train, classify and export once and return the folder with their output."""
    root = tmp_path_factory.mktemp("end_to_end")
    labelled = root / "labelled"
    labelled.mkdir()
    rng = np.random.default_rng(0)
    for letter in "ab":
        rows = []
        for word in (word for word in WORDS if word.startswith(letter)):
            for language in LANGUAGES:
                shape = handshape_of(word, language)
                for frame in range(FRAMES):
                    rows.append(
                        [HANDSHAPES[shape], 0.9, word, language, frame, 0, *hand(shape, rng)]
                    )
        # A repeated row must be counted in rawRecords only.
        rows.append(rows[0])
        write_csv(labelled / f"{letter}_dataset_labeled.csv", LABELLED_COLUMNS, rows)

    new = [["cnew", LANGUAGES[0], i, 0, *hand(i % 3, rng)] for i in range(9)]
    write_csv(root / "c_dataset.csv", KEYPOINT_COLUMNS, new)

    model = root / "model.joblib"
    run("train", labelled, model, "--per-class", 50, "--metrics", root / "metrics.json")
    run("classify", root / "c_dataset.csv", model, labelled / "c_dataset_labeled.csv")
    run("export", labelled, root / "web", "--workers", 1)
    return root


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def test_classifier_recovers_the_handshapes(result):
    with (result / "labelled" / "c_dataset_labeled.csv").open(encoding="utf-8") as file:
        rows = list(csv.DictReader(file))
    assert list(rows[0]) == LABELLED_COLUMNS
    assert [row["class"] for row in rows] == [HANDSHAPES[i % 3] for i in range(9)]
    assert all(0.5 <= float(row["conf"]) <= 1 for row in rows)


def test_metrics_come_from_words_kept_out_of_training(result):
    metrics = read_json(result / "metrics.json")
    assert 0 < metrics["words"] < len(WORDS)
    assert metrics["top1"] == 1


def test_index_follows_the_contract(result):
    index = read_json(result / "web" / "index.json")
    records = len(WORDS) * len(LANGUAGES) * FRAMES + 9
    assert index["totals"] == {
        "rawRecords": records + 2,
        "records": records,
        "languages": 2,
        "handshapes": 3,
        "words": len(WORDS) + 1,
        "entries": len(WORDS) * 2 + 1,
    }
    assert [(item["id"], item["name"]) for item in index["languages"]] == [
        ("testish", "Testish"),
        ("testish-north", "Testish (North)"),
    ]
    assert sum(item["records"] for item in index["languages"]) == records

    handshapes = index["handshapes"]
    assert {item["id"] for item in handshapes} == set(HANDSHAPES)
    counts = [item["records"] for item in handshapes]
    assert counts == sorted(counts, reverse=True)
    assert sum(counts) == records
    assert {item["id"]: item["languages"] for item in handshapes} == {"aa1": 2, "bb2": 2, "cc3": 1}
    for item in handshapes:
        assert len(item["skeleton"]) == 21
        assert item["skeleton"][0] == [0, 0]


def test_language_and_word_files_hold_the_same_numbers(result):
    web = result / "web"
    index = read_json(web / "index.json")
    n_handshapes = len(index["handshapes"])
    from_languages = {}
    for item in index["languages"]:
        language = read_json(web / "languages" / f"{item['id']}.json")
        assert (language["id"], language["name"]) == (item["id"], item["name"])
        assert len(language["words"]) == item["words"]
        for word, frames, top in language["words"]:
            assert sum(count for _, count in top) == frames
            assert all(0 <= position < n_handshapes for position, _ in top)
            from_languages[word, item["id"]] = [frames, top]

    from_words = {
        (word, language): entry
        for path in (web / "words").glob("*.json")
        for word, entries in read_json(path).items()
        for language, entry in entries.items()
    }
    assert from_words == from_languages
    # The word labelled by the new model has three frames of each handshape.
    assert [count for _, count in from_words["cnew", "testish"][1]] == [3, 3, 3]


def test_similarity_is_a_symmetric_matrix_in_language_order(result):
    similarity = read_json(result / "web" / "similarity.json")
    matrix = np.array(similarity["matrix"])
    assert similarity["languages"] == ["testish", "testish-north"]
    assert matrix.shape == (2, 2)
    assert np.array_equal(matrix, matrix.T)
    assert np.array_equal(np.diag(matrix), [1, 1])
    assert 0 < matrix[0, 1] < 1
