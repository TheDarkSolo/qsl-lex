import subprocess
import sys

import cv2
import numpy as np
import pytest

from qsl_lex.cli import main
from qsl_lex.keypoints import KEYPOINT_COLUMNS


def test_help_does_not_load_heavy_modules():
    code = (
        "import sys\n"
        "from qsl_lex.cli import main\n"
        "try:\n"
        "    main(['--help'])\n"
        "except SystemExit as stop:\n"
        "    assert stop.code == 0\n"
        "assert not {'cv2', 'mediapipe', 'numpy', 'pandas', 'sklearn'} & set(sys.modules)\n"
    )
    result = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True)
    assert result.returncode == 0, result.stderr
    for command in ("frames", "extract", "train", "classify", "export"):
        assert command in result.stdout


@pytest.mark.parametrize(
    "argv",
    [
        ["frames", "missing.mp4", "out"],
        ["extract", "missing", "out.csv"],
        ["train", "missing", "model.joblib"],
        ["classify", "missing.csv", "missing.joblib", "out.csv"],
        ["export", "missing", "out"],
    ],
)
def test_missing_input_is_a_one_line_error(argv, tmp_path, monkeypatch, capsys):
    monkeypatch.chdir(tmp_path)
    assert main(argv) == 1
    error = capsys.readouterr().err
    assert error.startswith("qsl-lex: error: ")
    assert "missing" in error
    assert error.count("\n") == 1
    assert not list(tmp_path.iterdir())


@pytest.mark.parametrize("command", ["train", "export"])
def test_folder_without_labelled_files_is_an_error(command, tmp_path, capsys):
    assert main([command, str(tmp_path), str(tmp_path / "out")]) == 1
    assert "_dataset_labeled.csv" in capsys.readouterr().err


def test_wrong_columns_are_reported_with_the_file_name(tmp_path, capsys):
    (tmp_path / "a_dataset_labeled.csv").write_text("class,word\n")
    assert main(["export", str(tmp_path), str(tmp_path / "out")]) == 1
    error = capsys.readouterr().err
    assert "a_dataset_labeled.csv has no column 'conf'" in error


@pytest.mark.parametrize("step", ["0", "-1", "two"])
def test_step_must_be_a_positive_whole_number(step, capsys):
    with pytest.raises(SystemExit) as stop:
        main(["frames", "video.mp4", "out", f"--step={step}"])
    assert stop.value.code == 2
    assert "whole number" in capsys.readouterr().err


def test_classify_does_not_overwrite_its_input(tmp_path, capsys):
    keypoints = tmp_path / "keypoints.csv"
    keypoints.write_text("word\n")
    model = tmp_path / "model.joblib"
    model.touch()
    assert main(["classify", str(keypoints), str(model), str(keypoints)]) == 1
    assert "same file" in capsys.readouterr().err
    assert keypoints.read_text() == "word\n"


def test_classify_reports_a_file_that_is_not_a_model(tmp_path, capsys):
    keypoints = tmp_path / "keypoints.csv"
    keypoints.write_text(",".join(KEYPOINT_COLUMNS) + "\n")
    model = tmp_path / "model.joblib"
    model.write_text("not a model")
    assert main(["classify", str(keypoints), str(model), str(tmp_path / "out.csv")]) == 1
    assert "cannot read a model" in capsys.readouterr().err
    assert not (tmp_path / "out.csv").exists()


def test_frames_saves_every_nth_frame(tmp_path, capsys):
    video = tmp_path / "video.avi"
    writer = cv2.VideoWriter(str(video), cv2.VideoWriter_fourcc(*"MJPG"), 10, (32, 32))
    for _ in range(5):
        writer.write(np.zeros((32, 32, 3), np.uint8))
    writer.release()

    assert main(["frames", str(video), str(tmp_path / "frames"), "--step", "2"]) == 0
    assert len(list((tmp_path / "frames").iterdir())) == 3
    assert capsys.readouterr().out.startswith("3 frames")
