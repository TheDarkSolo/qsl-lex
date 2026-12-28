import { closestWords, groupByMainShape, listWords, mostAgreedWords, mostSharedWords, suggestWords } from './words.js';

const list = (words) =>
  Object.entries(words).map(([word, languages]) => ({ word, key: word, languages }));

test('suggestions: exact word, then prefix, then inside, each by number of languages', () => {
  const words = list({ carpet: 20, car: 3, cart: 25, cablecar: 30 });
  expect(suggestWords(words, 'Car').map((item) => item.word)).toEqual([
    'car',
    'cart',
    'carpet',
    'cablecar',
  ]);
});

test('offensive words are suggested only when typed in full', () => {
  const words = list({ shit: 20, shithead: 3, shirt: 25, shift: 9 });
  const suggested = (text) => suggestWords(words, text).map((item) => item.word);
  expect(suggested('shi')).toEqual(['shirt', 'shift']);
  expect(suggested('Shit')).toEqual(['shit']);
  expect(closestWords(words, 'shitt').map((item) => item.word)).not.toContain('shit');
  expect(mostSharedWords(words).map((item) => item.word)).toEqual(['shirt', 'shift']);
});

test('closest words are ordered by spelling distance', () => {
  const words = list({ breakfast: 29, bread: 29, breed: 5, bridge: 20 });
  expect(closestWords(words, 'braad', 2).map((item) => item.word)).toEqual(['bread', 'breed']);
});

test('group strength comes from the share of the main handshape in each language', () => {
  const [group] = groupByMainShape({
    a: [10, [[7, 2]]],
    b: [10, [[7, 4]]],
    c: [10, [[7, 9]]],
  });
  expect(group.strength).toEqual({ median: 40, min: 20, max: 90 });
  expect(group.members.map((member) => member.languageId)).toEqual(['c', 'b', 'a']);
});

test('agreement ignores words found in few languages', () => {
  const entry = (shapes) =>
    Object.fromEntries(shapes.map((shape, i) => [`l${i}`, [1, [[shape, 1]]]]));
  const entries = {
    rare: entry([1, 1, 1]),
    agreed: entry([1, 1, 1, 1, 1, 1, 1, 1, 1, 2]),
    mixed: entry([1, 1, 1, 1, 1, 2, 2, 2, 2, 2]),
  };
  expect(mostAgreedWords(entries)).toEqual([
    { word: 'agreed', languages: 10, shape: 1, agree: 9 },
    { word: 'mixed', languages: 10, shape: 1, agree: 5 },
  ]);
  expect(listWords(entries).map((item) => item.languages)).toEqual([3, 10, 10]);
});
