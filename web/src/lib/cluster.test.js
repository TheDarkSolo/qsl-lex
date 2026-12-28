import { clusterOrder, offDiagonalExtent, rankNeighbours } from './cluster.js';

// Two groups, {0, 2, 4} and {1, 3}, mixed together on purpose.
const matrix = [
  [1, 0.2, 0.9, 0.1, 0.7],
  [0.2, 1, 0.3, 0.8, 0.1],
  [0.9, 0.3, 1, 0.2, 0.8],
  [0.1, 0.8, 0.2, 1, 0.1],
  [0.7, 0.1, 0.8, 0.1, 1],
];

test('clusterOrder keeps each group together and similar items side by side', () => {
  // The groups meet at 0 and 1 (0.2), the most similar pair among the items at their ends.
  expect(clusterOrder(matrix)).toEqual([4, 2, 0, 1, 3]);
});

test('clusterOrder uses the average of all pairs, not the closest or the farthest pair', () => {
  // Item 3 is closest to 0 (0.7) but its average with {0, 1} is 0.4, below its 0.5 with 2.
  const values = [
    [1, 0.9, 0.1, 0.7],
    [0.9, 1, 0.1, 0.1],
    [0.1, 0.1, 1, 0.5],
    [0.7, 0.1, 0.5, 1],
  ];
  expect(clusterOrder(values)).toEqual([1, 0, 3, 2]);
});

test('clusterOrder is a stable permutation when every pair ties', () => {
  const flat = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => (i === j ? 1 : 0.5)));
  const order = clusterOrder(flat);
  expect([...order].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5]);
  expect(clusterOrder(flat)).toEqual(order);
});

test('clusterOrder handles empty and single-item input', () => {
  expect(clusterOrder([])).toEqual([]);
  expect(clusterOrder([[1]])).toEqual([0]);
});

test('offDiagonalExtent ignores the diagonal', () => {
  expect(offDiagonalExtent(matrix)).toEqual([0.1, 0.9]);
});

test('rankNeighbours sorts from most to least similar and leaves the item out', () => {
  expect(rankNeighbours(matrix, 0).map(({ index }) => index)).toEqual([2, 4, 1, 3]);
});
