import { scalePow } from 'd3';
import { BONES } from '../HandGlyph.jsx';

/** The joint each landmark hangs from, so a hand can be rebuilt bone by bone. */
const PARENT = [null, 0, 1, 2, 3, 0, 5, 6, 7, 5, 9, 10, 11, 9, 13, 14, 15, 13, 17, 18, 19];
const PALM = [0, 5, 9, 13, 17];

/** Move and scale a skeleton so that its longer side equals `size`, centred on 0,0. */
export function fitHand(skeleton, size) {
  const xs = skeleton.map((p) => p[0]);
  const ys = skeleton.map((p) => p[1]);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = size / Math.max(right - left, bottom - top, 0.001);
  return skeleton.map(([x, y]) => [(x - (left + right) / 2) * scale, (y - (top + bottom) / 2) * scale]);
}

const at = ([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`;

/** One SVG path for all bones: far fewer elements than a line per bone. */
export const bonesPath = (points) => BONES.map(([a, b]) => `M${at(points[a])}L${at(points[b])}`).join('');
export const palmPath = (points) => `M${PALM.map((i) => at(points[i])).join('L')}Z`;

/**
 * A hand between two hands, `t` from 0 to 1. Bones turn and stretch instead of the joints
 * moving in straight lines, because straight lines would shrink a turning hand to a knot.
 */
export function blendHands(from, to, t) {
  const points = [];
  PARENT.forEach((parent, i) => {
    if (parent === null) {
      points.push([0, 1].map((k) => from[i][k] + (to[i][k] - from[i][k]) * t));
      return;
    }
    const [fromX, fromY] = [from[i][0] - from[parent][0], from[i][1] - from[parent][1]];
    const [toX, toY] = [to[i][0] - to[parent][0], to[i][1] - to[parent][1]];
    const start = Math.atan2(fromY, fromX);
    let turn = Math.atan2(toY, toX) - start;
    turn -= 2 * Math.PI * Math.round(turn / (2 * Math.PI));
    const length = Math.hypot(fromX, fromY) * (1 - t) + Math.hypot(toX, toY) * t;
    const angle = start + turn * t;
    points.push([points[parent][0] + Math.cos(angle) * length, points[parent][1] + Math.sin(angle) * length]);
  });
  return points;
}

/** Like fitHand, but no point is further than `radius` from the centre, so a turning hand keeps its size. */
export function fitHandInCircle(skeleton, radius) {
  const points = fitHand(skeleton, 1);
  const reach = Math.max(...points.map(([x, y]) => Math.hypot(x, y)));
  return points.map(([x, y]) => [(x * radius) / reach, (y * radius) / reach]);
}

/** How much of its square a hand fills when seen from this side: edge-on hands score near 0. */
export function openness(skeleton) {
  const points = fitHand(skeleton, 1);
  const width = Math.max(...points.map((p) => p[0])) * 2;
  const height = Math.max(...points.map((p) => p[1])) * 2;
  return width * height;
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/**
 * Place every handshape around an empty circle, the most common ones largest and nearest.
 * Each hand takes the first free spot on a spiral, so the result is always the same.
 */
export function placeHands(handshapes, { centre, stretch = 1.12, gap = 2 }) {
  const drawable = handshapes.map((shape, index) => ({ ...shape, index })).filter((shape) => shape.skeleton);
  if (!drawable.length) return { hands: [], box: [-centre, -centre, 2 * centre, 2 * centre] };
  const size = scalePow()
    .exponent(0.3)
    .domain([0, Math.max(...drawable.map((shape) => shape.records))])
    .range([24, 122]);
  const hands = [];
  for (const shape of drawable) {
    const points = fitHand(shape.skeleton, size(shape.records));
    const radius = Math.max(...points.map(([x, y]) => Math.hypot(x, y)));
    for (let step = 0; ; step += 1) {
      const distance = centre + radius + Math.sqrt(step) * 6;
      const x = Math.cos(step * GOLDEN_ANGLE) * distance * stretch;
      const y = Math.sin(step * GOLDEN_ANGLE) * distance;
      if (hands.every((other) => Math.hypot(other.x - x, other.y - y) > other.radius + radius + gap)) {
        hands.push({ index: shape.index, id: shape.id, x, y, radius, points });
        break;
      }
    }
  }
  const left = Math.min(...hands.map((h) => h.x - h.radius));
  const top = Math.min(...hands.map((h) => h.y - h.radius));
  const right = Math.max(...hands.map((h) => h.x + h.radius));
  const bottom = Math.max(...hands.map((h) => h.y + h.radius));
  return { hands, box: [left, top, right - left, bottom - top] };
}
