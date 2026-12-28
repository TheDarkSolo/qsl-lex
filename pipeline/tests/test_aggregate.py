import json

import numpy as np
import pandas as pd
import pytest

from qsl_lex.aggregate import align_hands, build_web_data, slugify
from qsl_lex.keypoints import LABELLED_COLUMNS

TURKISH, SYRIA = "Turkish", "Arabic (Syria)"


def make_hand(tip=0.0):
    """An upright hand with the index finger on the left; tip moves the little fingertip."""
    hand = np.zeros((21, 2))
    for finger, x in enumerate((-0.5, -0.3, 0.0, 0.2, 0.4)):
        for joint in range(4):
            hand[1 + 4 * finger + joint] = [x, -0.4 - 0.2 * joint]
    hand[20, 0] += tip
    return hand


def turn(hand, degrees):
    angle = np.radians(degrees)
    cos, sin = np.cos(angle), np.sin(angle)
    return hand @ np.array([[cos, sin], [-sin, cos]])


def write_labelled(folder, letter, rows):
    """rows: (class, word, language, hand) tuples, one frame each."""
    records = [
        [name, 1.0, word, language, frame, 0, *hand.ravel()]
        for frame, (name, word, language, hand) in enumerate(rows)
    ]
    path = folder / f"{letter}_dataset_labeled.csv"
    pd.DataFrame(records, columns=LABELLED_COLUMNS).to_csv(path, index=False)
    return path


@pytest.fixture
def source(tmp_path):
    folder = tmp_path / "labelled"
    folder.mkdir()
    write_labelled(
        folder,
        "a",
        [
            ("fk", "apple", TURKISH, make_hand()),
            ("ej", "apple", TURKISH, make_hand(0.1)),
            ("fk", "apple", TURKISH, make_hand()),
            ("ej", "apple", SYRIA, make_hand(0.5)),
        ],
    )
    write_labelled(
        folder,
        "n",
        [("ej", "null", TURKISH, make_hand(0.2)), ("na", "null", TURKISH, make_hand())],
    )
    return folder


def read_all(folder):
    return {
        path.relative_to(folder).as_posix(): path.read_bytes()
        for path in folder.rglob("*")
        if path.is_file()
    }


def load(folder, name):
    return json.loads((folder / name).read_text(encoding="utf-8"))


def test_writes_the_documented_files(source, tmp_path):
    out = tmp_path / "out"
    summary = build_web_data(source, out, workers=1)

    assert set(read_all(out)) == {
        "index.json",
        "similarity.json",
        "languages/arabic-syria.json",
        "languages/turkish.json",
        "words/a.json",
        "words/n.json",
    }
    index = load(out, "index.json")
    assert index["totals"] == {
        "rawRecords": 6,
        "records": 6,
        "languages": 2,
        "handshapes": 3,
        "words": 2,
        "entries": 3,
    }
    assert summary == {**index["totals"], "files": 2}
    assert index["languages"] == [
        {"id": "arabic-syria", "name": SYRIA, "records": 1, "words": 1},
        {"id": "turkish", "name": TURKISH, "records": 5, "words": 2},
    ]
    counts = [[h["id"], h["records"], h["words"], h["languages"]] for h in index["handshapes"]]
    # "apple" has ej in two languages but is one word.
    assert counts == [["ej", 3, 2, 2], ["fk", 2, 1, 1], ["na", 1, 1, 1]]


def test_words_and_languages_hold_the_same_numbers(source, tmp_path):
    out = tmp_path / "out"
    build_web_data(source, out, workers=1)
    # Handshape 0 is ej, 1 is fk, 2 is na. Equal counts are ordered by name.
    apple, null = [3, [[1, 2], [0, 1]]], [2, [[0, 1], [2, 1]]]
    assert load(out, "languages/turkish.json") == {
        "id": "turkish",
        "name": TURKISH,
        "words": [["apple", *apple], ["null", *null]],
    }
    assert load(out, "words/a.json") == {"apple": {"arabic-syria": [1, [[0, 1]]], "turkish": apple}}
    assert load(out, "words/n.json") == {"null": {"turkish": null}}


def test_skeleton_is_the_real_hand_closest_to_the_median(source, tmp_path):
    out = tmp_path / "out"
    build_web_data(source, out, workers=1)
    # ej has tip offsets 0.1 and 0.5 in one file and 0.2 in the other, so the median is 0.2.
    skeleton = load(out, "index.json")["handshapes"][0]["skeleton"]
    np.testing.assert_allclose(skeleton, make_hand(0.2), atol=0.001)


def test_aligning_undoes_turning_mirroring_and_scaling():
    hand = make_hand()
    mirrored = hand * [-1, 1]
    copies = [turn(hand, 0), turn(hand, 130) * 0.6, turn(mirrored, -75), turn(mirrored, 180) * 0.3]
    np.testing.assert_allclose(align_hands(np.stack(copies)), [hand] * 4, atol=1e-9)


def test_skeleton_of_turned_and_mirrored_copies_is_the_shape_itself(tmp_path):
    hand = make_hand()
    copies = [turn(hand, 90), turn(hand, 200), turn(hand * [-1, 1], 30), turn(hand * [-1, 1], -90)]
    write_labelled(tmp_path, "a", [("ej", "apple", TURKISH, copy) for copy in copies])
    out = tmp_path / "out"
    build_web_data(tmp_path, out, workers=1)
    skeleton = load(out, "index.json")["handshapes"][0]["skeleton"]
    np.testing.assert_allclose(skeleton, hand, atol=0.001)


def test_a_class_without_a_usable_hand_has_no_skeleton(tmp_path):
    foreshortened = make_hand()
    foreshortened[9] = [0.0, -0.04]
    write_labelled(tmp_path, "a", [("ej", "apple", TURKISH, foreshortened)])
    out = tmp_path / "out"
    build_web_data(tmp_path, out, workers=1)
    [handshape] = load(out, "index.json")["handshapes"]
    assert handshape["records"] == 1
    assert handshape["skeleton"] is None


def test_keeps_five_handshapes_but_counts_all_hands(tmp_path):
    names = ["c1", "c2", "c3", "c4", "c5", "c6"]
    write_labelled(tmp_path, "a", [(name, "apple", TURKISH, make_hand()) for name in names])
    out = tmp_path / "out"
    build_web_data(tmp_path, out, workers=1)
    [[_, frames, top]] = load(out, "languages/turkish.json")["words"]
    assert frames == 6
    assert top == [[i, 1] for i in range(5)]


def test_output_does_not_depend_on_workers(source, tmp_path):
    build_web_data(source, tmp_path / "one", workers=1)
    build_web_data(source, tmp_path / "two", workers=2)
    assert read_all(tmp_path / "one") == read_all(tmp_path / "two")


def test_a_second_run_removes_files_of_the_first(source, tmp_path):
    out = tmp_path / "out"
    build_web_data(source, out, workers=1)
    (source / "n_dataset_labeled.csv").unlink()
    build_web_data(source, out, workers=1)
    assert not (out / "words/n.json").exists()
    assert (out / "words/a.json").exists()


def test_rejects_words_that_cannot_be_a_file_name(tmp_path):
    write_labelled(tmp_path, "a", [("ej", "../apple", TURKISH, make_hand())])
    with pytest.raises(ValueError, match="letter"):
        build_web_data(tmp_path, tmp_path / "out", workers=1)


def test_slugify():
    assert slugify("English (United Kingdom)") == "english-united-kingdom"
