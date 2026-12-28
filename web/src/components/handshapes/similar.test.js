import { expect, it } from 'vitest';
import { closestHandshapes } from './similar.js';

const shape = Array.from({ length: 21 }, (_, i) => [i / 20, (i / 20) ** 3]);
const near = shape.map(([x, y], i) => [x, i === 20 ? y + 0.2 : y]);
const far = Array.from({ length: 21 }, (_, i) => [i % 2, i / 20]);

it('ignores size and position, puts the closest first and skips classes without a sample', () => {
  const found = closestHandshapes(
    [
      { id: 'a', skeleton: shape },
      { id: 'far', skeleton: far },
      { id: 'none', skeleton: null },
      { id: 'near', skeleton: near },
      { id: 'same', skeleton: shape.map(([x, y]) => [2 * x + 5, 2 * y - 1]) },
    ],
    'a',
  );
  expect(found.map(({ id }) => id)).toEqual(['same', 'near', 'far']);
  expect(found[0].distance).toBeCloseTo(0);
});
