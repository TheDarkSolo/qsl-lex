# qsl-lex pipeline

A Python package that turns sign language videos into the data files of the web application.

```
videos --extract--> keypoint CSV --classify--> labelled CSV --export--> JSON for web/
                                    ^
              labelled CSVs --train--> model
```

## Install

Python 3.11 or 3.12. Run everything below from the `pipeline/` folder.

```sh
python3.11 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
```

This adds the `qsl-lex` command. `python -m qsl_lex` does the same.

`mediapipe` is pinned to 0.10.21 because newer releases may drop the hand tracking API used here.

## What is not included

The videos, the keypoint CSVs, the labelled CSVs and trained models are not public and are not in
this repository. The application does not need them: its data files are in `web/public/data/`. To
run the pipeline you need your own videos, and labelled CSVs to train on.

## Folder layout

The names under `data/` are only examples. Git ignores the whole folder.

```
pipeline/data/
  videos/
    Turkish/              folder name = language
      hello.mp4           file name = word
  labelled/
    a_dataset_labeled.csv read by train and export; the name must end in _dataset_labeled.csv
    b_dataset_labeled.csv
```

[docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) describes the columns of both kinds of CSV and the
JSON files.

## Commands

### frames

Saves every 10th frame of one video as a PNG, to look at what the detector sees. `extract` reads
videos directly and does not need this step.

```sh
qsl-lex frames data/videos/Turkish/hello.mp4 data/frames/hello --step 10
```

### extract

Finds hands with MediaPipe and writes one row per hand per frame. `--step 2` uses every second
frame. A video that cannot be read is reported and left out. MediaPipe also prints its own log
lines; they are not errors.

```sh
qsl-lex extract data/videos data/hello_dataset.csv --step 2
```

### train

Trains the handshape classifier on a random sample of the labelled rows.

```sh
qsl-lex train data/labelled data/model.joblib --per-class 2000 --seed 1 --metrics data/metrics.json
```

- `--per-class` limits the rows of each handshape, 20,000 by default. Fewer rows train faster.
- `--metrics` first trains on about 80% of the words, tests on the others and writes the scores.
  The saved model is then trained on all words, so this option takes about twice as long.

The labels in the project's data were made by another classifier, not by people. The scores say how
often the model repeats those labels, not how often it is right.

For the full report, with scores for each handshape, run the module itself. The results are described
in [docs/MODEL.md](../docs/MODEL.md).

```sh
python -m qsl_lex.classifier data/labelled data/metrics.json data/model.joblib
```

### classify

Puts a handshape and a confidence in front of every row of a keypoint CSV. Rows with a confidence
below 0.5 are left out. Give the output a name that ends in `_dataset_labeled.csv` if you want to
export it.

```sh
qsl-lex classify data/hello_dataset.csv data/model.joblib data/labelled/hello_dataset_labeled.csv
```

Only use model files that you trust: loading one can run code stored in it.

### export

Counts the labelled rows and writes the JSON files that the application reads.

```sh
qsl-lex export data/labelled ../web/public/data --workers 2
```

This replaces the data in the output folder, and removes files in its `languages/` and `words/`
folders that belong to an earlier export. Use another folder to try it out. Exact duplicate rows are
counted once. If two files are identical, only one is used and a warning is printed.

### Findings

The numbers of the Findings page come from a module of their own, which reads the same labelled
files. Run it after an export. The method is described in [docs/FINDINGS.md](../docs/FINDINGS.md).

```sh
python -m qsl_lex.findings data/labelled ../web/public/data/findings.json
```

### Kazakh words

The Kazakh page is made from videos of [surdo.kz](http://www.surdo.kz), a separate source. The videos are not
in this repository. `kazakh-words.tsv` lists the words with their meanings and video ids. Save each
video as `<video id>.mp4` in a folder named `Kazakh`, then extract, classify and compare:

```sh
qsl-lex extract data/surdo data/kazakh_dataset.csv
qsl-lex classify data/kazakh_dataset.csv data/model.joblib data/kazakh/kazakh_dataset_labeled.csv
python -m qsl_lex.kazakh data/kazakh/kazakh_dataset_labeled.csv kazakh-words.tsv data/labelled \
  data/model.joblib ../web/public/data/kazakh.json --workers 4
```

Keep the Kazakh file out of `data/labelled`, because its labels come from another classifier than
the others. The method is described in [docs/KAZAKH.md](../docs/KAZAKH.md).

### Alphabet

The drawings of the Alphabet page are made from the QazSL images, a separate public dataset. The method
is described in [docs/ALPHABET.md](../docs/ALPHABET.md).

```sh
python -m qsl_lex.alphabet path/to/ksl_dataset_png ../web/public/data/alphabet.json
```

Every command exits with code 0 on success. If an input is missing or unusable, it prints one line
that starts with `qsl-lex: error:` and exits with code 1. Wrong arguments give code 2.

## Tests

The tests use small made-up data.

```sh
python -m pytest
ruff check .
```
