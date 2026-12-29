# Kazakh words

The Kazakh page shows the handshapes in words of Kazakh Sign Language. This report says where they come from, how they are compared with the 36 sets, and what the numbers can and cannot show.

## Source

[surdo.kz](http://www.surdo.kz) is an online dictionary of Kazakh Sign Language by Saule Kudubayeva, Gulmira Yermagambetova and Mais Farkhadov. Its videos are used with permission. All rights to them stay with their authors.

| | |
|---|---|
| Words, one video each | 750 |
| Signers | 1 |
| Labelled hands | 59,842 |
| Words with a labelled hand | 750 |
| Words with a clear English match in the source data | 409 |

The videos and the points of every frame are not in this repository. `web/public/data/kazakh.json` holds counts, one sample hand for each word and the address of each video on YouTube.

## Why Kazakh has a page of its own

The labels of the 36 sets came with the source files, from a classifier that this project does not have. The Kazakh hands were labelled by [the classifier of this repository](MODEL.md). The two choose the same class for 61% of the hands that ours has not seen.

That difference is large enough to spoil a comparison. When one set is labelled by both classifiers, the similarity between the two versions is 0.87 (the median over the sets). Two different sets, labelled by one classifier, typically reach 0.83. So with mixed labels, the classifier would weigh almost as much as the language.

For this page, the classifier of this repository therefore labelled all 4,250,305 source hands again, and only those labels are compared with the Kazakh ones. The other pages keep the source labels, and no number on them changed.

## Method

1. Find 21 points on every hand in every frame with MediaPipe, as for any new video.
2. Label the hands. Labels with a confidence below 0.5 are left out: 69% of the Kazakh hands stay, and 72% of the source hands.
3. **Handshapes.** The share of a class is its part of all labelled Kazakh hands. The average gives every one of the 36 sets the same weight.
4. **Similar sets.** One minus the Jensen-Shannon distance between the shares, as on the Similarity page. Only sets with 1,000 words or more are used. The margin comes from drawing the Kazakh words again at random, 1,000 times.
5. **Same meaning.** `pipeline/kazakh-words.tsv` gives an English meaning for each word, and the matching word of the source data where there is a clear one. Words with several meanings, such as "orange", have no match. The main handshape of a word is the class with the most hands. Chance is measured by dealing the Kazakh handshapes out to the words at random, 1,000 times. Only sets that share 100 words or more are used.

## Results

**Handshapes.** The five most common classes, `ej`, `fk`, `ij`, `e` and `d`, make up 47% of the Kazakh hands. In the average of the 36 sets, with the same labels, the five most common classes make up 42%. Nine of the ten most common classes are the same. The main difference is `ej`: 18.3% of the Kazakh hands, against 9.5% on average.

**Similar sets.** The values go from 0.82 (Icelandic) to 0.57 (English, United Kingdom), with a median of 0.78 and margins of about 0.02. Two of the other sets typically reach 0.80 when one of them is cut to 750 words. So Kazakh handshape use is about as close to the other sets as they are to each other.

No set is clearly the closest one. The first place changes with the way of counting:

| What is counted | First | Second |
|---|---|---|
| All labelled hands, as on the page | Icelandic, 0.82 | French, 0.81 |
| Only the middle half of each Kazakh video | Icelandic, 0.81 | Estonian, 0.80 |
| Without the class `ej` | Icelandic, 0.84 | French, 0.83 |
| Every word with the same weight | Lithuanian, 0.82 | Spanish (Argentina), 0.81 |
| Only the main handshape of each word | Lithuanian, 0.79 | Icelandic, 0.78 |
| Only the words with a match | Estonian, 0.78 | Lithuanian, 0.78 |

The Russian sets are not among the first two in any row, although Russian is widely spoken in Kazakhstan.

**Same meaning.** The main handshape of a Kazakh word and of its match is the same in 12.8% of cases, on average over 29 sets. By chance it would be 6.2%. None of the 1,000 random deals reached the real number, and it is above chance in all 29 sets. For scale: two of the other sets agree in 11.4% of cases on the same words with the same labels.

These percentages must not be compared with the 12.2% and 8.9% of the [findings report](FINDINGS.md), which come from the source labels and from other words.

## Limits

- **One signer, one video for each word.** Another person can sign the same word differently, and words can have several signs.
- **The labels come from a classifier.** They were not checked by people, so nobody can say how often they are right.
- **Another source.** The Kazakh videos have another studio, camera and signer than the other sets. This changes the values too, and cannot be separated from the language here.
- **The English meanings were added by this project** and were not checked by a signer. Three words have none.
- **Handshape only.** Place, movement and face are not compared, so a high value does not mean that two languages are related.

## Run it again

See [Kazakh words](../pipeline/README.md#kazakh-words) in the pipeline guide.
