# Data

What the source data contains, what this repository keeps, and how good the data is.
All figures were computed in December 2026 from the source files. Each section says how.

## Source

Keypoints of sign videos from [Spread the Sign](https://www.spreadthesign.com), supplied to the project in 2023.

| Folder | Files | Content |
|---|---|---|
| Keypoint files | `a_dataset.csv` to `z_dataset.csv` | One row per detected hand per frame, no label |
| Labelled files | `a_dataset_labeled.csv` to `z_dataset_labeled.csv` | The same rows with `class` and `conf` in front |

A file holds the words that start with its letter. The labels were made by a classifier, not by human annotators.

### Rights

The videos, keypoints and labels belong to their owners. They are not in this repository, and the repository gives no right to use them.
It holds only aggregated counts and one sample skeleton per handshape class (`web/public/data/`).

## Data dictionary

### Labelled CSV, 48 columns

The keypoint CSV has the same columns without `class` and `conf`.

| Column | Type | Meaning |
|---|---|---|
| `class` | text | Handshape class, 83 values |
| `conf` | number | Confidence of the classifier, above 0.5 and up to 1 |
| `word` | text | English word in lower case without spaces, for example `abilitytowork` |
| `language` | text | Language set, for example `Arabic (Syria)`. 36 values, one of them `International Signs` |
| `frame` | integer | Frame number in the video |
| `hand` | integer | Index of the detected hand in the frame: 0, 1 or 2. **Not** left or right |
| `x1`, `y1` ... `x21`, `y21` | number | 21 MediaPipe hand landmarks. Point 1 is the wrist. The y axis points down |

Coordinates are relative to the wrist and divided by the largest absolute value of that hand. A check of all 4,678,862 rows found no missing coordinate, the wrist at `0,0` in every row, and a largest absolute value of 1 in every row.

### Files for the web application

The format of `index.json`, `languages/`, `words/` and `similarity.json` is in [ARCHITECTURE.md](ARCHITECTURE.md).

### Handshape classes

A class is a hand position. The project's 2024 presentation illustrated four classes:

| Class | Hand position in the presentation | Records | Distinct words |
|---|---|---:|---:|
| `ek` | Flat upright hand, four fingers together, thumb across the palm | 30,003 | 6,461 |
| `eka` | Fingers together, bent at the knuckles | 102 | 65 |
| `gk` | Index and middle fingers extended together | 91,157 | 8,481 |
| `hk` | Index and middle fingers extended and spread | 68,001 | 7,835 |

The naming scheme of the other 79 is not documented, so the project does not explain their names.

## Totals

| | Count |
|---|---:|
| Labelled rows, all 26 files | 4,685,876 |
| Labelled rows without the X file | **4,678,862** |
| Rows after exact duplicates are removed ("records") | **4,250,305** |
| Language sets | 36 |
| Distinct words | 10,203 |
| (language, word) pairs | 161,396 |
| Handshape classes | 83 |

A record is one hand in one frame. It is not a sign, a video or a person.

**Method.** Read each labelled file line by line, skip the header, strip the line ending. Two rows are duplicates when the whole text of the line is the same. Unless a section says otherwise, the X file is left out and "records" means rows without duplicates.

## Quality report

### Rows per file

"Without label" is the number of rows in the keypoint file that have no labelled row.

| Letter | Keypoint rows | Labelled rows | Without label | Records | Duplicates |
|---|---:|---:|---:|---:|---:|
| A | 344,356 | 341,426 | 2,930 | 316,470 | 7.3% |
| B | 311,439 | 308,654 | 2,785 | 272,145 | 11.8% |
| C | 511,777 | 507,333 | 4,444 | 463,368 | 8.7% |
| D | 335,217 | 332,279 | 2,938 | 299,065 | 10.0% |
| E | 178,360 | 176,872 | 1,488 | 166,635 | 5.8% |
| F | 207,512 | 205,627 | 1,885 | 189,145 | 8.0% |
| G | 157,428 | 156,057 | 1,371 | 139,548 | 10.6% |
| H | 183,458 | 181,871 | 1,587 | 164,721 | 9.4% |
| I | 158,497 | 157,001 | 1,496 | 149,270 | 4.9% |
| J | 33,447 | 33,168 | 279 | 31,142 | 6.1% |
| K | 27,789 | 27,507 | 282 | 25,482 | 7.4% |
| L | 125,765 | 124,630 | 1,135 | 113,736 | 8.7% |
| M | 235,381 | 233,275 | 2,106 | 210,960 | 9.6% |
| N | 110,796 | 109,949 | 847 | 97,051 | 11.7% |
| O | 103,932 | 102,987 | 945 | 96,899 | 5.9% |
| P | 425,162 | 421,489 | 3,673 | 379,795 | 9.9% |
| Q | 20,168 | 20,006 | 162 | 17,716 | 11.4% |
| R | 183,535 | 181,825 | 1,710 | 166,857 | 8.2% |
| S | 538,239 | 533,218 | 5,021 | 481,608 | 9.7% |
| T | 237,584 | 235,525 | 2,059 | 210,342 | 10.7% |
| U | 57,712 | 57,197 | 515 | 54,726 | 4.3% |
| V | 78,525 | 77,865 | 660 | 68,181 | 12.4% |
| W | 131,688 | 130,521 | 1,167 | 117,218 | 10.2% |
| X | 3,621 | copy of Z | 3,621 | not used | |
| Y | 15,715 | 15,566 | 149 | 13,008 | 16.4% |
| Z | 7,088 | 7,014 | 74 | 5,217 | 25.6% |
| **All without X** | 4,720,570 | 4,678,862 | 41,708 | 4,250,305 | 9.2% |

### The labelled X file is a copy of the Z file

`x_dataset_labeled.csv` and `z_dataset_labeled.csv` are identical byte for byte, and all rows in both are words that start with Z. Counting both would add 7,014 rows twice, so the X file is left out.
The keypoint file for X is a different file: 3,621 rows from 26 language sets, without labels. Words that start with X are therefore missing from the application.

**Method.** MD5 of both files: `282f122c55072627329922ee622715a9`. First letter of `word` in every row.

### Duplicates

428,557 of 4,678,862 labelled rows (9.2%) repeat an earlier row of the same file. 374,983 distinct rows occur twice, 25,410 three times and 918 four times.
Duplicates come in whole blocks: 16,457 of the 161,396 (language, word) pairs contain one, and in 16,002 of these every row is repeated. This fits videos that were processed more than once, but the files do not say so.

Two further effects are **not** removed:

- 145,400 records (3.4%) have the same language, frame, hand index and coordinates as a record of another word. This fits one video being used for several words.
- 14,271 combinations of language, word, frame and hand index have two or more records with different values. This fits several videos stored under one word.

**Method.** Count equal lines per file. For the first further effect, compare language, frame, hand index and the 42 coordinates rounded to six decimals over all 25 files.

### Keypoint files and labelled files

The keypoint files for F and O look about twice as long as the labelled ones (415,025 lines against 205,628 for F). The reason is formatting: these two files have empty lines between the rows. F has 207,512 rows and as many empty lines; O has 103,932 rows and 103,933 empty lines. No other file has empty lines. Counting lines instead of rows overstates the keypoint data by 311,445.

Without the empty lines and the X file, the keypoint files have 4,720,570 rows. All 4,678,862 labelled rows are among them. The other 41,708 rows (0.9%, between 0.8% and 1.0% in each file) have no label. The lowest confidence in the labelled files is just above 0.5, so these rows were probably dropped for a lower confidence. The files do not confirm it.

**Method.** Count empty lines and lines with 46 fields. Then match rows on word, language, frame, hand index and the 42 coordinates rounded to six decimals, counting repeated rows as often as they occur. Rounding is needed because the last digits of the numbers differ between the two folders.

### Confidence

| Confidence | Records | Share |
|---|---:|---:|
| 0.50 to 0.55 | 178,305 | 4.2% |
| 0.55 to 0.60 | 7,667 | 0.2% |
| 0.60 to 0.65 | 62,734 | 1.5% |
| 0.65 to 0.70 | 1,095,757 | 25.8% |
| 0.70 to 0.75 | 258,089 | 6.1% |
| 0.75 to 0.80 | 43,581 | 1.0% |
| 0.80 to 0.95 | 37,020 | 0.9% |
| 0.95 to 1.00 | 2,567,152 | 60.4% |

The distribution has two peaks. 2,455,880 records (57.8%) have a confidence of exactly 1, and a quarter lie between 0.65 and 0.70. The scores do not spread evenly, so they should not be read as probabilities.
Confidence is the classifier's own score. It does not say how often the label is right, and there is no human annotation here to measure that.

**Method.** Histogram of `conf` over the records. The lower limit belongs to the interval, and 1.00 to the last one.

### Records per language set

| Language set | Labelled rows | Records | Share of records | Words | Records per word |
|---|---:|---:|---:|---:|---:|
| Icelandic | 627,525 | 570,208 | 13.4% | 7,548 | 75.5 |
| English (United Kingdom) | 365,905 | 335,801 | 7.9% | 6,764 | 49.6 |
| Russian (Belarus) | 304,181 | 278,264 | 6.5% | 8,269 | 33.7 |
| Chinese (China) | 270,733 | 246,846 | 5.8% | 7,463 | 33.1 |
| Italian | 263,838 | 242,968 | 5.7% | 8,127 | 29.9 |
| Czech | 258,529 | 234,261 | 5.5% | 7,158 | 32.7 |
| Swedish (Sweden) | 227,068 | 209,445 | 4.9% | 8,422 | 24.9 |
| Croatian | 200,649 | 181,642 | 4.3% | 7,670 | 23.7 |
| German (Austria) | 193,663 | 177,339 | 4.2% | 7,095 | 25.0 |
| English (United States) | 182,247 | 165,595 | 3.9% | 5,463 | 30.3 |
| Spanish (Spain) | 170,688 | 155,968 | 3.7% | 6,684 | 23.3 |
| Japanese | 145,244 | 127,713 | 3.0% | 4,918 | 26.0 |
| Latvian | 129,134 | 118,418 | 2.8% | 6,579 | 18.0 |
| French | 120,098 | 109,288 | 2.6% | 5,150 | 21.2 |
| Lithuanian | 118,534 | 108,475 | 2.6% | 6,073 | 17.9 |
| Ukrainian | 114,864 | 103,630 | 2.4% | 6,301 | 16.4 |
| Turkish | 115,862 | 103,595 | 2.4% | 4,956 | 20.9 |
| Estonian | 112,877 | 103,277 | 2.4% | 6,347 | 16.3 |
| Russian (Russia) | 103,724 | 94,251 | 2.2% | 6,579 | 14.3 |
| Urdu | 95,178 | 85,183 | 2.0% | 5,423 | 15.7 |
| German (Germany) | 78,665 | 71,739 | 1.7% | 5,255 | 13.7 |
| English (India) | 70,226 | 62,595 | 1.5% | 2,679 | 23.4 |
| Polish | 59,056 | 53,657 | 1.3% | 4,541 | 11.8 |
| Spanish (Argentina) | 55,697 | 51,600 | 1.2% | 3,627 | 14.2 |
| Slovak | 49,366 | 44,645 | 1.1% | 704 | 63.4 |
| Portuguese (Portugal) | 48,696 | 44,514 | 1.0% | 3,198 | 13.9 |
| Romanian | 48,280 | 41,978 | 1.0% | 2,480 | 16.9 |
| Arabic (Syria) | 43,084 | 39,664 | 0.9% | 1,326 | 29.9 |
| Portuguese (Brazil) | 39,114 | 34,370 | 0.8% | 1,218 | 28.2 |
| Greek (Greece) | 24,523 | 19,777 | 0.5% | 1,615 | 12.2 |
| International Signs | 17,374 | 13,672 | 0.3% | 373 | 36.7 |
| Bulgarian | 8,622 | 7,673 | 0.2% | 726 | 10.6 |
| Spanish (Mexico) | 9,211 | 7,114 | 0.2% | 402 | 17.7 |
| Spanish (Cuba) | 3,092 | 2,378 | 0.06% | 123 | 19.3 |
| Finnish | 1,894 | 1,633 | 0.04% | 97 | 16.8 |
| Spanish (Chile) | 1,421 | 1,129 | 0.03% | 43 | 26.3 |

The largest set, Icelandic, has 505 times as many records as the smallest, Spanish (Chile). By words the range is from 8,422 (Swedish) to 43 (Spanish (Chile)), a factor of 196.
Size in records and size in words are different things. Slovak has 63.4 records per word and Bulgarian 10.6. For this reason the charts compare shares, and results for the smallest sets (Spanish (Chile), Finnish, Spanish (Cuba)) rest on very little data.

**Method.** Count rows by `language` before and after duplicates are removed, and distinct `word` values per language.

### Coverage of words

No word occurs in all 36 sets. The best covered word is `play`, in 30. Half of the words are in 17 sets or more.

| Present in | Words |
|---|---:|
| 1 set only | 87 |
| 10 sets or more | 8,756 |
| 20 sets or more | 2,826 |
| 25 sets or more | 308 |
| 30 sets | 1 |

The amount of data per (language, word) pair also varies. The median is 17 records and the maximum 4,366. 28,035 pairs (17.4%) have fewer than five records and 9,198 (5.7%) have only one. The handshape of such a pair is weak evidence.

**Method.** Count the language sets of each word, and the records of each (language, word) pair.

### Small sets and similarity

The Similarity page compares how often each class appears among the records of two sets. The value is 1 minus the Jensen-Shannon distance (base 2) between the two lists of class shares.
A set with few words gives a rough list of shares, and a rough list looks less similar to everything. The table shows how much random samples of words lose against the full set they come from.

| Words in the sample | Mean loss in similarity | Closest language stays the same |
|---:|---:|---:|
| 50 | 0.102 | 27% |
| 100 | 0.063 | 36% |
| 250 | 0.031 | 51% |
| 500 | 0.016 | 63% |
| 1,000 | 0.008 | 74% |
| 2,500 | 0.003 | 86% |
| 4,000 | 0.001 | 92% |

For this reason the application marks sets with fewer than 1,000 words as less reliable. There are seven.
The limit is a choice, not a sharp border: a sample of 1,000 words still changes the closest language in a quarter of the cases.

Chance matters in larger sets too. When the words of one set are drawn again at random, its similarity to another set moves within a range of 0.01 to 0.03 for sets with 1,000 words or more, and 0.03 to 0.13 for smaller ones. Differences of one or two hundredths therefore mean little.

**Method.** First test: the 19 sets with 5,000 words or more. For each sample size, 30 samples per set, words drawn without repetition. Each sample is compared with the other 35 full sets, and the loss is the value of the full set minus the value of the sample, averaged over samples, sets and partners. Second test: all 36 sets, 200 times each, as many words as the set has, drawn with repetition. The range is the width of the middle 95% of the 200 values, as the median over the 35 partners. Both tests cover only the choice of words, not the quality of labels or videos.

### Classes with few records

The five most common classes (`ej`, `ij`, `fk`, `mv`, `e`) hold 55% of all records and the top 20 hold 88%. 22 of the 83 classes have fewer than 1,000 records. Nine have fewer than 100:

| Class | Records | Distinct words | Language sets |
|---|---:|---:|---:|
| `gj` | 87 | 68 | 24 |
| `rk` | 64 | 53 | 19 |
| `oa` | 57 | 48 | 18 |
| `pk` | 44 | 26 | 13 |
| `fk3` | 38 | 17 | 10 |
| `oa3` | 33 | 14 | 7 |
| `m` | 21 | 20 | 12 |
| `fa` | 20 | 17 | 12 |
| `el` | 6 | 4 | 3 |

A comparison between languages says nothing about these classes.

**Method.** Count records, distinct words and language sets by `class`.

### Values of `hand`

| Value | Records | Share |
|---|---:|---:|
| 0 | 3,159,902 | 74.3% |
| 1 | 1,090,341 | 25.7% |
| 2 | 62 | less than 0.01% |

The value is the order in which hands were detected. It cannot be used to separate the dominant hand from the other one, or left from right. A value of 2 means that three hands were reported in one frame.

**Method.** Count records by `hand`.

### Sample skeletons

A sample skeleton is the real hand closest to the median hand of its class. Left and right hands and all directions are mixed in a class, so the median can be a shape that nobody makes, and the sample next to it can be unusual.
A rough test on the four illustrated classes: a finger counts as extended when its tip is further from the wrist than its middle joint.

| Class | Four fingers extended | Index and middle extended, the other two not |
|---|---:|---:|
| `ek` | 83.6% | 0.9% |
| `eka` | 97.1% | 0% |
| `gk` | 25.3% | 52.2% |
| `hk` | 20.4% | 66.9% |

This agrees with the presentation for most hands of each class. The test uses flat coordinates, so a finger that points at the camera can look bent.

**Method.** Distances in the plane between points 9, 13, 17, 21 (tips) or 7, 11, 15, 19 (middle joints) and point 1, over all records of the four classes.

## Correction to the 2024 demo

**The source data has no Kazakh language set.** The 2024 demo had a set named "Kazakh". Its content is the set that the source calls "Russian (Belarus)". This version uses the source name, and nothing in it should be read as a result about Kazakh Sign Language. The Kazakh words and letters of this version come from other sources and are kept apart from the 36 sets. [KAZAKH.md](KAZAKH.md) and [ALPHABET.md](ALPHABET.md) describe them.

**Method.** The network demo and the web prototype each used a file `output.json` with 36 sets. 35 sets have the same name and the same content in both. The remaining one is "Kazakh" in the first file and "Russian (Belarus)" in the second. Both have 8,277 entries, equal in content and order.

The same comparison explains two smaller differences between the demo and this version:

- The 8,277 entries hold 8,269 distinct words. The eight extra entries are words that start with Z, which came in twice through the X file.
- In the demo file the letters `word` inside a word were replaced by `id`, so `password` appeared as `passid`. This version keeps the source spelling. With that replacement applied, the 8,269 words of both versions are the same.
