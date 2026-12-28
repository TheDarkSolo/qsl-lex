"""The ``qsl-lex`` command line."""

import argparse
import csv
import json
import logging
import sys
import warnings
from collections.abc import Sequence
from pathlib import Path
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    import pandas as pd

# The other modules load OpenCV, pandas or scikit-learn. Each command imports what it needs, so
# that --help and argument errors answer at once.


def main(argv: Sequence[str] | None = None) -> int:
    """Run one command and return the exit code."""
    args = _parser().parse_args(argv)
    # Progress and warnings go to stderr, results to stdout.
    logging.basicConfig(level=logging.INFO, format="%(message)s", stream=sys.stderr)
    with warnings.catch_warnings():
        warnings.showwarning = _print_warning
        try:
            args.run(args)
        except (OSError, ValueError) as error:
            # Some libraries raise messages of several lines.
            print("qsl-lex: error:", " ".join(str(error).splitlines()), file=sys.stderr)
            return 1
        except KeyboardInterrupt:
            print("qsl-lex: stopped", file=sys.stderr)
            return 130
    return 0


def _print_warning(message, category, filename, lineno, file=None, line=None) -> None:
    print(f"qsl-lex: warning: {message}", file=sys.stderr)


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="qsl-lex",
        description="Hand keypoints, handshape labels and web data from sign language videos.",
    )
    commands = parser.add_subparsers(required=True, metavar="COMMAND")

    command = commands.add_parser("frames", help="save the frames of one video as PNG files")
    command.add_argument("video", type=Path, metavar="VIDEO")
    command.add_argument("out_dir", type=Path, metavar="OUT_DIR")
    _add_step(command)
    command.set_defaults(run=_frames)

    command = commands.add_parser("extract", help="write the hand keypoints of videos to a CSV")
    command.add_argument(
        "videos_dir", type=Path, metavar="VIDEOS_DIR", help="holds <language>/<word>.mp4"
    )
    command.add_argument("output_csv", type=Path, metavar="OUTPUT_CSV")
    _add_step(command)
    command.set_defaults(run=_extract)

    command = commands.add_parser("train", help="train the handshape classifier")
    command.add_argument(
        "labelled_dir", type=Path, metavar="LABELLED_DIR", help="holds *_dataset_labeled.csv"
    )
    command.add_argument("model", type=Path, metavar="MODEL", help="file to write")
    command.add_argument(
        "--per-class",
        type=_positive_int,
        default=20_000,
        metavar="N",
        help="use at most N rows of each handshape (default: %(default)s)",
    )
    command.add_argument("--seed", type=int, default=2026, metavar="N", help="default: %(default)s")
    command.add_argument(
        "--metrics", type=Path, metavar="FILE", help="also test on words kept out of training"
    )
    command.set_defaults(run=_train)

    command = commands.add_parser("classify", help="add handshape labels to a keypoint CSV")
    command.add_argument("keypoints_csv", type=Path, metavar="KEYPOINTS_CSV")
    command.add_argument("model", type=Path, metavar="MODEL", help="file written by train")
    command.add_argument("output_csv", type=Path, metavar="OUTPUT_CSV")
    command.set_defaults(run=_classify)

    command = commands.add_parser("export", help="write the JSON files of the web application")
    command.add_argument(
        "labelled_dir", type=Path, metavar="LABELLED_DIR", help="holds *_dataset_labeled.csv"
    )
    command.add_argument("out_dir", type=Path, metavar="OUT_DIR")
    command.add_argument(
        "--workers",
        type=_positive_int,
        default=2,
        metavar="N",
        help="files to read at the same time (default: %(default)s)",
    )
    command.set_defaults(run=_export)
    return parser


def _add_step(command: argparse.ArgumentParser) -> None:
    command.add_argument(
        "--step",
        type=_positive_int,
        default=1,
        metavar="N",
        help="use every N-th frame (default: %(default)s)",
    )


def _positive_int(text: str) -> int:
    if not text.isdecimal() or int(text) < 1:
        raise argparse.ArgumentTypeError(f"must be a whole number of at least 1, got {text!r}")
    return int(text)


def _need_file(path: Path) -> None:
    if not path.is_file():
        raise FileNotFoundError(f"no such file: {path}")


def _need_folder(path: Path) -> None:
    if not path.is_dir():
        raise NotADirectoryError(f"no such folder: {path}")


def _need_columns(path: Path, columns: Sequence[str]) -> None:
    """Name the file and a missing column. The error from pandas lists columns but no file."""
    with path.open(newline="", encoding="utf-8") as file:
        header = next(csv.reader(file), [])
    missing = [name for name in columns if name not in header]
    if missing:
        raise ValueError(f"{path} has no column {missing[0]!r}")


def _need_labelled_files(directory: Path) -> None:
    _need_folder(directory)
    from .dataset import list_labelled_files
    from .keypoints import LABELLED_COLUMNS

    for path in list_labelled_files(directory):
        _need_columns(path, LABELLED_COLUMNS)


def _frames(args: argparse.Namespace) -> None:
    _need_file(args.video)
    from .frames import save_frames

    paths = save_frames(args.video, args.out_dir, args.step)
    print(f"{len(paths)} frames written to {args.out_dir}")


def _extract(args: argparse.Namespace) -> None:
    _need_folder(args.videos_dir)
    from .extract import extract_dataset

    rows = extract_dataset(args.videos_dir, args.output_csv, args.step)
    if rows == 0:
        raise ValueError(f"no hands found in <language>/<word> videos under {args.videos_dir}")
    print(f"{rows} rows written to {args.output_csv}")


def _train(args: argparse.Namespace) -> None:
    _need_labelled_files(args.labelled_dir)
    from . import classifier

    sample = classifier.load_training_sample(args.labelled_dir, args.per_class, args.seed)
    if args.metrics:
        _measure(sample, args.seed, args.metrics)
    # The scores come from a model that did not see the test words. The saved model uses all words.
    model = classifier.train(sample, args.seed)
    args.model.parent.mkdir(parents=True, exist_ok=True)
    classifier.save_model(model, args.model)
    print(f"model trained on {len(sample)} rows written to {args.model}")


def _measure(sample: "pd.DataFrame", seed: int, output: Path) -> None:
    from . import classifier

    if sample[classifier.WORD_GROUP].nunique() < classifier.TEST_FOLDS:
        raise ValueError(
            f"--metrics needs at least {classifier.TEST_FOLDS} words that share no hands, "
            "to keep some of them for the test"
        )
    train_rows, test_rows = classifier.split_by_word(sample, seed)
    scores = classifier.evaluate(classifier.train(train_rows, seed), test_rows)
    output.parent.mkdir(parents=True, exist_ok=True)
    classifier.write_metrics(scores, output)
    print(
        f"agreement with the source labels on {scores['words']} words kept out of training: "
        f"{scores['top1']:.1%}, details in {output}"
    )


def _classify(args: argparse.Namespace) -> None:
    _need_file(args.keypoints_csv)
    _need_file(args.model)
    if args.output_csv.exists() and args.output_csv.samefile(args.keypoints_csv):
        raise ValueError("OUTPUT_CSV must not be the same file as KEYPOINTS_CSV")
    from . import classifier
    from .keypoints import KEYPOINT_COLUMNS

    _need_columns(args.keypoints_csv, KEYPOINT_COLUMNS)
    try:
        model = classifier.load_model(args.model)
    except Exception as error:
        # A file that is not a model can fail in many ways, depending on its first bytes.
        raise ValueError(f"cannot read a model from {args.model}") from error
    args.output_csv.parent.mkdir(parents=True, exist_ok=True)
    rows = classifier.classify_csv(args.keypoints_csv, model, args.output_csv)
    print(
        f"{rows} rows written to {args.output_csv} "
        f"(rows with a confidence below {classifier.MIN_CONFIDENCE} are left out)"
    )


def _export(args: argparse.Namespace) -> None:
    _need_labelled_files(args.labelled_dir)
    from .aggregate import build_web_data

    totals = build_web_data(args.labelled_dir, args.out_dir, args.workers)
    print(json.dumps(totals, indent=2))
