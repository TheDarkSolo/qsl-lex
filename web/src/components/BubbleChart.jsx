import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { hierarchy, pack } from 'd3';
import HandGlyph from './HandGlyph.jsx';
import { formatNumber, formatPercent, formatWords } from '../lib/format.js';
import { useHandshapePath } from '../lib/links.js';

const TOP_COUNT = 5;
const KEY_SHARES = [1, 5, 10];
const GLYPH_MIN_RADIUS = 30;
const LABEL_MIN_RADIUS = 10;
const MIN_FONT = 12;
const TOOLTIP_WIDTH = 250;
/** How close, in pixels, the pointer has to be to pick a circle too small to hit. */
const REACH = 6;

/**
 * Pack one group of circles per language into squares of `size` pixels.
 * All groups share one radius scale, r = scale * sqrt(share), set by the group that needs
 * the most room, so equal areas mean equal shares in every chart.
 */
export function packBubbles(rows, languageCount, size) {
  const groups = Array.from({ length: languageCount }, (_, slot) => {
    const children = rows
      .filter((row) => row.values[slot].words > 0)
      .map((row) => ({ id: row.id, index: row.index, ...row.values[slot] }))
      .sort((a, b) => b.share - a.share || a.index - b.index)
      .map((bubble, rank) => ({ ...bubble, rank }));
    if (!children.length) return { radius: 0, leaves: [] };
    const root = pack()
      .radius((node) => Math.sqrt(node.data.share))
      .padding(0.15)(hierarchy({ children }).sum((d) => d.share ?? 0));
    const leaves = root.leaves().map(({ data, x, y, r }) => ({
      ...data,
      x: x - root.x,
      y: y - root.y,
      r,
    }));
    return { radius: root.r, leaves };
  });
  const largest = Math.max(...groups.map((group) => group.radius), 0);
  const scale = largest ? Math.max(size / 2 - 3, 0) / largest : 0;
  return {
    scale,
    charts: groups.map(({ leaves }) =>
      leaves.map((leaf) => ({
        ...leaf,
        x: size / 2 + leaf.x * scale,
        y: size / 2 + leaf.y * scale,
        r: leaf.r * scale,
      })),
    ),
  };
}

/** The circle under the pointer, or the closest one within REACH. */
export function bubbleAt(bubbles, x, y) {
  let best = null;
  let bestDistance = REACH;
  for (const bubble of bubbles) {
    const distance = Math.hypot(bubble.x - x, bubble.y - y) - bubble.r;
    if (distance < bestDistance) {
      best = bubble;
      bestDistance = distance;
    }
  }
  return best;
}

function BubbleLabel({ id, r, skeleton }) {
  if (r >= GLYPH_MIN_RADIUS) {
    const glyph = r * 1.05;
    return (
      <>
        {skeleton && (
          <g
            className="bubbles-glyph"
            style={{
              transform: `translate(${-glyph / 2}px, ${-r * 0.2 - glyph / 2}px) scale(${glyph / 100})`,
            }}
          >
            <HandGlyph skeleton={skeleton} size={100} />
          </g>
        )}
        <text
          dy="0.35em"
          fontSize={Math.min(20, Math.max(12, r * 0.24))}
          style={{ transform: `translateY(${skeleton ? r * 0.58 : 0}px)` }}
        >
          {id}
        </text>
      </>
    );
  }
  // 0.6 em is a safe average character width for the body font.
  const fontSize = Math.min(13, (1.6 * r) / (0.6 * id.length));
  if (r < LABEL_MIN_RADIUS || fontSize < MIN_FONT) return null;
  return (
    <text dy="0.35em" fontSize={fontSize}>
      {id}
    </text>
  );
}

function Tooltip({ bubble, row, languages, skeleton, size }) {
  const left = Math.min(Math.max(bubble.x - TOOLTIP_WIDTH / 2, 0), Math.max(size - TOOLTIP_WIDTH, 0));
  // Open towards the middle of the chart, where there is always room.
  const vertical =
    bubble.y < size / 2
      ? { top: bubble.y + bubble.r + 8 }
      : { bottom: size - bubble.y + bubble.r + 8 };
  return (
    <div className="tooltip bubbles-tooltip" role="tooltip" style={{ left, width: TOOLTIP_WIDTH, ...vertical }}>
      <HandGlyph skeleton={skeleton} size={56} />
      <strong>{bubble.id}</strong>
      <ul>
        {languages.map((language, slot) => {
          const { words, share } = row.values[slot];
          return (
            <li key={language.id}>
              <span className="swatch" style={{ background: language.color }} />
              <span>
                {language.name}
                <br />
                {words
                  ? `${formatPercent(share)}, ${formatWords(words)}`
                  : 'not used'}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Panel({ slot, languages, bubbles, rowsById, skeletons, size, active, onActive, plotRef }) {
  const language = languages[slot];
  const navigate = useNavigate();
  const handshapePath = useHandshapePath();
  const helpId = useId();
  const svgRef = useRef(null);
  const [tabId, setTabId] = useState(null);
  const ranked = useMemo(() => [...bubbles].sort((a, b) => a.rank - b.rank), [bubbles]);
  // A fixed order: moving a node in the DOM would cancel its transition.
  const stable = useMemo(() => [...bubbles].sort((a, b) => a.index - b.index), [bubbles]);
  const tabStop = ranked.find((bubble) => bubble.id === tabId) ?? ranked[0];
  const here = active?.slot === slot ? ranked.find((bubble) => bubble.id === active.id) : null;
  const activate = (id) => onActive({ id, slot });

  const pick = (event) => {
    const box = svgRef.current.getBoundingClientRect();
    return bubbleAt(bubbles, event.clientX - box.left, event.clientY - box.top);
  };

  const onKeyDown = (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape') {
      onActive(null);
      return;
    }
    const last = ranked.length - 1;
    const rank = {
      ArrowRight: Math.min(tabStop.rank + 1, last),
      ArrowDown: Math.min(tabStop.rank + 1, last),
      ArrowLeft: Math.max(tabStop.rank - 1, 0),
      ArrowUp: Math.max(tabStop.rank - 1, 0),
      Home: 0,
      End: last,
    }[event.key];
    if (rank === undefined) return;
    event.preventDefault();
    svgRef.current.querySelector(`[data-rank="${rank}"]`)?.focus();
  };

  return (
    <section
      className={`chart bubbles-panel${here ? ' is-front' : ''}`}
      style={{ '--bubble-color': language.color }}
      aria-label={language.name}
    >
      <div className="bubbles-panel-body">
        <header className="bubbles-panel-head">
          <h2>
            <span className="swatch" style={{ background: language.color }} />
            {language.name}
          </h2>
          <p>
            {formatNumber(language.words.length)} words, {ranked.length} handshapes
          </p>
        </header>
        <div className="bubbles-plot" ref={plotRef}>
          {size > 0 && ranked.length > 0 && (
            <svg
              ref={svgRef}
              width={size}
              height={size}
              role="group"
              aria-label={`Handshapes in ${language.name}`}
              aria-describedby={helpId}
              onKeyDown={onKeyDown}
              onPointerMove={(event) => {
                const bubble = pick(event);
                if (bubble) activate(bubble.id);
                else onActive(null);
              }}
              onPointerLeave={() => onActive(null)}
              onClick={(event) => {
                // Links handle their own clicks; this covers near misses on tiny circles.
                if (event.target.closest('a')) return;
                const bubble = pick(event);
                if (bubble) navigate(handshapePath(bubble.id));
              }}
            >
              {stable.map(({ id, rank, words, share, x, y, r }) => (
                <Link
                  key={id}
                  to={handshapePath(id)}
                  className={`bubbles-bubble${active?.id === id ? ' is-active' : ''}${
                    active && active.id !== id ? ' is-dim' : ''
                  }`}
                  data-rank={rank}
                  tabIndex={id === tabStop.id ? 0 : -1}
                  aria-label={`${id}, ${formatPercent(share)} of words, ${formatWords(words)}`}
                  style={{ transform: `translate(${x}px, ${y}px)` }}
                  onFocus={() => {
                    setTabId(id);
                    activate(id);
                  }}
                  onBlur={() => onActive(null)}
                >
                  <circle r={r} style={{ r: `${r}px` }} />
                  <BubbleLabel id={id} r={r} skeleton={skeletons.get(id)} />
                </Link>
              ))}
            </svg>
          )}
          {here && (
            <Tooltip
              bubble={here}
              row={rowsById.get(here.id)}
              languages={languages}
              skeleton={skeletons.get(here.id)}
              size={size}
            />
          )}
          <p id={helpId} className="visually-hidden">
            Arrow keys move from the most to the least common handshape. Enter opens it.
          </p>
        </div>
        <div className="bubbles-top">
          <h3>Most common</h3>
          <ol>
            {ranked.slice(0, TOP_COUNT).map(({ id, share }) => (
              <li key={id}>
                <Link
                  to={handshapePath(id)}
                  className={active?.id === id ? 'is-active' : undefined}
                  onPointerEnter={() => activate(id)}
                  onPointerLeave={() => onActive(null)}
                  onFocus={() => activate(id)}
                  onBlur={() => onActive(null)}
                >
                  <HandGlyph skeleton={skeletons.get(id)} size={44} />
                  <span className="bubbles-top-name">{id}</span>
                  <span className="bubbles-top-share">{formatPercent(share)}</span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

function SizeKey({ scale }) {
  return (
    <div className="bubbles-key">
      <span>Circle area, share of words</span>
      {KEY_SHARES.map((share) => {
        const r = scale * Math.sqrt(share);
        return (
          <span key={share} className="bubbles-key-item">
            <svg width={2 * r + 2} height={2 * r + 2} aria-hidden="true">
              <circle cx={r + 1} cy={r + 1} r={r} />
            </svg>
            {share}%
          </span>
        );
      })}
    </div>
  );
}

/**
 * Packed circles, one chart per language, on one shared radius scale.
 * `rows` comes from handshapeRows(languages, handshapes); `languages` from useChartLanguages.
 */
export default function BubbleChart({ languages, rows, handshapes }) {
  const [plot, setPlot] = useState(null);
  const [size, setSize] = useState(0);
  const [active, setActive] = useState(null);

  // Every plot has the same width, so measuring the first one is enough.
  useLayoutEffect(() => {
    if (!plot) return undefined;
    // The observer reports one frame late; measuring here avoids a flash of empty charts.
    setSize(Math.floor(plot.clientWidth));
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.floor(entry.contentRect.width);
      // A chart that is hidden for a moment reports 0 and must not lose its circles.
      if (width > 0) setSize(width);
    });
    observer.observe(plot);
    return () => observer.disconnect();
  }, [plot]);

  const { scale, charts } = useMemo(
    () => packBubbles(rows, languages.length, size),
    [rows, languages.length, size],
  );
  const rowsById = useMemo(() => new Map(rows.map((row) => [row.id, row])), [rows]);
  const skeletons = useMemo(
    () => new Map(handshapes.map((shape) => [shape.id, shape.skeleton])),
    [handshapes],
  );
  // Pointer moves inside one circle must not redraw every chart.
  const onActive = (next) =>
    setActive((now) => (now?.id === next?.id && now?.slot === next?.slot ? now : next));

  return (
    <>
      <div className="bubbles-charts" data-count={languages.length}>
        {languages.map((language, slot) => (
          // Keyed by slot, so replacing a language moves the circles instead of redrawing them.
          <Panel
            key={slot}
            slot={slot}
            languages={languages}
            bubbles={charts[slot]}
            rowsById={rowsById}
            skeletons={skeletons}
            size={size}
            active={active}
            onActive={onActive}
            plotRef={slot === 0 ? setPlot : undefined}
          />
        ))}
      </div>
      {scale > 0 && <SizeKey scale={scale} />}
    </>
  );
}
