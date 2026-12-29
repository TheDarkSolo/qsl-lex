# Kazakh alphabet

The Alphabet page shows the outlines of 41 letters of the Kazakh manual alphabet. This report says where they come from and what they can and cannot show.

## Source

QazSL: A Kazakh Sign Language Fingerspelling Dataset, by Nurbol Beisov, Vladimir Jotsov and Nurassyl Kerimbayev, version 1, 18 September 2026. [doi.org/10.5281/zenodo.22830162](https://doi.org/10.5281/zenodo.22830162), licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The authors describe it in [an article in Technologies](https://www.mdpi.com/2227-7080/14/11/744).

| In the archive | |
|---|---|
| Classes | 44, with 2,400 images each |
| Letters | 41. The Kazakh alphabet has 42; there is no class for Ё |
| Other classes | `delete`, `space` and `nothing`, not used here |
| Image | 50 x 50 pixels, a white hand shape on black |

The archive is not in this repository. Only the drawings and numbers in `web/public/data/alphabet.json` are.

## This is not a Kazakh language set

The other pages compare signs for words. An alphabet has no words, so it is not added to the 36 sets, and no total changes because of it. The Kazakh signs for words come from another source and have [a report of their own](KAZAKH.md).

## Why there are no skeletons or handshape classes

The other pages use 21 points on each hand, and a class made from those points. The QazSL images are flat shapes, so fingers in front of the palm are not visible in them.

This was tested on 215 images, five of each letter and of `delete` and `space`. MediaPipe found a hand in 8 of them. With the shapes painted in a skin colour it found one in 134, but then it has to guess where the hidden fingers are. Such points would look like data without being data, so none are published.

## Method

1. Take 150 random images of each letter.
2. Compare two images by overlap: the area that both shapes share, divided by the area that they cover together. The images are mirrored at random, so both directions are tried and the better one counts.
3. The drawing of a letter is the image with the highest average overlap with the others of its letter. It is mirrored if that makes it closer to the letters before it, enlarged, smoothed and traced. Spots smaller than 10 pixels are left out.
4. The closeness of two letters is the average overlap of all pairs of their images.

The method was repeated with three other random samples. The closest letter stayed the same for 37 of the 41 letters. For Ә, Ж, Ө and Э it changed in one of the samples, because two or more letters are almost equally close. Differences of one or two percentage points mean nothing.

## Limits

- **An outline is not a handshape.** Letters that differ only by fingers inside the outline look close here and can be easy to tell apart on a real hand.
- **Twelve letters are signed with a movement:** Ә, Ғ, Қ, Ң, Ө, Ұ, Ү, Һ, І, Й, Ц and Щ. The list is from the article. One image cannot show the movement.
- **Left or right hand is unknown,** because of the mirroring.
- **Few signers.** The article names five signers for the main collection. The archive does not say who made which image, so differences between signers cannot be checked.
- The letter names are those of the source. They were not checked by a signer for this project.

## Run it again

Download and unpack the archive, then from `pipeline/`:

```sh
python -m qsl_lex.alphabet path/to/ksl_dataset_png ../web/public/data/alphabet.json
```
