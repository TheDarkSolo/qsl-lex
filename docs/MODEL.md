# Handshape classifier

The classifier in this repository takes the 21 keypoints of one hand and gives a handshape class and a confidence.
The code is in `pipeline/qsl_lex/classifier.py`, and all scores are in [model-metrics.json](model-metrics.json).

## What it is for

- It labels the hands of new videos, so that the pipeline can run from a video to the web application.
- It labelled the hands of the Kazakh page, and the 36 sets a second time for the comparison on that page. See [KAZAKH.md](KAZAKH.md).
- **It did not make the data of the other pages.** Those labels came with the source files.

## What the scores mean

The training labels were made by another classifier, not by people. The scores below say how often this model repeats those labels on words that it has not seen. They are **agreement, not accuracy**. Without hands labelled by people, nobody can say how often either model is right.

## Result

| Measure | Score | Meaning |
|---|---:|---|
| Top 1 | 61.2% | The first choice of the model is the source label |
| Top 3 | 87.4% | The source label is among the first three choices |
| Mean recall | 57.2% | The same as top 1, but every class counts equally |
| Macro F1 | 0.47 | Mean F1 over the classes |
| Always answer `ej` | 14.9% | Top 1 of the simplest possible rule |

Tested on 92,350 hands of 2,042 words. The scores are weighted, so that they estimate the result for all 4,250,305 records and not for the balanced sample.

### Where the model and the labels disagree

| Source label | Model says | Share of the source class |
|---|---|---:|
| `e` | `ej` | 19.1% |
| `e` | `ij` | 11.5% |
| `d` | `dk` | 10.4% |
| `ej` | `ij` | 10.3% |
| `dk` | `d` | 8.7% |
| `ij` | `ej` | 8.1% |
| `ej` | `e` | 6.3% |

`e`, `ej` and `ij` are three of the five most common classes, and the samples of all three look like an open hand. The [findings report](FINDINGS.md) therefore repeats one check with the three counted as one class.

### Rare classes

Twelve classes have fewer than 200 hands in the source data: `r`, `dl`, `eka`, `gj`, `rk`, `oa`, `pk`, `fk3`, `oa3`, `m`, `fa` and `el`. The model finds few of them. The test words have no hand of `el` at all, so the test covers 82 of the 83 classes. The scores for each class are in the JSON file; those with a handful of test hands say little.

## Data

- **Source:** the labelled files without the X file and without exact duplicates (see [DATA.md](DATA.md)).
- **Sample:** at most 10,000 random hands of each class, 461,765 in total. 34 classes reach the limit.
- **Test:** about 20% of the hands. No word is in both parts. Words that share a video are kept on the same side too, because frames of one video are almost the same picture.

The way of splitting changes the score. The same smaller model was tested with three splits of the same 173,521 hands:

| Split | Top 1 | Macro F1 |
|---|---:|---:|
| Random hands | 58.6% | 0.460 |
| Whole words | 55.9% | 0.436 |
| Whole words and shared videos (used here) | 57.1% | 0.426 |

Random hands give the highest score, because the test then has pictures that are close to the training pictures. The two other splits are about equal.

## Model

A neural network with two hidden layers of 512 units, trained for 12 epochs. Its input is the 42 coordinates and values computed from them: the direction and length of each bone and the distances between the fingertips. In training a class is weighted by the square root of its real frequency. That is between treating all classes as equal and letting the common ones win.

It was compared with simpler models. They were trained and tested on the training words only, 173,521 hands with at most 3,000 of each class, so the test words played no part in the choice:

| Model | Top 1 | Top 3 | Macro F1 | Mean recall |
|---|---:|---:|---:|---:|
| 5 nearest neighbours | 42.7% | 68.0% | 0.317 | 65.6% |
| Gradient boosting, 60 rounds | 55.1% | 82.2% | 0.435 | 58.7% |
| Network, one layer of 128 | 49.1% | 76.2% | 0.316 | 43.1% |
| Network, two layers of 512 | 56.3% | 82.4% | 0.401 | 54.1% |
| **Network, two layers of 512, with hand geometry** | **57.1%** | **82.4%** | 0.426 | 56.7% |

The chosen network agrees with the labels most often. Gradient boosting is close and has a slightly better macro F1. Each model was trained once, so differences of about one point can be chance.

## Limits

- The model copies the labels, with their mistakes.
- It sees one frame at a time. It does not know the movement, the face or the other hand.
- The points are flat. A finger that points at the camera looks short, whatever its real form is.
- `conf` is the score that the model gives to its own choice. It was not checked as a probability, and it is not comparable with `conf` in the source files.
- **Words that start with X stay out of the web application.** Their source labels are missing, and this model could label them. But it differs from the source labels in about four of ten hands, so these words would not be comparable with the others.

## Train it again

The source files are not public. With labelled files of your own:

```sh
cd pipeline
python -m qsl_lex.classifier data/labelled ../docs/model-metrics.json data/model.joblib
```

This writes all scores of this page and then trains the final model on all words. It takes about 20 minutes on a laptop with 8 cores. The trained model is not in the repository. Only load model files that you trust: a joblib file can run code.
