/**
 * Sets with fewer words are marked as less reliable everywhere. The test behind this limit is in
 * docs/DATA.md, "Small sets and similarity".
 */
export const MIN_RELIABLE_WORDS = 1000;

/**
 * Count, for each handshape, how many words of a language use it.
 * Returns an array indexed by handshape index.
 */
export function wordsPerHandshape(language, handshapeCount) {
  const counts = new Array(handshapeCount).fill(0);
  for (const [, , shapes] of language.words) {
    for (const [index] of shapes) counts[index] += 1;
  }
  return counts;
}

/**
 * Rows for the bubble and bar charts: one per handshape used by at least one language.
 * `share` is the percentage of the language's words that use the handshape, so languages
 * with very different vocabulary sizes can be compared.
 */
export function handshapeRows(languages, handshapes) {
  const counts = languages.map((language) => wordsPerHandshape(language, handshapes.length));
  return handshapes
    .map((shape, index) => {
      const values = languages.map((language, slot) => ({
        languageId: language.id,
        words: counts[slot][index],
        share: language.words.length ? (100 * counts[slot][index]) / language.words.length : 0,
      }));
      return { index, id: shape.id, values, total: values.reduce((sum, v) => sum + v.words, 0) };
    })
    .filter((row) => row.total > 0)
    .sort((a, b) => b.total - a.total || a.index - b.index);
}
