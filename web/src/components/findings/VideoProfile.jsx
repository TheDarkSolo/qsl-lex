import { useState } from 'react';
import { line, scaleLinear } from 'd3';
import { formatPercent } from '../../lib/format.js';

const WIDTH = 640;
const HEIGHT = 300;
const PLOT = { left: 64, right: WIDTH - 12, top: 12, bottom: HEIGHT - 40 };
const PARTS = 10;

const x = scaleLinear([0, PARTS - 1], [PLOT.left + 16, PLOT.right - 16]);
const y = scaleLinear([0, 0.5], [PLOT.bottom, PLOT.top]);
const path = line((_, i) => x(i), (value) => y(value));
const percent = (value) => formatPercent(100 * value);

/** Share of one handshape in each tenth of the videos. `series`: [{ label, color, values }]. */
export default function VideoProfile({ series, label }) {
  const [table, setTable] = useState(false);
  const [part, setPart] = useState(null);

  return (
    <>
      {table ? (
        <div className="scroll-x" role="region" aria-label="Table of video parts" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">Tenth of the video</th>
                {series.map((item) => (
                  <th key={item.label} scope="col" className="number">{item.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {series[0].values.map((_, i) => (
                <tr key={i}>
                  <th scope="row">{i + 1}</th>
                  {series.map((item) => (
                    <td key={item.label} className="number">{percent(item.values[i])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <figure className="findings-figure">
          <ul className="legend" role="list">
            {series.map((item) => (
              <li key={item.label}>
                <span className="swatch" style={{ background: item.color }} />
                {item.label}
                {part !== null && ` ${percent(item.values[part])}`}
              </li>
            ))}
          </ul>
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            role="img"
            aria-label={label}
            onPointerMove={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              const position = Math.round(x.invert(((event.clientX - box.left) / box.width) * WIDTH));
              setPart(Math.max(0, Math.min(PARTS - 1, position)));
            }}
            onPointerLeave={() => setPart(null)}
          >
            {y.ticks(5).map((tick) => (
              <g key={tick} transform={`translate(0 ${y(tick)})`}>
                <line x1={PLOT.left} x2={PLOT.right} stroke="var(--grid)" />
                <text className="findings-tick" x={PLOT.left - 8} dy="0.35em" textAnchor="end">
                  {Math.round(100 * tick)}%
                </text>
              </g>
            ))}
            {part !== null && <line x1={x(part)} x2={x(part)} y1={PLOT.top} y2={PLOT.bottom} stroke="var(--muted-mark)" />}
            {series.map((item) => (
              <g key={item.label}>
                <path d={path(item.values)} fill="none" stroke={item.color} strokeWidth="2.5" strokeLinejoin="round" />
                {part !== null && (
                  <circle cx={x(part)} cy={y(item.values[part])} r="5" fill={item.color} stroke="var(--bg)" strokeWidth="2" />
                )}
              </g>
            ))}
            <text className="findings-tick" x={x(0)} y={HEIGHT - 14} textAnchor="start">start of the video</text>
            <text className="findings-tick" x={x(PARTS - 1)} y={HEIGHT - 14} textAnchor="end">end</text>
          </svg>
          <figcaption>
            {part === null ? 'Point at the chart to read a part of the video.' : `Part ${part + 1} of ${PARTS}`}
          </figcaption>
        </figure>
      )}
      <button type="button" className="button" onClick={() => setTable((on) => !on)}>
        {table ? 'Show chart' : 'Show table'}
      </button>
    </>
  );
}
