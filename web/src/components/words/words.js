import { median } from 'd3';
import { showUnprompted } from '../../lib/unprompted.js';

/** Letters that have a word file. There is no file for x. */
export const LETTERS = [...'abcdefghijklmnopqrstuvwyz'];

/** With fewer languages than this, agreement between languages is easy to reach by chance. */
export const MIN_LANGUAGES_FOR_AGREEMENT = 10;

/** Search key: the data writes "abilitytowork", people type "Ability to work". */
export function normalizeWord(text) {
  return text.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** The a-z letter whose file would hold the text, or null when no such file can exist. */
export function letterOf(text) {
  const first = normalizeWord(text)[0];
  return first >= 'a' && first <= 'z' ? first : null;
}

/** Turn one words/<letter>.json object into a list that is ready to search. */
export function listWords(entries) {
  return Object.entries(entries).map(([word, languages]) => ({
    word,
    key: normalizeWord(word),
    languages: Object.keys(languages).length,
  }));
}

const byReach = (a, b) => b.languages - a.languages || a.word.localeCompare(b.word);

/** All spellings of the text in the data ("email", "e-mail"), an exact one first. */
export function findSpellings(list, text) {
  const key = normalizeWord(text);
  if (!key) return [];
  return list
    .filter((item) => item.key === key)
    .sort((a, b) => (b.word === text) - (a.word === text) || byReach(a, b));
}

/**
 * Words for the suggestion list: the word itself, then words that start with the text, then words
 * that contain it. Offensive words appear only when typed in full.
 */
export function suggestWords(list, text, limit = 8) {
  const key = normalizeWord(text);
  if (!key) return [];
  const rank = (item) => {
    if (item.key === key) return 0;
    return item.key.startsWith(key) ? 1 : 2;
  };
  return list
    .filter((item) => item.key === key || (item.key.includes(key) && showUnprompted(item.word)))
    .sort((a, b) => rank(a) - rank(b) || byReach(a, b))
    .slice(0, limit);
}

/** Levenshtein distance: single-letter edits needed to turn a into b. */
export function editDistance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

/** The words spelled most like an unknown one. */
export function closestWords(list, text, limit = 8) {
  const key = normalizeWord(text);
  if (!key) return [];
  return list
    .filter((item) => showUnprompted(item.word))
    .map((item) => ({ item, distance: editDistance(key, item.key) }))
    .sort((a, b) => a.distance - b.distance || byReach(a.item, b.item))
    .slice(0, limit)
    .map(({ item }) => item);
}

/**
 * Group the languages of one word by their most frequent handshape, largest group first.
 * `entry` is {languageId: [frames, [[handshapeIndex, frames], ...]]}.
 */
export function groupByMainShape(entry) {
  const groups = new Map();
  for (const [languageId, [frames, shapes]] of Object.entries(entry)) {
    if (!shapes.length) continue;
    const [main, mainFrames] = shapes[0];
    if (!groups.has(main)) groups.set(main, { shape: main, members: [] });
    groups.get(main).members.push({
      languageId,
      frames,
      shapes: shapes.map(([index, count]) => ({ index, frames: count, share: (100 * count) / frames })),
      tied: shapes.length > 1 && shapes[1][1] === mainFrames,
    });
  }
  const result = [...groups.values()];
  for (const group of result) {
    group.members.sort((a, b) => b.shapes[0].share - a.shapes[0].share || b.frames - a.frames);
    const shares = group.members.map((member) => member.shapes[0].share);
    group.strength = { median: median(shares), min: Math.min(...shares), max: Math.max(...shares) };
  }
  return result.sort(
    (a, b) =>
      b.members.length - a.members.length || b.strength.median - a.strength.median || a.shape - b.shape,
  );
}

/** Words that exist in the most languages. */
export const mostSharedWords = (list, limit = 8) =>
  list.filter((item) => showUnprompted(item.word)).sort(byReach).slice(0, limit);

/** Words where the largest part of the languages has the same main handshape. */
export function mostAgreedWords(entries, limit = 8) {
  return Object.entries(entries)
    .filter(([word]) => showUnprompted(word))
    .map(([word, entry]) => {
      const groups = groupByMainShape(entry);
      const languages = groups.reduce((sum, group) => sum + group.members.length, 0);
      return { word, languages, shape: groups[0]?.shape, agree: groups[0]?.members.length ?? 0 };
    })
    .filter((item) => item.languages >= MIN_LANGUAGES_FOR_AGREEMENT && item.agree > 1)
    .sort(
      (a, b) =>
        b.agree / b.languages - a.agree / a.languages ||
        b.agree - a.agree ||
        a.word.localeCompare(b.word),
    )
    .slice(0, limit);
}
