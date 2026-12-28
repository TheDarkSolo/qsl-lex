import { useMemo, useState } from 'react';
import { max, packEnclose, packSiblings, scaleSqrt } from 'd3';
import { Link } from 'react-router-dom';
import { formatNumber, formatPercent } from '../../lib/format.js';
import { useHandshapePath } from '../../lib/links.js';
import { bonesPath, fitHand } from './hand.js';
import { usePagePath } from './usePagePath.js';

const TOP_COUNT = 5;
const GAP = 3;
/** Below these radii a hand, and then a name, would be too small to read. */
const HAND_RADIUS = 26;
const NAME_RADIUS = 40;
/** Names in smaller circles are left out on phones, where the whole chart shrinks. */
const PHONE_NAME_RADIUS = 76;

function packClasses(handshapes) {
  const radius = scaleSqrt([0, max(handshapes, (shape) => shape.records)], [0, 100]);
  const circles = packSiblings(handshapes.map((shape) => ({ shape, r: radius(shape.records) + GAP })));
  const { x, y, r } = packEnclose(circles);
  return { circles, box: [x - r, y - r, 2 * r, 2 * r].map(Math.round).join(' ') };
}

/** All handshape classes as circles sized by the number of hands, with the first five as a list. */
export default function PopularClasses({ handshapes, total }) {
  const pagePath = usePagePath();
  const handshapePath = useHandshapePath();
  const { circles, box } = useMemo(() => packClasses(handshapes), [handshapes]);
  const [activeId, setActiveId] = useState(null);
  const top = handshapes.toSorted((a, b) => b.records - a.records).slice(0, TOP_COUNT);
  const shown = handshapes.find((shape) => shape.id === activeId);

  return (
    <section className="home-inner home-section home-popular">
      <div className="home-popular-text">
        <h2>Most popular classes</h2>
        <p>
          Every circle is one handshape class. The larger the circle, the more hands in the data have that shape, all
          languages together.
        </p>
        <ol>
          {top.map((shape) => (
            <li key={shape.id}>
              <Link
                to={handshapePath(shape.id)}
                data-active={shape.id === activeId}
                onPointerEnter={() => setActiveId(shape.id)}
                onPointerLeave={() => setActiveId(null)}
                onFocus={() => setActiveId(shape.id)}
                onBlur={() => setActiveId(null)}
              >
                <strong>{shape.id}</strong>
                <span className="home-popular-bar">
                  <span style={{ width: `${(100 * shape.records) / top[0].records}%` }} />
                </span>
                <span>{formatPercent((100 * shape.records) / total)}</span>
              </Link>
            </li>
          ))}
        </ol>
        <p>
          <Link to={pagePath('/bubbles')}>Compare the bubbles of up to three languages</Link>
        </p>
      </div>

      <div className="home-popular-chart">
        {/* The list and the bubble chart page give the same facts to the keyboard and to a screen reader. */}
        <svg viewBox={box} aria-hidden="true" onPointerLeave={() => setActiveId(null)}>
          {circles.map(({ shape, x, y, r }) => (
            <Link
              key={shape.id}
              to={handshapePath(shape.id)}
              tabIndex={-1}
              className={shape.id === activeId ? 'home-class is-active' : 'home-class'}
              transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
              onPointerEnter={() => setActiveId(shape.id)}
            >
              <circle r={(r - GAP).toFixed(1)} />
              {shape.skeleton && r > HAND_RADIUS && (
                <path
                  d={bonesPath(fitHand(shape.skeleton, r * (r > NAME_RADIUS ? 0.95 : 1.1)))}
                  transform={r > NAME_RADIUS ? `translate(0 ${(-r * 0.16).toFixed(1)})` : undefined}
                  strokeWidth={Math.max(1.6, r * 0.035)}
                />
              )}
              {r > NAME_RADIUS && (
                <text className={r < PHONE_NAME_RADIUS ? 'is-small' : undefined} y={(r * 0.68).toFixed(1)} fontSize={(r * 0.25).toFixed(1)}>
                  {shape.id}
                </text>
              )}
            </Link>
          ))}
        </svg>
        <p>
          {shown ? (
            <>
              <strong>{shown.id}</strong> {formatNumber(shown.records)} hands in {shown.languages} language sets
            </>
          ) : (
            'Point at a circle to see its numbers.'
          )}
        </p>
      </div>
    </section>
  );
}
