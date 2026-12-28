import { useRef, useState } from 'react';
import { scaleLinear } from 'd3';
import { Link } from 'react-router-dom';
import { formatNumber, formatPercent, formatWords } from '../lib/format.js';
import { useHandshapePath } from '../lib/links.js';
import HandGlyph from './HandGlyph.jsx';

const TOOLTIP_WIDTH = 260;
const TOOLTIP_ROOM = 150;

/** Text for one value of the chosen measure ('share' or 'words'). */
export function formatMeasure(value, measure) {
  if (measure === 'words') return formatNumber(value);
  return value === 0 ? '0%' : formatPercent(value);
}

const describe = (row, languages) =>
  `${row.id}. ${languages
    .map((language, slot) => {
      const { share, words } = row.values[slot];
      return `${language.name}: ${formatMeasure(share, 'share')}, ${formatWords(words)}`;
    })
    .join('. ')}`;

/**
 * Horizontal bars grouped by handshape, one bar per language, each row a link to the handshape.
 * `languages` need a `color` each, as useChartLanguages gives them.
 * The rows are HTML, not SVG, so they wrap, zoom and take keyboard focus like any other link.
 * `max` is the value that fills the plot; the caller sets it so filtering does not rescale bars.
 */
export default function BarChart({ rows, languages, measure, max, label }) {
  const handshapePath = useHandshapePath();
  const chartRef = useRef(null);
  const [tip, setTip] = useState(null);
  const width = scaleLinear().domain([0, max || 1]).range([0, 100]);
  const tipRow = tip && rows.find((row) => row.id === tip.id);

  function showTip(row, element, pointerX) {
    const chart = chartRef.current.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    const x = (pointerX ?? box.left + 120) - chart.left;
    const above = box.bottom + TOOLTIP_ROOM > window.innerHeight && box.top > TOOLTIP_ROOM;
    setTip({
      id: row.id,
      above,
      left: Math.max(8, Math.min(x, chart.width - TOOLTIP_WIDTH - 8)),
      top: (above ? box.top - 6 : box.bottom + 6) - chart.top,
    });
  }

  return (
    <div
      className="chart bars-chart"
      ref={chartRef}
      onMouseLeave={() => setTip(null)}
      onKeyDown={(event) => event.key === 'Escape' && setTip(null)}
    >
      {/* Safari drops list semantics from unstyled lists unless the role is explicit. */}
      <ol className="bars-list" role="list" aria-label={label}>
        {rows.map((row) => (
          <li key={row.id}>
            <Link
              className="bars-row"
              to={handshapePath(row.id)}
              aria-label={describe(row, languages)}
              onMouseMove={(event) => showTip(row, event.currentTarget, event.clientX)}
              onFocus={(event) => showTip(row, event.currentTarget)}
              onBlur={() => setTip(null)}
            >
              <span className="bars-label">
                <span className="bars-glyph">
                  {row.skeleton && <HandGlyph skeleton={row.skeleton} size={36} />}
                </span>
                <span className="bars-name">{row.id}</span>
              </span>
              <span className="bars-plot">
                {languages.map((language, slot) => {
                  const value = row.values[slot][measure];
                  return (
                    <span className="bars-line" key={language.id}>
                      <span
                        className="bars-bar"
                        data-empty={value === 0 || undefined}
                        style={{ '--bar': width(value) / 100, background: language.color }}
                      />
                      <span className="bars-value">{formatMeasure(value, measure)}</span>
                    </span>
                  );
                })}
              </span>
            </Link>
          </li>
        ))}
      </ol>
      {/* Hidden from screen readers: the link name already says all of this. */}
      {tipRow && (
        <div
          className="tooltip bars-tooltip"
          data-above={tip.above || undefined}
          style={{ left: tip.left, top: tip.top }}
          aria-hidden="true"
        >
          <p className="bars-tooltip-title">{tipRow.id}</p>
          {languages.map((language, slot) => (
            <p key={language.id} className="bars-tooltip-line">
              <span className="swatch" style={{ background: language.color }} />
              <span>
                <strong>{formatMeasure(tipRow.values[slot].share, 'share')}</strong>{' '}
                {language.name}, {formatWords(tipRow.values[slot].words)}
              </span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
