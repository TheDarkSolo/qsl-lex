import { MIN_RELIABLE_WORDS } from '../../lib/counts.js';
import { showUnprompted } from '../../lib/unprompted.js';

/** Share of each language's words that use one handshape, highest share first. */
export function sharesForHandshape(languageCounts, handshapeIndex) {
  return languageCounts
    .map(({ id, name, words, counts }) => ({
      id,
      name,
      words,
      using: counts[handshapeIndex],
      share: words ? (100 * counts[handshapeIndex]) / words : 0,
      small: words < MIN_RELIABLE_WORDS,
    }))
    .sort((a, b) => b.share - a.share || a.name.localeCompare(b.name));
}

/** The languages with the highest and lowest share, small sets left out. */
export function extremes(rows) {
  const ranked = rows.filter((row) => !row.small);
  const used = ranked.filter((row) => row.using > 0);
  return {
    most: used[0] ?? null,
    least: used.length > 1 ? used[used.length - 1] : null,
    absent: ranked.length - used.length,
  };
}

export const MIN_FRAMES = 5;

/**
 * Words in which the handshape takes the largest part of the labelled hands.
 * Words with only a few such hands come last: one stray label could decide their share.
 * `count` includes offensive words, which are not given as examples; `leftOut` is their number.
 */
export function exampleWords(language, handshapeIndex, limit = 12) {
  const found = [];
  for (const [word, total, shapes] of language.words) {
    const hit = shapes.find(([index]) => index === handshapeIndex);
    if (hit) found.push({ word, frames: hit[1], total, enough: hit[1] >= MIN_FRAMES });
  }
  found.sort(
    (a, b) =>
      b.enough - a.enough || b.frames / b.total - a.frames / a.total || b.frames - a.frames,
  );
  const shown = found.filter(({ word }) => showUnprompted(word));
  return { count: found.length, leftOut: found.length - shown.length, words: shown.slice(0, limit) };
}
