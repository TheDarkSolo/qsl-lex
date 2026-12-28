import { zoomIdentity } from 'd3';
import { describe, expect, it } from 'vitest';
import { buildGraph } from './graph.js';
import { drawNetwork } from './render.js';

const words = Array.from({ length: 300 }, (_, i) => [`word${i}`, 300 - i, [[0, 1]]]);
const graph = buildGraph([{ id: 'x', name: 'X', words }], [{ id: 'hub', skeleton: null }]);
const theme = {
  surface: 'white', ink: 'black', ink2: 'grey', hub: 'silver', muted: 'muted',
  series: ['blue', 'orange', 'green'],
};

/** Records what is drawn; every character is 7 px wide. */
function fakeContext() {
  const drawn = { dots: {}, texts: [] };
  const ctx = {
    fillRect() {
      drawn.dots[ctx.fillStyle] = (drawn.dots[ctx.fillStyle] ?? 0) + 1;
    },
    fillText: (text, x, y) => drawn.texts.push({ text, x, y }),
    measureText: (text) => ({ width: 7 * text.length }),
  };
  for (const name of ['setTransform', 'clearRect', 'beginPath', 'moveTo', 'lineTo', 'arc', 'stroke', 'fill', 'strokeText']) {
    ctx[name] = () => {};
  }
  return { ctx, drawn };
}

function draw(zoom, selection = {}, network = graph) {
  const { ctx, drawn } = fakeContext();
  const hub = network.hubs[0];
  const transform = zoomIdentity.translate(400, 300).scale(zoom).translate(-hub.x, -hub.y);
  const view = { width: 800, height: 600, ratio: 1, transform };
  drawNetwork(ctx, network, view, theme, { word: null, hub: null, active: null, links: [], ...selection }, null);
  return drawn;
}

describe('drawNetwork', () => {
  it('draws every word but no word labels when zoomed out', () => {
    const { dots, texts } = draw(0.5);
    expect(dots).toEqual({ blue: 300 });
    expect(texts.map((each) => each.text)).toEqual(['hub']);
  });

  it('fades the words outside the selection', () => {
    const active = new Uint8Array(300);
    active[0] = 1;
    expect(draw(0.5, { active }).dots).toEqual({ muted: 299, blue: 1 });
  });

  it('draws offensive words as dots without a label', () => {
    const language = { id: 'y', name: 'Y', words: [['shit', 9, [[0, 9]]], ['lamp', 5, [[0, 5]]]] };
    const { dots, texts } = draw(5, {}, buildGraph([language], [{ id: 'hub', skeleton: null }]));
    expect(dots).toEqual({});
    expect(texts.map((each) => each.text).sort()).toEqual(['hub', 'lamp']);
  });

  it('shows word labels that do not overlap when zoomed in', () => {
    const labels = draw(5).texts.filter((each) => each.text !== 'hub');
    expect(labels.length).toBeGreaterThan(20);
    labels.forEach((a, i) => {
      for (const b of labels.slice(i + 1)) {
        const apartX = Math.abs(a.x - b.x) >= (7 * (a.text.length + b.text.length)) / 2;
        expect(apartX || Math.abs(a.y - b.y) >= 15).toBe(true);
      }
    });
  });
});
