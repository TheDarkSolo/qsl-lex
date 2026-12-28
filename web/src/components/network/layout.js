import { forceLink, forceManyBody, forceSimulation, forceX, forceY } from 'd3';

export const DOT_RADIUS = 2.6;
/** Every word takes the same area, so the size of a cluster can be compared by eye. */
const DOT_SPACING = 4.6;
const HUB_GAP = 5;
const CLUSTER_GAP = 7;
const PARTNERS = 6;
const TICKS = 300;
const PACKING_ROUNDS = 200;
const MAX_ROUNDS = 1000;
/** Share of the rectangle covered by clusters. Higher values leave no room to separate them. */
const FILL = 0.62;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const TURN = 2 * Math.PI;

/** The area of a hub is proportional to the number of words that use the handshape. */
export const hubRadius = (used) => Math.max(6, 0.85 * Math.sqrt(used));

/** Radius of a hub together with `count` words packed around it. */
export const clusterRadius = (radius, count) =>
  count === 0 ? radius : Math.sqrt((radius + HUB_GAP) ** 2 + DOT_SPACING ** 2 * count) + DOT_RADIUS;

/**
 * Offsets for the words of one hub: a sunflower spiral around the hub, cut into one
 * sector per language. `counts` holds the number of words per slot. Returns one array per
 * slot, nearest place first.
 */
export function sectorOffsets(radius, counts) {
  const total = counts.reduce((sum, count) => sum + count, 0);
  const places = Array.from({ length: total }, (_, i) => ({
    distance: Math.sqrt((radius + HUB_GAP) ** 2 + DOT_SPACING ** 2 * (i + 0.5)),
    angle: (i * GOLDEN_ANGLE) % TURN,
  }));
  if (counts.filter(Boolean).length > 1) places.sort((a, b) => a.angle - b.angle);
  let start = 0;
  return counts.map((count) => {
    const sector = places.slice(start, start + count).sort((a, b) => a.distance - b.distance);
    start += count;
    // Angle 0 points up, so the first language always starts at twelve o'clock.
    return sector.map(({ distance, angle }) => [
      distance * Math.sin(angle),
      -distance * Math.cos(angle),
    ]);
  });
}

/**
 * One round of pushing overlapping clusters apart; true when nothing had to move.
 * A plain loop over all pairs: there are at most 83 hubs, and with radii this uneven it is
 * many times faster than d3.forceCollide.
 */
function pushApart(nodes) {
  let settled = true;
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const [a, b] = [nodes[i], nodes[j]];
      const reach = a.size + b.size;
      const dx = b.x - a.x || 0.01;
      const dy = b.y - a.y;
      const squared = dx * dx + dy * dy;
      if (squared >= (reach - 0.01) ** 2) continue;
      settled = false;
      const distance = Math.sqrt(squared);
      const push = (reach - distance) / distance / reach;
      // The larger cluster moves less, which keeps the overall picture still.
      a.x -= dx * push * b.size;
      a.y -= dy * push * b.size;
      b.x += dx * push * a.size;
      b.y += dy * push * a.size;
    }
  }
  return settled;
}

/**
 * The strongest partners of each hub, as { source, target, strength, rank }; rank 0 is the
 * strongest partner of `source`.
 *
 * Two common handshapes share many words by chance alone, and links based on the plain count
 * would tie everything to the largest hub. So the strength is the number of shared words
 * above what the sizes of the two hubs predict: (shared - expected) / sqrt(expected).
 */
export function partnerLinks(used, shared, total) {
  return used.flatMap((count, source) => {
    const partners = [];
    used.forEach((other, target) => {
      if (target === source) return;
      const expected = (count * other) / total;
      const strength = (shared(source, target) - expected) / Math.sqrt(expected);
      if (strength > 0) partners.push({ source, target, strength });
    });
    partners.sort((a, b) => b.strength - a.strength || a.target - b.target);
    return partners.slice(0, PARTNERS).map((link, rank) => ({ ...link, rank, top: partners[0].strength }));
  });
}

/**
 * Place the hubs so that handshapes that go together in words end up close together.
 * `radii` are cluster radii, `partners` comes from partnerLinks and `aspect` is the width of
 * the picture divided by its height.
 *
 * Only hubs are simulated, for a fixed number of ticks, and d3-force uses a fixed random
 * seed, so the same data always gives the same picture.
 */
export function placeHubs(radii, partners, aspect) {
  const nodes = radii.map((radius) => ({ size: radius + CLUSTER_GAP / 2 }));
  const area = nodes.reduce((sum, { size }) => sum + size * size, 0);
  forceSimulation(nodes)
    .force('link', forceLink(partners.map((link) => ({ ...link })))
      .distance(({ source, target }) => source.size + target.size)
      .strength(({ strength, top }) => (0.3 * strength) / top))
    .force('charge', forceManyBody().strength(-area / nodes.length))
    .force('x', forceX().strength(0.07))
    .force('y', forceY().strength(0.07))
    .stop()
    .tick(TICKS);

  // Overlaps are ignored above, so that hubs can pass each other. Now press the clusters into
  // a rectangle that has the shape of the frame, and keep them apart meanwhile.
  const target = Math.sqrt((Math.PI * area) / FILL / aspect) / 2;
  const reach = (pick) => Math.max(...nodes.map((node) => Math.abs(node[pick]) + node.size));
  const start = [reach('x'), reach('y')];
  const press = (halfWidth, halfHeight) => {
    for (const node of nodes) {
      const [x, y] = [Math.max(0, halfWidth - node.size), Math.max(0, halfHeight - node.size)];
      node.x = Math.min(x, Math.max(-x, node.x));
      node.y = Math.min(y, Math.max(-y, node.y));
    }
  };
  let previous = start;
  for (let round = 1; round <= PACKING_ROUNDS; round += 1) {
    const t = round / PACKING_ROUNDS;
    const box = [start[0] + (target * aspect - start[0]) * t, start[1] + (target - start[1]) * t];
    for (const node of nodes) {
      node.x *= box[0] / previous[0];
      node.y *= box[1] / previous[1];
    }
    previous = box;
    pushApart(nodes);
    press(...box);
  }
  // When the rectangle is too tight, let it grow slowly until nothing overlaps.
  for (let round = 0; round < MAX_ROUNDS && !pushApart(nodes); round += 1) {
    const grow = 1 + round / MAX_ROUNDS;
    press(target * aspect * grow, target * grow);
  }
  return nodes.map(({ x, y }) => [x, y]);
}
