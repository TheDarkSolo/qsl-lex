import { max } from 'd3';
import { formatNumber } from '../../lib/format.js';
import Hand from './Hand.jsx';
import { bonesPath, fitHand } from './hand.js';

function Drawing({ children }) {
  return (
    <svg viewBox="-110 -80 220 160" aria-hidden="true">
      {children}
    </svg>
  );
}

/** The four steps from a video to a number, told with one word from the data. */
export default function Method({ handshapes, example }) {
  const [topIndex] = example.shapes[0];
  const shape = handshapes[topIndex];
  const points = fitHand(shape.skeleton, 104);
  const mostHands = max(example.shapes, ([, hands]) => hands);
  return (
    <ol className="home-steps">
      <li>
        <Drawing>
          {[24, 12, 0].map((shift) => (
            <rect key={shift} className="home-frame" x={-92 + shift} y={-52 - shift} width="150" height="120" rx="4" />
          ))}
          <g transform="translate(-17 8) scale(0.85)">
            <Hand points={points} bones={0} skin={15} />
          </g>
        </Drawing>
        <h3>Video to frames</h3>
        <p>The video of a signed word is split into separate pictures.</p>
      </li>
      <li>
        <Drawing>
          <Hand points={points} bones={0} skin={15} />
          {points.map(([x, y], i) => (
            <circle key={i} className="home-joint" cx={x} cy={y} r="3.6" />
          ))}
        </Drawing>
        <h3>Frames to keypoints</h3>
        <p>MediaPipe finds 21 points on every hand it sees in a frame.</p>
      </li>
      <li>
        <Drawing>
          <path className="home-step-bones" d={bonesPath(points)} />
        </Drawing>
        <h3>Keypoints to a handshape</h3>
        <p>
          A classifier gives each hand one of {handshapes.length} handshape classes. This one is {shape.id}.
        </p>
      </li>
      <li>
        <dl className="home-counts">
          {example.shapes.map(([index, hands]) => (
            <div key={index}>
              <dt>{handshapes[index].id}</dt>
              <dd>
                <span style={{ width: `${(78 * hands) / mostHands}%` }} />
                {formatNumber(hands)}
              </dd>
            </div>
          ))}
        </dl>
        <h3>Handshapes to counts</h3>
        <p>
          Hands are counted for each word. These are the counts for “{example.word}” in {example.language.name}.
        </p>
      </li>
    </ol>
  );
}
