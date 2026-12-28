import { describe, expect, it } from 'vitest';
import { describeFingers, extendedFingers, looksSpread } from './fingers.js';

const UP = [[0, 0], [0, -0.2], [0, -0.35], [0, -0.45]];
const FOLDED = [[0, 0], [0, -0.2], [0, -0.05], [0, 0.05]];
const KNUCKLES = { index: [-0.15, -0.5], middle: [0, -0.52], ring: [0.12, -0.5], little: [0.24, -0.45] };

/** An upright hand: the named fingers stand up, leaning by `lean`, and the others are folded. */
function hand({ up, thumbOut = false, lean = {} }) {
  const thumb = thumbOut
    ? [[-0.15, -0.1], [-0.3, -0.2], [-0.45, -0.3], [-0.58, -0.38]]
    : [[-0.15, -0.1], [-0.12, -0.25], [0, -0.35], [0.1, -0.4]];
  const fingers = Object.entries(KNUCKLES).flatMap(([id, [x, y]]) =>
    (up.includes(id) ? UP : FOLDED).map(([dx, dy]) => [x + dx - (lean[id] ?? 0) * dy, y + dy]),
  );
  return [[0, 0], ...thumb, ...fingers];
}

describe('extendedFingers', () => {
  it('tells straight fingers from folded ones', () => {
    expect(extendedFingers(hand({ up: ['index', 'middle'] }))).toEqual(['index', 'middle']);
    expect(extendedFingers(hand({ up: [] }))).toEqual([]);
  });

  it('counts the thumb only when it stands clear of the fingers', () => {
    expect(extendedFingers(hand({ up: ['index'], thumbOut: true }))).toEqual(['thumb', 'index']);
    expect(extendedFingers(hand({ up: ['index'] }))).toEqual(['index']);
  });

  it('gives the same answer for a mirrored, turned and resized hand', () => {
    const turned = hand({ up: ['index', 'little'], thumbOut: true }).map(([x, y]) => [3 * y, 3 * x]);
    expect(extendedFingers(turned)).toEqual(['thumb', 'index', 'little']);
  });

  it('has no answer without a skeleton', () => {
    expect(extendedFingers(null)).toBeNull();
    expect(looksSpread(null)).toBeNull();
  });
});

describe('looksSpread', () => {
  it('compares neighbouring extended fingers', () => {
    const up = ['index', 'middle'];
    expect(looksSpread(hand({ up }))).toBe(false);
    expect(looksSpread(hand({ up, lean: { index: -0.3, middle: 0.3 } }))).toBe(true);
    // Crossed fingers point in different directions too, but they are not spread.
    expect(looksSpread(hand({ up, lean: { index: 0.3, middle: -0.3 } }))).toBe(false);
    expect(looksSpread(hand({ up: ['index', 'little'] }))).toBeNull();
  });
});

it('describeFingers writes a short phrase', () => {
  expect(describeFingers(null)).toBe('No sample');
  expect(describeFingers([])).toBe('No finger');
  expect(describeFingers(['index'])).toBe('Index');
  expect(describeFingers(['index', 'middle', 'ring'])).toBe('Index, middle and ring');
  expect(describeFingers(['thumb', 'index', 'middle', 'ring', 'little'])).toBe('All five fingers');
});
