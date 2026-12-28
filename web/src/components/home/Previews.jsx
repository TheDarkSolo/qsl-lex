import { useMemo } from 'react';
import {
  extent, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, max, mean, scaleBand, scaleLinear,
} from 'd3';
import { handshapeRows } from '../../lib/counts.js';
import { seriesColor } from '../../lib/selection.js';
import Hand from './Hand.jsx';
import { fitHand } from './hand.js';

/* Small drawings of real data. Each one is decorative: the caption next to it says what it shows. */

function Drawing({ width, height, children, ...rest }) {
  return (
    <svg className="home-drawing" viewBox={`0 0 ${width} ${height}`} aria-hidden="true" {...rest}>
      {children}
    </svg>
  );
}

export function BarsPreview({ languages, handshapes, count = 12 }) {
  const [width, height] = [720, 300];
  const rows = handshapeRows(languages, handshapes).slice(0, count);
  const x = scaleBand(rows.map((row) => row.id), [30, width - 30]).paddingInner(0.35);
  const y = scaleLinear([0, max(rows, (row) => max(row.values, (v) => v.share))], [0, height - 50]);
  const bar = (x.bandwidth() - 2) / 2;
  return (
    <Drawing width={width} height={height}>
      {rows.map((row) =>
        row.values.map(({ languageId, share }, slot) => (
          <rect
            key={`${row.id}-${languageId}`}
            x={x(row.id) + slot * (bar + 2)}
            y={height - 25 - y(share)}
            width={bar}
            height={y(share)}
            rx="3"
            fill={seriesColor(slot)}
          />
        )),
      )}
      <line x1="30" x2={width - 30} y1={height - 24.5} y2={height - 24.5} stroke="var(--muted-mark)" />
    </Drawing>
  );
}

export const NETWORK_WORDS = 90;

export function NetworkPreview({ language }) {
  const [width, height] = [720, 380];
  const { nodes, links } = useMemo(() => {
    const words = language.words.toSorted((a, b) => b[1] - a[1]).slice(0, NETWORK_WORDS);
    const hubs = [...new Set(words.flatMap(([, , shapes]) => shapes.slice(0, 2).map(([index]) => index)))];
    const graphLinks = words.flatMap(([word, , shapes]) =>
      shapes.slice(0, 2).map(([index]) => ({ source: `w:${word}`, target: `h:${index}` })),
    );
    const graphNodes = [
      ...hubs.map((index) => {
        const degree = graphLinks.filter((link) => link.target === `h:${index}`).length;
        return { id: `h:${index}`, hub: true, r: 5 + 2.4 * Math.sqrt(degree) };
      }),
      ...words.map(([word]) => ({ id: `w:${word}`, hub: false, r: 4 })),
    ];
    forceSimulation(graphNodes)
      .force('link', forceLink(graphLinks).id((node) => node.id).distance(26).strength(0.5))
      .force('charge', forceManyBody().strength(-46))
      .force('collide', forceCollide((node) => node.r + 2))
      .force('x', forceX().strength(0.045))
      .force('y', forceY().strength(0.12))
      .stop()
      .tick(260);
    return { nodes: graphNodes, links: graphLinks };
  }, [language]);
  const [left, right] = extent(nodes, (node) => node.x);
  const [top, bottom] = extent(nodes, (node) => node.y);
  const scale = Math.min((width - 50) / (right - left), (height - 50) / (bottom - top));
  const x = (node) => width / 2 + (node.x - (left + right) / 2) * scale;
  const y = (node) => height / 2 + (node.y - (top + bottom) / 2) * scale;
  return (
    <Drawing width={width} height={height}>
      {links.map((link) => (
        <line
          key={`${link.source.id}-${link.target.id}`}
          x1={x(link.source)} y1={y(link.source)} x2={x(link.target)} y2={y(link.target)}
          stroke="var(--muted-mark)"
        />
      ))}
      {nodes.map((node) => (
        <circle key={node.id} cx={x(node)} cy={y(node)} r={node.r} fill={node.hub ? 'var(--ink)' : 'var(--series-1)'} />
      ))}
    </Drawing>
  );
}

export function SimilarityPreview({ similarity }) {
  const cells = useMemo(() => {
    const { matrix } = similarity;
    // Alike languages first, so the picture reads as a gradient and not as noise.
    const order = matrix.map((_, i) => i).toSorted((a, b) => mean(matrix[b]) - mean(matrix[a]));
    const pairs = order.flatMap((row, i) => order.slice(0, i).map((column, j) => ({ i, j, value: matrix[row][column] })));
    const strength = scaleLinear(extent(pairs, (pair) => pair.value), [0, 100]);
    return pairs.map((pair) => ({ ...pair, strength: strength(pair.value) }));
  }, [similarity]);
  const step = 340 / similarity.languages.length;
  return (
    <Drawing width={520} height={380}>
      <g transform="translate(90 20)">
        {cells.map(({ i, j, strength }) => (
          <rect
            key={`${i}-${j}`}
            x={j * step} y={i * step} width={step - 1} height={step - 1}
            style={{ fill: `color-mix(in oklab, var(--seq-high) ${strength.toFixed(0)}%, var(--seq-low))` }}
          />
        ))}
      </g>
    </Drawing>
  );
}

export function HandshapesPreview({ handshapes }) {
  const shapes = handshapes.filter((shape) => shape.skeleton).slice(0, 24);
  return (
    <div className="home-strip" aria-hidden="true">
      {shapes.map((shape) => (
        <svg key={shape.id} viewBox="-50 -50 100 100">
          <Hand points={fitHand(shape.skeleton, 78)} />
        </svg>
      ))}
    </div>
  );
}

export function WordPreview({ entries, handshapes }) {
  return (
    <ul className="home-word">
      {entries.map(({ language, shapes }) => (
        <li key={language.id}>
          <svg viewBox="-60 -56 120 112" aria-hidden="true">
            <Hand points={fitHand(handshapes[shapes[0][0]].skeleton, 88)} />
          </svg>
          <span>{language.name}</span>
        </li>
      ))}
    </ul>
  );
}
