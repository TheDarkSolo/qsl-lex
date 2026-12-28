import { quadtree } from 'd3';
import { showUnprompted } from '../../lib/unprompted.js';
import { normalizeWord } from '../words/words.js';
import { clusterRadius, hubRadius, partnerLinks, placeHubs, sectorOffsets } from './layout.js';

/** Width divided by height of the picture, for each class of frame. */
const ASPECTS = { wide: 1.85, square: 1.1, tall: 0.6 };
export const TIES_PER_HUB = 3;
/** Rare handshapes meet once or twice by accident; such pairs are not drawn as links. */
export const MIN_SHARED = 5;

/**
 * Class of a frame of this size. The layout follows the class, not the exact size, so that
 * people with different screens still see the same few pictures.
 */
export const frameShape = (width, height) =>
  width / height > 1.4 ? 'wide' : width / height < 0.8 ? 'tall' : 'square';

const sameShapes = (a, b) =>
  a.shapes.length === b.shapes.length &&
  a.shapes.every(([index]) => b.shapes.some(([other]) => other === index));
const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.slot - b.slot);

/**
 * Turn up to three languages into hubs (handshapes) and words with fixed positions.
 *
 * A word belongs to the hub of its most frequent handshape. Its other handshapes only
 * count towards the size of their hubs and towards how close the hubs are, so the graph
 * needs no word-to-word links. `shape` is a class from frameShape().
 */
export function buildGraph(languages, handshapes, shape = 'wide') {
  const size = handshapes.length;
  const shared = new Uint32Array(size * size);
  const users = handshapes.map(() => []);
  const members = handshapes.map(() => languages.map(() => []));
  const words = [];

  languages.forEach((language, slot) => {
    for (const [name, frames, shapes] of language.words) {
      if (!shapes.length) continue;
      const word = { id: words.length, name, key: normalizeWord(name), slot, language, frames, shapes, x: 0, y: 0 };
      words.push(word);
      members[shapes[0][0]][slot].push(word);
      for (const [a] of shapes) {
        users[a].push(word);
        for (const [b] of shapes) if (a !== b) shared[a * size + b] += 1;
      }
    }
  });

  const hubs = [];
  handshapes.forEach((shape, index) => {
    const used = users[index].length;
    if (!used) return;
    const radius = hubRadius(used);
    const main = members[index].reduce((sum, list) => sum + list.length, 0);
    hubs.push({
      index, id: shape.id, skeleton: shape.skeleton, used, main, radius,
      cluster: clusterRadius(radius, main), slots: members[index], x: 0, y: 0,
    });
  });
  // Largest first: d3-force starts from a spiral, so large hubs begin in the middle.
  hubs.sort((a, b) => b.cluster - a.cluster || a.index - b.index);

  const sharedBy = (a, b) => shared[a * size + b];
  const partners = partnerLinks(
    hubs.map((hub) => hub.used),
    (i, j) => sharedBy(hubs[i].index, hubs[j].index),
    words.length,
  );
  const positions = placeHubs(hubs.map((hub) => hub.cluster), partners, ASPECTS[shape]);
  hubs.forEach((hub, i) => {
    [hub.x, hub.y] = positions[i];
    const offsets = sectorOffsets(hub.radius, hub.slots.map((list) => list.length));
    hub.slots.forEach((list, slot) => {
      // Words with more frames sit nearer to the hub and get their label first.
      list.sort((a, b) => b.frames - a.frames || byName(a, b));
      list.forEach((word, n) => {
        word.x = hub.x + offsets[slot][n][0];
        word.y = hub.y + offsets[slot][n][1];
      });
    });
  });

  const hubByIndex = new Map(hubs.map((hub) => [hub.index, hub]));
  const ties = tiesBetween(hubs, partners, sharedBy, words.length);
  let tree = null;
  return {
    languages,
    hubs,
    words,
    sorted: [...words].sort(byName),
    bounds: boundsOf(hubs),
    hub: (index) => hubByIndex.get(index),
    hubById: (id) => hubs.find((hub) => hub.id === id) ?? null,
    wordsUsing: (index) => users[index],
    shared: sharedBy,
    ties,
    tiesOf: (hub) => ties.filter((tie) => tie.from === hub || tie.to === hub),
    /** Other words with exactly the same handshapes, in any order. */
    twins: (word) =>
      users[word.shapes[0][0]].filter((other) => other !== word && sameShapes(word, other)),
    /** The word nearest to a point, or undefined when none is within `radius`. */
    wordAt(x, y, radius) {
      tree ??= quadtree(words, (word) => word.x, (word) => word.y);
      return tree.find(x, y, radius);
    },
  };
}

/**
 * The links that are always drawn: the strongest partners of every hub, each pair once,
 * strongest first. `expected` is the number of shared words that chance alone would give.
 */
function tiesBetween(hubs, partners, sharedBy, total) {
  const ties = new Map();
  for (const { source, target, strength, rank } of partners) {
    const [from, to] = [hubs[Math.min(source, target)], hubs[Math.max(source, target)]];
    const count = sharedBy(from.index, to.index);
    if (rank >= TIES_PER_HUB || count < MIN_SHARED) continue;
    const expected = (from.used * to.used) / total;
    ties.set(`${from.index}-${to.index}`, { from, to, strength, shared: count, expected });
  }
  const list = [...ties.values()].sort((a, b) => b.strength - a.strength);
  return list.map((tie) => ({ ...tie, weight: Math.sqrt(tie.strength / list[0].strength) }));
}

function boundsOf(hubs) {
  const edge = (pick, sign) =>
    hubs.reduce((best, hub) => Math.max(best, sign * hub[pick] + hub.cluster), -Infinity);
  if (!hubs.length) return { left: 0, right: 0, top: 0, bottom: 0 };
  return { left: -edge('x', -1), right: edge('x', 1), top: -edge('y', -1), bottom: edge('y', 1) };
}

/** Value of ?word= for a word: the language is needed because many languages share a word. */
export const wordParam = (word) => `${word.language.id}:${word.name}`;

/** Find the word for ?word=, which is "language:word" or a bare "word" in any language. */
export function findWord(graph, value) {
  if (!value) return null;
  const [languageId, name] = splitWordParam(value);
  const match = (word) => word.name === name && (!languageId || word.language.id === languageId);
  return graph.words.find(match) ?? null;
}

export function splitWordParam(value) {
  const cut = value.indexOf(':');
  return [value.slice(0, Math.max(0, cut)), value.slice(cut + 1)];
}

/**
 * Words for the search box, written with or without spaces and hyphens: exact match, then words that
 * start with the text, then the rest. Offensive words appear only when typed in full.
 */
export function searchWords(graph, text, limit = 10) {
  const query = normalizeWord(text);
  if (!query) return [];
  const starts = [];
  const contains = [];
  for (const word of graph.sorted) {
    const at = word.key.indexOf(query);
    if (at === -1 || (word.key !== query && !showUnprompted(word.name))) continue;
    if (at === 0) starts.push(word);
    else if (contains.length < limit) contains.push(word);
    // The list is sorted by name, so an exact match is always the first of `starts`.
    if (starts.length === limit) break;
  }
  return [...starts, ...contains].slice(0, limit);
}

/**
 * What to emphasise for a selection: which words keep their colour (`active`, by word id)
 * and which links to draw, each as { from, to, weight } with weight between 0 and 1.
 */
export function highlight(graph, { word, hub }) {
  if (!word && !hub) return { active: null, links: [] };
  const active = new Uint8Array(graph.words.length);
  if (word) {
    active[word.id] = 1;
    for (const other of graph.twins(word)) active[other.id] = 1;
    const most = word.shapes[0][1];
    const links = word.shapes.map(([index, frames]) => ({
      from: word, to: graph.hub(index), weight: frames / most,
    }));
    return { active, links };
  }
  // One link per pair of hubs instead of one per word: a common handshape has thousands of
  // words, and that many lines would hide the picture again.
  const perHub = new Map();
  for (const other of graph.wordsUsing(hub.index)) {
    active[other.id] = 1;
    const main = other.shapes[0][0];
    if (main !== hub.index) perHub.set(main, (perHub.get(main) ?? 0) + 1);
  }
  const most = Math.max(1, ...perHub.values());
  const links = [...perHub].map(([index, count]) => ({
    from: hub, to: graph.hub(index), weight: count / most,
  }));
  return { active, links };
}
