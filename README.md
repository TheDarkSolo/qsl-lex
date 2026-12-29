# QSL-LEX

QSL-LEX is a web application and a Python pipeline for comparing the handshapes used in 36 sign language sets.

**Open the site: [thedarksolo.github.io/qsl-lex](https://thedarksolo.github.io/qsl-lex/)**

A handshape is the form of the hand in a sign: which fingers are open, bent or touching. A computer model sorted the hands into 83 groups, called classes. Short codes such as `ej` are the names of these classes. A set holds the signs that the source data keeps under one name, for example Turkish. It is not always a separate language: there are five Spanish sets from different countries and one set called International Signs.

![Home page](docs/screenshots/home.png)

| Network | Handshapes | Similarity |
|---|---|---|
| ![Words grouped around the handshapes they use](docs/screenshots/network.png) | ![Handshape classes drawn as hand skeletons](docs/screenshots/handshapes.png) | ![Similarity matrix of the sets](docs/screenshots/similarity.png) |

## What you can do with it

- **Bubbles** and **Bars**: see which handshapes a set uses most and least, and compare up to three sets.
- **Network**: see words grouped around the handshape they use most.
- **Similarity**: see which sets use handshapes with similar frequency.
- **Handshapes**: look at a hand skeleton for a class and see where the class is used.
- **Words**: look up a word and see its handshapes in each set that has it.
- **Kazakh**: look up words of Kazakh Sign Language, see their handshapes, and see which of the 36 sets use handshapes in a similar way.
- **Alphabet**: see the outlines of 41 letters of the Kazakh manual alphabet. They come from another source and are not part of the comparison.
- **Findings**: read what the data shows, with the checks behind each result.

The address of a page keeps the selected sets and filters, so you can share a view as a link.

## What the data shows

- The five most common of the 83 classes make up 55% of all labelled hands.
- Two sets give the same word the same main handshape in 12.2% of cases. By chance it would be 8.9%.
- Sets from neighbouring countries agree a little more: 1.52 times as often as chance, against 1.36 for other pairs.
- A common spoken language does not make the signs alike. The two German sets are the closest pair of all, but English (United Kingdom) and English (United States) are number 380 of 397.
- 54 of 2,826 widespread words agree across sets more than chance can explain. The strongest is `laptop`.

The [findings report](docs/FINDINGS.md) has the method and the checks, and the [data report](docs/DATA.md) describes the data.

## How it works

```mermaid
flowchart LR
  A[Sign videos] --> B[Frames]
  B --> C[Hand keypoints<br/>MediaPipe]
  C --> D[Handshape labels<br/>classifier]
  D --> E[Counts and similarity]
  E --> F[JSON files]
  F --> G[Web app<br/>React and D3]
```

1. The pipeline reads a video frame by frame and finds 21 points on each hand.
2. It moves the wrist to zero and scales the points, so the position and size of the hand do not matter.
3. A classifier gives each hand a handshape class and a confidence.
4. The labelled hands are counted by set and word and written as small JSON files.
5. The web app reads those files. It needs no server of its own.

The data in this repository was made from step 4 on: the source files already had keypoints and labels. File formats are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). The classifier in this repository is described in [docs/MODEL.md](docs/MODEL.md).

## Quick start

### Web app

You need Node 22.18 or newer. The data is already in the repository.

```sh
cd web
npm ci
npm run dev
```

Open the address that Vite prints. More commands are in [web/README.md](web/README.md).

### Pipeline

You need Python 3.11 or 3.12.

```sh
cd pipeline
python3.11 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
python -m pytest
```

The videos, keypoint files and trained models are not in this repository, so the next commands need your own data. Put each video in `data/videos/<language>/<word>.mp4`, and labelled keypoint files named `*_dataset_labeled.csv` in `data/labelled/`. Git ignores `pipeline/data/`.

```sh
# keypoints from videos
qsl-lex extract data/videos data/keypoints.csv

# train a classifier on the labelled files, then label the new keypoints
qsl-lex train data/labelled data/model.joblib
qsl-lex classify data/keypoints.csv data/model.joblib data/labelled/new_dataset_labeled.csv

# JSON files for the web app
qsl-lex export data/labelled ../web/public/data
```

`export` replaces the data files that the web app uses. The options are described in [pipeline/README.md](pipeline/README.md).

## Repository layout

| Path | What it holds |
|---|---|
| `web/` | the React application |
| `web/public/data/` | the JSON files that the application reads |
| `pipeline/` | the `qsl_lex` Python package and its tests |
| `docs/` | architecture, data, findings, model, Kazakh and alphabet reports, and screenshots |
| `.github/workflows/` | checks for every push, then the deploy of the site |

## Data

| | |
|---|---|
| Labelled hands in the source files | 4,678,862 |
| Labelled hands after exact duplicates are removed | 4,250,305 |
| Sign language sets | 36 |
| Handshape classes | 83 |
| Distinct words | 10,203 |
| Pairs of set and word | 161,396 |

A labelled hand is one hand found in one video frame, not one sign. The numbers are the totals in `web/public/data/index.json`. The source is keypoints of [Spread the Sign](https://www.spreadthesign.com) videos.

The repository holds only counts and one sample hand skeleton for each class and each Kazakh word. It has no videos and no raw keypoint files. The Kazakh words come from [surdo.kz](http://www.surdo.kz), used with permission of its authors, and are described in the [Kazakh report](docs/KAZAKH.md). The outlines of the Kazakh letters are made from [QazSL](https://doi.org/10.5281/zenodo.22830162), licence CC BY 4.0, and are described in the [alphabet report](docs/ALPHABET.md). The names of sets and classes are those of the source data. The [data report](docs/DATA.md) covers duplicates, set sizes and other checks.

## Limits

- **Kazakh is not one of the 36 sets.** The source data has no Kazakh set. The Kazakh words come from another source, with one signer and labels from another classifier, so they have a page of their own and are not in the other charts.
- **Labels made by a model.** The labels were not made by human annotators. Some can be wrong, and agreement with them does not measure accuracy.
- **Class names.** A class is a hand position. The project's 2024 presentation illustrated four of them (EK, EKA, GK and HK). The naming scheme of the other 79 is not documented. The app shows one sample skeleton for each class. A sample is one real hand, not a definition.
- **Sets of very different size.** Seven sets have fewer than 1,000 words, and the smallest, Spanish (Chile), has 43. Results for small sets are less certain.
- **Words starting with X are missing.** The labelled file for X was a copy of the file for Z, so it is left out.
- **Hand form only.** The data does not describe movement, place on the body or facial expression, so similar handshape use does not mean that two languages are related.

## Deploying to GitHub Pages

The site is published again after every push to `main`, as soon as the checks pass. To publish it by hand, open **Actions > Deploy to GitHub Pages** and choose **Run workflow** on the `main` branch.

In a copy of this repository, first open **Settings > Pages** and set **Source** to **GitHub Actions**.

## History

QSL-LEX began as a senior project (CSCI 408) at Nazarbayev University. The source data was supplied to the project in 2023. The first version, a landing page and D3 charts, was built in 2023-24. The home page follows that landing page, with new code. A React prototype and later D3 charts were made in separate repositories.

The web application and the pipeline in this repository were written by Nurtore Amangeldi in December 2026.

## Licence

No licence has been chosen for this repository yet, and the data belongs to its owners. The Kazakh letters are adapted from QazSL by Nurbol Beisov, Vladimir Jotsov and Nurassyl Kerimbayev, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
