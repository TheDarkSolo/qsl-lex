# Architecture

QSL-LEX has two halves joined by a folder of static JSON files.

```
sign videos ──> pipeline/ (Python) ──> web/public/data/*.json ──> web/ (React + D3)
```

| Folder | What it holds |
|---|---|
| `pipeline/` | `qsl_lex` Python package: frames, MediaPipe keypoints, handshape classifier, aggregation, language similarity, CLI |
| `web/` | React + Vite + D3 application |
| `web/public/data/` | Aggregated data the application reads. Contains no video and no per-frame keypoints |

## Keypoint record (pipeline CSV)

`word,language,frame,hand,x1,y1,...,x21,y21`, one row per detected hand per frame.

- 21 MediaPipe hand landmarks, x then y, in MediaPipe order (1 = wrist).
- Normalised per hand: pixel coordinates relative to the wrist, divided by the largest absolute value, so the wrist is `0,0` and every value is in `[-1, 1]`. The y axis points down.
- `hand` is the index of the detected hand in the frame (0, 1, ...), not left or right.

Labelled CSVs put `class,conf` in front of the same columns.

## Web data contract

`index.json`
```json
{
  "totals": {"rawRecords": 0, "records": 0, "languages": 0, "handshapes": 0, "words": 0, "entries": 0},
  "languages": [{"id": "arabic-syria", "name": "Arabic (Syria)", "records": 0, "words": 0}],
  "handshapes": [{"id": "ej", "records": 0, "words": 0, "languages": 0, "skeleton": [[0, 0], "... 21 points"]}]
}
```
- `rawRecords` counts source rows, `records` counts rows left after exact duplicates are removed.
- `entries` counts (language, word) pairs.
- `handshapes` is sorted by `records`, descending. Its array position is the **handshape index** used in every other file.
- A handshape's `words` counts distinct words, whatever the language; a language's `words` counts the words of that language.
- `skeleton` is a real hand from the data, 21 points in MediaPipe order. The hands of a class are first aligned: turned so that the line from the wrist to the middle knuckle points up (negative y), mirrored so that the index knuckle is left of the little-finger knuckle, and scaled so that the largest absolute coordinate is 1. The skeleton is the aligned hand closest to the coordinate-wise median of the class. It shows the shape only, not the direction of the hand or which hand was used. Hands whose wrist-to-middle-knuckle distance is under 0.05 are ignored; if a class has no other hands, `skeleton` is `null`.

`languages/<id>.json`
```json
{"id": "turkish", "name": "Turkish", "words": [["abandon", 41, [[0, 20], [3, 12]]]]}
```
Each word is `[word, frames, [[handshapeIndex, frames], ...]]`: up to five handshapes, most frequent first. `frames` counts every labelled hand of the word.

`words/<letter>.json`: `{"abandon": {"turkish": [41, [[0, 20], [3, 12]]]}}`, the same numbers keyed by word, then language.

`findings.json` holds the numbers of the Findings page: one object per result (`common`, `agreement`, `words`, `neighbours`, `spoken`, `frequency`, `unusual`), each with its `checks`, plus `settings` and the list of compared `pairs`. It comes from `python -m qsl_lex.findings`, not from the export. [FINDINGS.md](FINDINGS.md) explains the numbers.

`kazakh.json` holds the Kazakh page, and comes from `python -m qsl_lex.kazakh`. Its classes were set by the classifier of this repository, so its numbers must not be mixed with those of the other files. [KAZAKH.md](KAZAKH.md) explains it.

| Key | Content |
|---|---|
| `videos`, `hands` | number of videos in the word list and of labelled hands |
| `handshapes` | for each class: its `share` of the Kazakh hands and the average share in the 36 sets (`others`) |
| `similar` | `sets`: similarity to each set with 1,000 words or more, with its `margin`. `typical`: the median between two of these sets |
| `agreement` | how often a word has the same main handshape in Kazakh and in another set (`observed`), and by `chance` |
| `words` | for each word: English meaning, YouTube id, number of hands, up to three handshapes with counts, one sample hand |

`alphabet.json` holds the Alphabet page: `letters` in the order of the Kazakh alphabet, each with an SVG `outline`, the average overlap of its `own` images and its three `nearest` letters. It comes from `python -m qsl_lex.alphabet` and has nothing to do with the sets in the other files. [ALPHABET.md](ALPHABET.md) explains it.

`similarity.json`: `{"metric": "...", "languages": ["arabic-syria"], "matrix": [[1.0]]}`, a symmetric matrix in the order of `languages`. 1 means identical handshape frequencies.
