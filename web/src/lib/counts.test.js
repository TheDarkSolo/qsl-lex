import { handshapeRows, wordsPerHandshape } from './counts.js';

const handshapes = [{ id: 'ej' }, { id: 'fk3' }, { id: 'unused' }];
const first = { id: 'a', words: [['one', 9, [[0, 6], [1, 3]]], ['two', 4, [[1, 4]]]] };
const second = { id: 'b', words: [['one', 5, [[0, 5]]], ['two', 5, [[0, 5]]], ['six', 5, [[0, 5]]], ['ten', 5, [[1, 5]]]] };

it('counts words, not frames', () => {
  expect(wordsPerHandshape(first, 3)).toEqual([1, 2, 0]);
});

it('sorts rows by total words, drops unused handshapes and gives shares per language', () => {
  const rows = handshapeRows([first, second], handshapes);
  expect(rows.map((row) => [row.id, row.total])).toEqual([['ej', 4], ['fk3', 3]]);
  expect(rows[0].values).toEqual([
    { languageId: 'a', words: 1, share: 50 },
    { languageId: 'b', words: 3, share: 75 },
  ]);
});

it('handles a language without words', () => {
  const rows = handshapeRows([first, { id: 'empty', words: [] }], handshapes);
  expect(rows[0].values[1]).toEqual({ languageId: 'empty', words: 0, share: 0 });
});
