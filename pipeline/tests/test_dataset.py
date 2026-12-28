import warnings

import pandas as pd
import pytest

from qsl_lex.dataset import find_labelled_files, find_mislabelled_copies, read_labelled
from qsl_lex.keypoints import FEATURES, LABELLED_COLUMNS


def write_csv(path, rows):
    """rows: (class, word, language, frame) tuples; the keypoints depend on the frame."""
    records = [
        [name, 0.9, word, language, frame, 0, *([frame / 10] * len(FEATURES))]
        for name, word, language, frame in rows
    ]
    pd.DataFrame(records, columns=LABELLED_COLUMNS).to_csv(path, index=False)
    return path


def test_skips_the_copy_whose_words_do_not_match_its_name(tmp_path):
    rows = [("ej", "zebra", "Turkish", 1)]
    copy = write_csv(tmp_path / "x_dataset_labeled.csv", rows)
    original = write_csv(tmp_path / "z_dataset_labeled.csv", rows)
    other = write_csv(tmp_path / "a_dataset_labeled.csv", [("ej", "apple", "Turkish", 1)])

    with pytest.warns(UserWarning, match="x_dataset_labeled.csv.*z_dataset_labeled.csv"):
        assert find_labelled_files(tmp_path) == [other, original]
    assert find_mislabelled_copies([copy, original]) == {copy: original}


def test_keeps_the_file_that_matches_even_if_it_comes_first(tmp_path):
    rows = [("ej", "apple", "Turkish", 1)]
    original = write_csv(tmp_path / "a_dataset_labeled.csv", rows)
    copy = write_csv(tmp_path / "b_dataset_labeled.csv", rows)
    assert find_mislabelled_copies([original, copy]) == {copy: original}


def test_a_file_with_foreign_words_is_kept_when_it_is_not_a_copy(tmp_path):
    path = write_csv(tmp_path / "x_dataset_labeled.csv", [("ej", "zebra", "Turkish", 1)])
    with warnings.catch_warnings():
        warnings.simplefilter("error")
        assert find_labelled_files(tmp_path) == [path]


def test_ignores_other_csv_files_and_reports_an_empty_folder(tmp_path):
    (tmp_path / "result.csv").write_text("word\n")
    with pytest.raises(FileNotFoundError):
        find_labelled_files(tmp_path)


def test_drops_only_exact_duplicates_and_counts_both(tmp_path):
    rows = [
        ("ej", "apple", "Turkish", 1),
        ("ej", "apple", "Turkish", 1),
        ("ej", "apple", "Turkish", 2),
        ("fk", "apple", "Turkish", 1),
    ]
    data = read_labelled(write_csv(tmp_path / "a_dataset_labeled.csv", rows))
    assert (data.raw_rows, data.unique_rows) == (4, 3)
    assert list(data.frame.columns) == LABELLED_COLUMNS
    assert data.frame["x1"].dtype == "float32"


def test_words_that_look_like_missing_values_survive(tmp_path):
    words = ["nan", "null", "None", "NA", "true", "infinity", "1"]
    rows = [("na", word, "Turkish", 1) for word in words]
    frame = read_labelled(write_csv(tmp_path / "n_dataset_labeled.csv", rows)).frame
    assert frame["word"].tolist() == words
    assert set(frame["class"]) == {"na"}


def test_an_empty_word_is_an_error(tmp_path):
    path = write_csv(tmp_path / "a_dataset_labeled.csv", [("ej", "", "Turkish", 1)])
    with pytest.raises(ValueError, match="word"):
        read_labelled(path)
