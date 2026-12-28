import { describe, expect, it } from 'vitest';
import { buildGraph, findWord, frameShape, highlight, searchWords, wordParam } from './graph.js';

const handshapes = ['a', 'b', 'c', 'd', 'unused'].map((id) => ({ id, skeleton: null }));
const first = {
  id: 'first', name: 'First',
  words: [
    ['apple', 10, [[0, 6], [1, 4]]],
    ['bread', 8, [[1, 5], [0, 3]]],
    ['bed', 20, [[0, 20]]],
    ['bedroom', 5, [[2, 5]]],
  ],
};
const second = {
  id: 'second', name: 'Second',
  words: [['apple', 7, [[3, 4], [2, 3]]], ['flatbed', 3, [[0, 3]]]],
};
const graph = buildGraph([first, second], handshapes);
const word = (language, name) => findWord(graph, `${language}:${name}`);

/** Many words over many hubs, so that the layout has something to solve. */
function largeLanguage() {
  const words = Array.from({ length: 1500 }, (_, i) => {
    const main = Math.floor((i * i) % 37 / 3);
    return [`word${i}`, 10, [[main, 6], [main % 2 ? main - 1 : main + 1, 4]]];
  });
  return { id: 'large', name: 'Large', words };
}
const manyShapes = Array.from({ length: 14 }, (_, i) => ({ id: `s${i}`, skeleton: null }));

describe('buildGraph', () => {
  it('puts a word at its most frequent handshape and counts every use', () => {
    const hub = graph.hubById('a');
    expect(hub.main).toBe(3);
    expect(hub.used).toBe(4);
    expect(hub.slots.map((list) => list.map((each) => each.name))).toEqual([['bed', 'apple'], ['flatbed']]);
    expect(graph.shared(0, 1)).toBe(2);
    expect(graph.hubById('unused')).toBeNull();
  });

  it('gives the same picture every time, without overlaps', () => {
    const [one, two] = [1, 2].map(() => buildGraph([largeLanguage()], manyShapes));
    expect(one.words.map(({ x, y }) => [x, y])).toEqual(two.words.map(({ x, y }) => [x, y]));
    for (const a of one.hubs) {
      for (const b of one.hubs) {
        if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.cluster + b.cluster);
      }
    }
    for (const each of one.words) {
      const hub = one.hub(each.shapes[0][0]);
      const distance = Math.hypot(each.x - hub.x, each.y - hub.y);
      expect(distance).toBeGreaterThan(hub.radius);
      expect(distance).toBeLessThan(hub.cluster);
    }
  });

  it('places handshapes that go together closer than others', () => {
    // In the fixture, handshapes 0-1, 2-3, ... always occur together.
    const { hubs } = buildGraph([largeLanguage()], manyShapes);
    const gaps = { together: [], apart: [] };
    for (const a of hubs) {
      for (const b of hubs) {
        if (a.index >= b.index) continue;
        const pair = a.index % 2 === 0 && b.index === a.index + 1;
        gaps[pair ? 'together' : 'apart'].push(Math.hypot(a.x - b.x, a.y - b.y) - a.cluster - b.cluster);
      }
    }
    const mean = (list) => list.reduce((sum, gap) => sum + gap, 0) / list.length;
    expect(mean(gaps.together)).toBeLessThan(mean(gaps.apart) / 3);
  });

  it('always links handshapes that go together, each pair once', () => {
    const { ties } = buildGraph([largeLanguage()], manyShapes);
    const pairs = ties.map((tie) => [tie.from.index, tie.to.index].sort((a, b) => a - b).join('-'));
    expect(new Set(pairs).size).toBe(pairs.length);
    expect(pairs).toContain('0-1');
    expect(pairs).not.toContain('1-2');
    for (const tie of ties) expect(tie.shared).toBeGreaterThan(tie.expected);
    expect(ties[0].weight).toBe(1);
    // Two shared words are too few to call it a link.
    expect(graph.ties).toEqual([]);
  });

  it('gives the picture the shape of its frame', () => {
    const aspect = (width, height) => {
      const { bounds } = buildGraph([largeLanguage()], manyShapes, frameShape(width, height));
      return (bounds.right - bounds.left) / (bounds.bottom - bounds.top);
    };
    expect(aspect(1200, 630)).toBeGreaterThan(1.4);
    expect(aspect(330, 580)).toBeLessThan(0.8);
  });

  it('finds the word under a point', () => {
    const target = word('first', 'bread');
    expect(graph.wordAt(target.x + 0.5, target.y, 2)).toBe(target);
    expect(graph.wordAt(1e6, 1e6, 2)).toBeUndefined();
  });
});

describe('looking up words', () => {
  it('reads both forms of the URL parameter', () => {
    const target = word('second', 'apple');
    expect(target.language).toBe(second);
    expect(findWord(graph, wordParam(target))).toBe(target);
    expect(findWord(graph, 'flatbed').language).toBe(second);
    expect(findWord(graph, 'first:flatbed')).toBeNull();
  });

  it('lists exact matches, then beginnings, then other matches', () => {
    expect(searchWords(graph, ' BED ').map((each) => each.name)).toEqual(['bed', 'bedroom', 'flatbed']);
    expect(searchWords(graph, '')).toEqual([]);
  });

  it('suggests offensive words only when typed in full', () => {
    const language = { id: 'one', name: 'One', words: [['bitch', 4, [[0, 4]]], ['bitchy', 4, [[0, 4]]], ['bite', 4, [[0, 4]]]] };
    const small = buildGraph([language], handshapes);
    expect(searchWords(small, 'bit').map((each) => each.name)).toEqual(['bite']);
    expect(searchWords(small, 'bitch').map((each) => each.name)).toEqual(['bitch']);
  });

  it('finds words typed with or without spaces and hyphens', () => {
    const language = { id: 'one', name: 'One', words: [['e-mail', 4, [[0, 4]]], ['abilitytowork', 4, [[0, 4]]]] };
    const small = buildGraph([language], handshapes);
    expect(searchWords(small, 'Email').map((each) => each.name)).toEqual(['e-mail']);
    expect(searchWords(small, 'ability-to work').map((each) => each.name)).toEqual(['abilitytowork']);
  });

  it('treats the order of handshapes as irrelevant for the same set', () => {
    expect(graph.twins(word('first', 'apple'))).toEqual([word('first', 'bread')]);
    expect(graph.twins(word('first', 'bedroom'))).toEqual([]);
  });
});

describe('highlight', () => {
  it('links a word to each of its handshapes', () => {
    const target = word('first', 'apple');
    const { links, active } = highlight(graph, { word: target, hub: null });
    expect(links.map((link) => [link.to.id, link.weight])).toEqual([['a', 1], ['b', 4 / 6]]);
    expect([...active].filter(Boolean)).toHaveLength(2);
  });

  it('links a hub to the hubs of the words it shares, not to every word', () => {
    const { links, active } = highlight(graph, { word: null, hub: graph.hubById('a') });
    expect(links.map((link) => link.to.id)).toEqual(['b']);
    expect([...active].filter(Boolean)).toHaveLength(4);
  });
});
