import { BONES } from '../HandGlyph.jsx';
import { MAX_LANGUAGES, slotToken } from '../../lib/selection.js';
import { showUnprompted } from '../../lib/unprompted.js';
import { DOT_RADIUS } from './layout.js';

const TOKENS = {
  surface: '--surface', ink: '--ink', ink2: '--ink-2', line: '--line', hub: '--surface-2',
  muted: '--muted-mark',
};
const BODY_FONT = '12px Inter, "Segoe UI", system-ui, sans-serif';
const HUB_FONT = '600 13px Inter, "Segoe UI", system-ui, sans-serif';
const LINE_HEIGHT = 15;
/** Below this zoom a word label would cover several other words. */
const LABEL_ZOOM = 2.4;
const MAX_WORD_LABELS = 320;
/** Names of smaller clusters would be larger than the clusters themselves. */
const NAMED_CLUSTER = 11;
const GLYPH_MIN_RADIUS = 25;

/** Canvas cannot use CSS variables, so the tokens are read from the page. */
export function readTheme(element) {
  const style = getComputedStyle(element);
  const read = (token) => style.getPropertyValue(token).trim();
  const theme = Object.fromEntries(Object.entries(TOKENS).map(([key, token]) => [key, read(token)]));
  // By position in the selection, like slotColor(), so dots match the chips and the panel.
  return { ...theme, series: Array.from({ length: MAX_LANGUAGES }, (_, position) => read(slotToken(position))) };
}

/** Radius of a word on screen: grows with zoom, but stays visible and never gets clumsy. */
export const dotRadius = (zoom) => Math.min(9, Math.max(1, DOT_RADIUS * zoom));

/**
 * Draw one frame. `view` is { width, height, ratio, transform }, `selection` is
 * { word, hub, active, links } and `hover` is a word, a hub or null.
 */
export function drawNetwork(ctx, graph, view, theme, selection, hover) {
  const { width, height, ratio, transform } = view;
  const { k } = transform;
  const project = (node) => [transform.applyX(node.x), transform.applyY(node.y)];
  const inView = (x, y, r) => x + r > 0 && x - r < width && y + r > 0 && y - r < height;
  const visible = graph.hubs.filter((hub) => inView(...project(hub), hub.cluster * k + 9));

  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);

  // The links of the whole network stay visible behind a selection, but only just.
  drawLinks(ctx, graph.ties, project, theme.ink2, selection.active ? 0.14 : 0.45, width < 720 ? 1.2 : 2.5);
  drawLinks(ctx, selection.links, project, theme.ink2, 0.6, 5);
  if (selection.active) drawDots(ctx, visible, view, [theme.muted, theme.muted, theme.muted], selection.active, 0);
  drawDots(ctx, visible, view, theme.series, selection.active, 1);

  const linked = new Set(selection.links.map((link) => link.to));
  const taken = [];
  const outside = [];
  for (const hub of visible) {
    const [x, y] = project(hub);
    const r = hub.radius * k;
    const strong = hub === selection.hub || hub === hover || (selection.word && linked.has(hub));
    drawHub(ctx, hub, x, y, r, strong, theme);
    taken.push([x - r, y - r, x + r, y + r]);
    if (!hubLabelInside(ctx, hub, x, y, r, theme)) outside.push([hub, x, y, strong]);
  }

  for (const node of [selection.word, hover]) {
    if (!node?.name) continue;
    const [x, y] = project(node);
    ring(ctx, x, y, dotRadius(k), theme);
    label(ctx, taken, node.name, x, y + dotRadius(k) + 4, HUB_FONT, theme, true);
  }
  // Emphasised hubs come first, so they are the ones that keep a label when space is short.
  outside.sort((a, b) => b[3] - a[3] || b[0].cluster - a[0].cluster);
  const names = outside.filter(([hub, , , strong]) => strong || hub.cluster * k >= NAMED_CLUSTER);
  for (const [hub, x, y, strong] of names) {
    label(ctx, taken, hub.id, x, y + hub.cluster * k + 3, HUB_FONT, theme, strong);
  }
  if (k >= LABEL_ZOOM) drawWordLabels(ctx, visible, view, theme, selection, taken);
}

function drawLinks(ctx, links, project, colour, opacity, thickest) {
  ctx.strokeStyle = colour;
  ctx.globalAlpha = opacity;
  for (const { from, to, weight } of links) {
    ctx.lineWidth = 0.6 + thickest * weight;
    ctx.beginPath();
    ctx.moveTo(...project(from));
    ctx.lineTo(...project(to));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawDots(ctx, hubs, { width, height, transform }, colours, active, wanted) {
  const { k } = transform;
  const r = dotRadius(k);
  // Up to 25,000 dots are on screen when zoomed out. At that size a square looks the same
  // as a circle and is much cheaper.
  const square = r < 1.6;
  const side = 2 * r;
  colours.forEach((colour, slot) => {
    ctx.fillStyle = colour;
    for (const hub of hubs) {
      const words = hub.slots[slot];
      if (!words?.length) continue;
      if (!square) ctx.beginPath();
      for (const word of words) {
        if (active && active[word.id] !== wanted) continue;
        const x = word.x * k + transform.x;
        const y = word.y * k + transform.y;
        if (x < -r || y < -r || x > width + r || y > height + r) continue;
        if (square) {
          ctx.fillRect(x - r, y - r, side, side);
        } else {
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, 2 * Math.PI);
        }
      }
      if (!square) ctx.fill();
    }
  });
}

function drawHub(ctx, hub, x, y, r, strong, theme) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(r, 2), 0, 2 * Math.PI);
  ctx.fillStyle = theme.hub;
  ctx.fill();
  ctx.lineWidth = strong ? 3 : 1.25;
  ctx.strokeStyle = strong ? theme.ink : theme.ink2;
  ctx.stroke();
  if (r >= GLYPH_MIN_RADIUS && hub.skeleton) drawSkeleton(ctx, hub.skeleton, x, y - r * 0.22, r * 1.05, theme.ink);
}

function drawSkeleton(ctx, skeleton, cx, cy, size, colour) {
  const xs = skeleton.map((point) => point[0]);
  const ys = skeleton.map((point) => point[1]);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = size / Math.max(right - left, bottom - top, 0.001);
  const px = (i) => cx + (xs[i] - (left + right) / 2) * scale;
  const py = (i) => cy + (ys[i] - (top + bottom) / 2) * scale;
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(1, size / 34);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [a, b] of BONES) {
    ctx.moveTo(px(a), py(a));
    ctx.lineTo(px(b), py(b));
  }
  ctx.stroke();
}

/** Write the class name in the hub when it fits; false means it needs a label outside. */
function hubLabelInside(ctx, hub, x, y, r, theme) {
  ctx.font = HUB_FONT;
  if (ctx.measureText(hub.id).width + 6 > 2 * r * 0.95) return false;
  const glyph = r >= GLYPH_MIN_RADIUS && hub.skeleton;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = theme.ink;
  ctx.fillText(hub.id, x, glyph ? y + r * 0.62 : y);
  return true;
}

function ring(ctx, x, y, r, theme) {
  ctx.beginPath();
  ctx.arc(x, y, r + 3, 0, 2 * Math.PI);
  ctx.lineWidth = 2;
  ctx.strokeStyle = theme.ink;
  ctx.stroke();
}

/** Text centred under (x, y), unless it would cover something. `force` skips that check. */
function label(ctx, taken, text, x, y, font, theme, force) {
  ctx.font = font;
  const half = ctx.measureText(text).width / 2 + 3;
  const box = [x - half, y, x + half, y + LINE_HEIGHT];
  const free = taken.every(([l, t, r, b]) => box[2] <= l || box[0] >= r || box[3] <= t || box[1] >= b);
  if (!free && !force) return false;
  taken.push(box);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  // The outline keeps the text readable on top of dots.
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = theme.surface;
  ctx.strokeText(text, x, y + 1);
  ctx.fillStyle = theme.ink;
  ctx.fillText(text, x, y + 1);
  return true;
}

function drawWordLabels(ctx, hubs, { width, height, transform }, theme, { active }, taken) {
  const below = dotRadius(transform.k) + 2;
  let left = MAX_WORD_LABELS;
  // Selected words are labelled before the rest.
  for (const wanted of active ? [1, 0] : [undefined]) {
    for (const hub of hubs) {
      for (const words of hub.slots) {
        for (const word of words) {
          if ((active && active[word.id] !== wanted) || !showUnprompted(word.name)) continue;
          const x = transform.applyX(word.x);
          const y = transform.applyY(word.y);
          if (x < 0 || y < 0 || x > width || y > height) continue;
          if (label(ctx, taken, word.name, x, y + below, BODY_FONT, theme, false)) left -= 1;
          if (!left) return;
        }
      }
    }
  }
}
