import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { easeCubicInOut } from 'd3';
import { Link } from 'react-router-dom';
import { formatNumber } from '../../lib/format.js';
import { useHandshapePath } from '../../lib/links.js';
import Hand from './Hand.jsx';
import { blendHands, fitHandInCircle, openness, placeHands } from './hand.js';

const CENTRE = 182;
const HOLD_MS = 2600;
const MORPH_MS = 1400;

const motionQuery = () => window.matchMedia?.('(prefers-reduced-motion: reduce)');
const subscribeToMotion = (notify) => {
  const query = motionQuery();
  query?.addEventListener('change', notify);
  return () => query?.removeEventListener('change', notify);
};
const useReducedMotion = () => useSyncExternalStore(subscribeToMotion, () => motionQuery()?.matches ?? false);

function MorphingHand({ skeleton, radius, duration }) {
  const [shown, setShown] = useState(skeleton);
  const latest = useRef(skeleton);

  useEffect(() => {
    const from = latest.current;
    let frame;
    let start;
    const step = (now) => {
      start ??= now;
      const t = duration ? Math.min((now - start) / duration, 1) : 1;
      latest.current = t === 1 ? skeleton : blendHands(from, skeleton, easeCubicInOut(t));
      setShown(latest.current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    if (from !== skeleton) frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [skeleton, duration]);

  const points = fitHandInCircle(shown, radius);
  return (
    <g className="home-big-hand">
      <Hand points={points} bones={6} skin={46} />
      {points.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i === 0 ? 7 : 5} />
      ))}
    </g>
  );
}

/**
 * Every handshape that has a sample, larger when it is more common, around one large hand.
 * The large hand walks through handshapes found in every language set; pointing at a small hand shows it.
 */
export default function HandField({ handshapes }) {
  const handshapePath = useHandshapePath();
  const field = useMemo(() => placeHands(handshapes, { centre: CENTRE }), [handshapes]);
  const tour = useMemo(() => {
    const most = Math.max(...handshapes.map((shape) => shape.languages));
    const shapes = field.hands.map((hand) => handshapes[hand.index]);
    const open = shapes.filter((shape) => shape.languages === most && openness(shape.skeleton) > 0.57);
    return (open.length ? open : shapes).map((shape) => handshapes.indexOf(shape));
  }, [field, handshapes]);

  const reducedMotion = useReducedMotion();
  const [current, setCurrent] = useState(tour[0]);
  const [playing, setPlaying] = useState(true);
  const [pointed, setPointed] = useState(false);
  const moving = playing && !reducedMotion && !pointed && tour.length > 1;

  useEffect(() => {
    if (!moving) return undefined;
    const timer = setTimeout(
      () => setCurrent(tour[(tour.indexOf(current) + 1) % tour.length]),
      MORPH_MS + HOLD_MS,
    );
    return () => clearTimeout(timer);
  }, [moving, current, tour]);

  if (!tour.length) return null;
  const shape = handshapes[current];

  return (
    <figure className="home-field">
      <svg
        viewBox={field.box.map(Math.round).join(' ')}
        role="img"
        aria-label={`${field.hands.length} handshapes drawn from the data. The larger the hand, the more often it appears.`}
        onPointerLeave={() => setPointed(false)}
      >
        {field.hands.map((hand) => (
          <g
            key={hand.id}
            className={hand.index === current ? 'home-small-hand is-current' : 'home-small-hand'}
            transform={`translate(${hand.x.toFixed(1)} ${hand.y.toFixed(1)})`}
            onPointerEnter={() => {
              setPointed(true);
              setCurrent(hand.index);
            }}
          >
            <circle r={hand.radius + 2} />
            <Hand points={hand.points} bones={1.5} skin={hand.radius * 0.2} />
          </g>
        ))}
        <MorphingHand skeleton={shape.skeleton} radius={CENTRE - 30} duration={reducedMotion ? 0 : pointed ? 350 : MORPH_MS} />
      </svg>
      <figcaption>
        <p>
          <Link to={handshapePath(shape.id)}>Handshape {shape.id}</Link>
          <span>
            {formatNumber(shape.records)} hands in {shape.languages} language sets
          </span>
        </p>
        {!reducedMotion && tour.length > 1 && (
          <button type="button" onClick={() => setPlaying(!playing)}>
            {playing ? 'Pause' : 'Play'}
          </button>
        )}
      </figcaption>
    </figure>
  );
}
