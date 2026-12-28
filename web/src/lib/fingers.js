/**
 * Reads finger positions off a hand skeleton (21 [x, y] MediaPipe landmarks).
 *
 * The skeleton is a flat projection of a 3D hand, so a finger that points at the camera looks
 * short or bent. The results describe how the sample looks, not how the hand was really held.
 */
export const FINGERS = [
  { id: 'thumb', name: 'Thumb', joints: [1, 2, 3, 4] },
  { id: 'index', name: 'Index', joints: [5, 6, 7, 8] },
  { id: 'middle', name: 'Middle', joints: [9, 10, 11, 12] },
  { id: 'ring', name: 'Ring', joints: [13, 14, 15, 16] },
  { id: 'little', name: 'Little', joints: [17, 18, 19, 20] },
];

const WRIST = 0;
const INDEX_KNUCKLE = 5;
const MIDDLE_KNUCKLE = 9;
const LITTLE_KNUCKLE = 17;

// Limits chosen by drawing all 83 samples next to the result. They agree with the four classes
// drawn in the 2024 presentation (ek, eka, gk, hk), and moving any one of them a little changes at
// most three classes. Half-bent fingers stay a matter of opinion.
const MIN_STRAIGHTNESS = 0.93;
const MIN_REACH = 1.05;
const MIN_LENGTH = 0.4;
const MIN_THUMB_STRAIGHTNESS = 0.89;
const MIN_THUMB_CLEARANCE = 0.45;
const MIN_THUMB_GAP = 0.25;
const MIN_SPREAD_DEGREES = 8;

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Direct length over the length along the bones: 1 is a straight chain, near 0 a folded one. */
function straightness(chain) {
  let path = 0;
  for (let i = 1; i < chain.length; i += 1) path += distance(chain[i - 1], chain[i]);
  return path === 0 ? 0 : distance(chain[0], chain[chain.length - 1]) / path;
}

/** Shortest distance from a point to the line segment a-b. */
function distanceToBone(point, a, b) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const lengthSquared = dx * dx + dy * dy;
  const along = lengthSquared
    ? ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / lengthSquared
    : 0;
  const t = Math.min(1, Math.max(0, along));
  return distance(point, [a[0] + t * dx, a[1] + t * dy]);
}

const chainOf = (skeleton, finger) => finger.joints.map((joint) => skeleton[joint]);

/**
 * Hand size in the picture. The palm alone is not enough: seen from the side it looks tiny,
 * so the longest finger also sets a lower limit.
 */
function handSize(skeleton) {
  const lengths = FINGERS.map((finger) => {
    const [base, , , tip] = chainOf(skeleton, finger);
    return distance(base, tip);
  });
  return Math.max(
    distance(skeleton[WRIST], skeleton[MIDDLE_KNUCKLE]),
    distance(skeleton[INDEX_KNUCKLE], skeleton[LITTLE_KNUCKLE]),
    ...lengths,
  );
}

/** Straight, long enough not to be pointing at the camera, and leading away from the wrist. */
function fingerLooksExtended(skeleton, chain, size) {
  const wrist = skeleton[WRIST];
  return (
    straightness(chain) >= MIN_STRAIGHTNESS &&
    distance(chain[0], chain[3]) >= MIN_LENGTH * size &&
    distance(wrist, chain[3]) >= MIN_REACH * distance(wrist, chain[1])
  );
}

/** A thumb folded over the palm can be straight too, so its tip must be clear of the fingers. */
function thumbLooksExtended(skeleton, chain, size) {
  const tip = chain[3];
  const gap = Math.min(
    ...FINGERS.slice(1).flatMap((finger) => {
      const other = chainOf(skeleton, finger);
      return [0, 1, 2].map((i) => distanceToBone(tip, other[i], other[i + 1]));
    }),
  );
  return (
    straightness(chain) >= MIN_THUMB_STRAIGHTNESS &&
    distance(tip, skeleton[INDEX_KNUCKLE]) >= MIN_THUMB_CLEARANCE * size &&
    gap >= MIN_THUMB_GAP * size
  );
}

/** Ids of the fingers that look extended, thumb first. Null when there is no skeleton. */
export function extendedFingers(skeleton) {
  if (!skeleton) return null;
  const size = handSize(skeleton);
  return FINGERS.filter((finger) => {
    const chain = chainOf(skeleton, finger);
    const looksExtended = finger.id === 'thumb' ? thumbLooksExtended : fingerLooksExtended;
    return looksExtended(skeleton, chain, size);
  }).map((finger) => finger.id);
}

/**
 * Whether neighbouring extended fingers (without the thumb) fan out from each other.
 * Null when no two neighbours are extended, because there is nothing to compare.
 * Expects an aligned sample, with the index knuckle left of the little-finger knuckle: only then
 * does a positive turn from one finger to the next mean "apart" and a negative one "crossing".
 */
export function looksSpread(skeleton) {
  const extended = extendedFingers(skeleton);
  if (!extended) return null;
  const turns = [];
  for (let i = 1; i < FINGERS.length - 1; i += 1) {
    const pair = [FINGERS[i], FINGERS[i + 1]];
    if (!pair.every((finger) => extended.includes(finger.id))) continue;
    const [first, second] = pair.map((finger) => {
      const [base, , , tip] = chainOf(skeleton, finger);
      return (Math.atan2(tip[1] - base[1], tip[0] - base[0]) * 180) / Math.PI;
    });
    turns.push(((second - first + 540) % 360) - 180);
  }
  if (turns.length === 0) return null;
  return turns.reduce((sum, turn) => sum + turn, 0) / turns.length >= MIN_SPREAD_DEGREES;
}

/** Short text for a list of finger ids, such as "Index and middle". */
export function describeFingers(ids) {
  if (!ids) return 'No sample';
  if (ids.length === 0) return 'No finger';
  if (ids.length === FINGERS.length) return 'All five fingers';
  const names = FINGERS.filter(({ id }) => ids.includes(id)).map(({ name }) => name.toLowerCase());
  const last = names.pop();
  const text = names.length ? `${names.join(', ')} and ${last}` : last;
  return text[0].toUpperCase() + text.slice(1);
}
