import { BONES } from '../HandGlyph.jsx';
import { FINGERS } from '../../lib/fingers.js';

const WIDTH = 170;
const HEIGHT = 112;
const HAND = 88;
const LABEL_GAP = 10;

/** Move labels apart so that none are closer than LABEL_GAP, keeping them inside the picture. */
function stack(labels) {
  const sorted = [...labels].sort((a, b) => a.tip[1] - b.tip[1]);
  sorted.forEach((label, i) => {
    label.y = Math.max(label.tip[1], i ? sorted[i - 1].y + LABEL_GAP : LABEL_GAP);
  });
  for (let i = sorted.length - 1; i >= 0; i -= 1) {
    const limit = i === sorted.length - 1 ? HEIGHT - 6 : sorted[i + 1].y - LABEL_GAP;
    sorted[i].y = Math.min(sorted[i].y, limit);
  }
  return sorted;
}

/** Large skeleton with a name on every finger; fingers that look extended are drawn thicker. */
export default function LabelledHand({ skeleton, extended, title }) {
  const xs = skeleton.map(([x]) => x);
  const ys = skeleton.map(([, y]) => y);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const width = Math.max(...xs) - left;
  const height = Math.max(...ys) - top;
  const scale = HAND / Math.max(width, height, 0.001);
  const points = skeleton.map(([x, y]) => [
    WIDTH / 2 + (x - left - width / 2) * scale,
    HEIGHT / 2 + (y - top - height / 2) * scale,
  ]);

  // Names stand in two columns beside the hand: on the fingertips they would overlap in a fist.
  const byX = FINGERS.map(({ id, name, joints }) => ({ id, name, tip: points[joints[3]] })).sort(
    (a, b) => a.tip[0] - b.tip[0],
  );
  const middle = WIDTH / 2;
  const leftSide = byX.filter(({ tip }, i) => (tip[0] === middle ? i < 3 : tip[0] < middle));
  const rightSide = byX.filter((label) => !leftSide.includes(label));
  const columns = [
    { labels: stack(leftSide), x: 32, anchor: 'end', lineX: 34 },
    { labels: stack(rightSide), x: WIDTH - 32, anchor: 'start', lineX: WIDTH - 34 },
  ];

  const fingerOf = (point) => FINGERS.find(({ joints }) => joints.slice(1).includes(point))?.id;

  return (
    <svg className="handshapes-hand" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={title}>
      {columns.flatMap(({ labels, x, anchor, lineX }) =>
        labels.map(({ id, name, tip, y }) => (
          <g key={id}>
            <line className="handshapes-leader" x1={lineX} y1={y} x2={tip[0]} y2={tip[1]} />
            <text
              className={extended.includes(id) ? 'handshapes-label is-extended' : 'handshapes-label'}
              x={x}
              y={y}
              dy="0.35em"
              textAnchor={anchor}
            >
              {name}
            </text>
          </g>
        )),
      )}
      {BONES.map(([a, b]) => (
        <line
          key={`${a}-${b}`}
          className={extended.includes(fingerOf(b)) ? 'handshapes-bone is-extended' : 'handshapes-bone'}
          x1={points[a][0]}
          y1={points[a][1]}
          x2={points[b][0]}
          y2={points[b][1]}
        />
      ))}
      {points.map(([x, y], i) => (
        <circle key={i} className="handshapes-joint" cx={x} cy={y} r={i === 0 ? 3 : 1.7} />
      ))}
    </svg>
  );
}
