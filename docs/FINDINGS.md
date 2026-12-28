# Findings

The method behind the Findings page and the checks that each result had to pass.
All numbers come from `web/public/data/findings.json`, which was computed in December 2026 with:

```sh
cd pipeline
python -m qsl_lex.findings data/labelled ../web/public/data/findings.json
```

The random numbers have a fixed seed, so the same source files always give the same output.

## What is compared

- **Main handshape.** For each word of each set, the class with the most labelled hands. Ties go to the class whose name comes first.
- **Sets.** Comparisons of two sets use the 29 sets with at least 1,000 words, and only pairs that share at least 500 words. That gives 397 pairs. The limit of 1,000 words is explained in [DATA.md](DATA.md#small-sets-and-similarity).
- **Chance.** Some handshapes are common everywhere, so two sets agree on some words by luck. Chance is the agreement that is left when the words of a set are shuffled and its main handshapes stay the same. It is computed exactly, as the sum over handshapes of the product of their shares in the two sets.
- **Times chance.** Observed agreement divided by chance. 1 means no more than luck.

## Checks

Every result was computed again with fewer rows:

| Check | Rows that are kept |
|---|---|
| confident | Labels with a confidence of at least 0.9 |
| middle | The middle of each video, without the first and last fifth |
| strict | Both limits together |

Some results have more checks. They are named below.

## Results

### 1. Five handshapes make up 55% of all hands

`ej`, `ij`, `fk`, `mv` and `e` hold 55.2% of the labelled hands, and between 45.8% and 74.4% in single sets. A set needs 3 to 6 classes to reach one half.

| Check | Share of the five |
|---|---:|
| confident | 56.4% |
| middle | 55.0% |
| strict | 56.3% |
| 29 large sets only | 55.3% |
| one main handshape per word | 59.7% |

### 2. Two sets agree on a word more often than chance, but not often

The mean agreement of a pair is 12.2%, and chance is 8.9%. The mean of the ratios is 1.37. Agreement is above chance in 396 of 397 pairs, and in 376 pairs it beats at least 99% of 1,000 shuffles.

| Check | Observed | Chance | Mean ratio | Pairs above chance |
|---|---:|---:|---:|---:|
| confident | 12.6% | 8.8% | 1.44 | 397 |
| middle | 11.3% | 8.4% | 1.34 | 397 |
| strict | 12.0% | 8.5% | 1.41 | 397 |
| one word per video | 12.2% | 8.9% | 1.37 | 395 |
| `e`, `ej` and `ij` counted as one class | 22.1% | 18.3% | 1.21 | 397 |

"One word per video" leaves out words that show the same video as another word of the set. The last check is there because the samples of these three common classes all look like an open hand, so the classifier may mix them up.

### 3. A few words have the same handshape in most sets

2,826 words are in at least 20 sets. For each one, agreement is the share of pairs of sets with the same main handshape, minus what chance gives for these sets.
With thousands of words, some look special by luck. So the limit is the value that the best word of a shuffle passes in only 5% of 200 shuffles. 54 words are above it. 19 words are above it in every check, also in the large sets only, and keep the same main handshape. The page lists the first 12, without a second form of the same word.

For a typical word, the leading handshape is the main one in 26% of its sets.

### 4. Sets from neighbouring countries agree a little more

The 29 pairs whose countries have a common land border agree 1.52 times as often as chance. The other 340 pairs agree 1.36 times as often. 28 pairs are left out because the name Urdu does not point to one country.

Pairs that share a set are not independent. The test therefore shuffles whole countries between the sets, 5,000 times.

| Check | Neighbours | Others | p |
|---|---:|---:|---:|
| all rows | 1.522 | 1.362 | 0.0002 |
| confident | 1.625 | 1.431 | 0.0002 |
| middle | 1.474 | 1.333 | 0.0002 |
| strict | 1.606 | 1.404 | 0.0002 |
| usual level of each set removed | 0.135 | -0.012 | 0.0002 |
| without the closest pairs | 1.465 | 1.360 | 0.0016 |

0.0002 is the smallest value that 5,000 shuffles can give.
Copied videos are not the reason: a comparison of the keypoints found only four hands that occur in two sets, all four in Bulgarian and Ukrainian.
The data cannot say what the reason is. Common history, contact and a similar way of filming are all possible.

### 5. A common spoken language does not make the signs alike

| Pair | Times chance | Place of 397 | Place in the checks |
|---|---:|---:|---|
| German (Austria), German (Germany) | 1.99 | 1 | 2, 2, 2 |
| Russian (Belarus), Russian (Russia) | 1.73 | 8 | 10, 8, 8 |
| English (India), English (United States) | 1.61 | 27 | 45, 39, 170 |
| Spanish (Argentina), Spanish (Spain) | 1.49 | 76 | 94, 88, 63 |
| Portuguese (Brazil), Portuguese (Portugal) | 1.40 | 155 | 163, 17, 20 |
| English (India), English (United Kingdom) | 1.20 | 346 | 330, 240, 230 |
| English (United Kingdom), English (United States) | 1.14 | 380 | 375, 358, 355 |

The checks are confident, middle and strict, in this order. Only the first two pairs and the last one have a stable place. Seven pairs are too few for a general rule.
The United Kingdom set is low with every partner (see result 7), so its last place is partly a property of the set.

### 6. Similar handshape use does not mean similar words

The Similarity page compares how often two sets use each class. The rank correlation of that value with "times chance" is 0.37 (0.33, 0.30 and 0.28 in the checks).
Polish and Turkish are the example on the page: 5th by handshape use, 322nd by agreement on words. It was chosen because it is the most extreme of the ten pairs with the most similar use, so it is not typical.

### 7. English (United Kingdom) stands apart, perhaps because of its videos

This set has the lowest mean similarity to the other large sets, 0.68 against a typical 0.84. `ij` makes up 31.7% of its hands. The typical set has 12.0% and the next highest 17.4%.

The share changes along the video: 35% in the first tenth, 22% in the middle and 43% in the ninth. Hands that rest or move into place are likely there, so the way of filming may explain a part. In the middle of the videos alone the share is still 27.7%, against 15.8% in the next highest set.

## What these results do not show

- The labels come from a classifier. Mistakes that are the same in all sets can raise agreement, and random mistakes lower it.
- A word is matched by its English name. Two sets can use different signs for different meanings of one word.
- Only the handshape is compared. Movement, place and facial expression are not in the data.
- Nothing here says that two sign languages are related.

## Second computation

The main numbers were computed a second time with separate code, from the files in `web/public/data/languages/` instead of the source files. The ratios of all 397 pairs, the means of results 2 and 4, the counts of the 12 listed words, the correlation and the share of the five common classes were the same.
