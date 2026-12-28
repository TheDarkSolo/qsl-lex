import { useMemo, useState } from 'react';
import { extent, group as groupBy, max, scaleLinear } from 'd3';

const WIDTH = 640;
const LABEL = 40;
const AXIS = 34;
const SIDE = 16;
const DOT = 4;

/** Puts dots of nearly the same value in one column, centred on the line of the row. */
function stack(pairs, x) {
  const columns = groupBy(pairs, (pair) => Math.round(x(pair.ratio) / (2 * DOT)));
  return [...columns].flatMap(([column, members]) =>
    members.map((pair, i) => ({
      pair,
      cx: column * 2 * DOT,
      dy: (i - (members.length - 1) / 2) * 2 * DOT,
    })),
  );
}

function PairTable({ groups, names }) {
  return (
    <div className="scroll-x findings-table" role="region" aria-label="Table of pairs" tabIndex={0}>
      <table>
        <thead>
          <tr>
            <th scope="col">Pair</th>
            <th scope="col">Border</th>
            <th scope="col" className="number">Times chance</th>
          </tr>
        </thead>
        <tbody>
          {groups
            .flatMap(({ label, pairs }) => pairs.map((pair) => ({ ...pair, label })))
            .sort((a, b) => b.ratio - a.ratio)
            .map((pair) => (
              <tr key={`${pair.a} ${pair.b}`}>
                <th scope="row">
                  {names.get(pair.a)} and {names.get(pair.b)}
                </th>
                <td>{pair.border ? 'yes' : 'no'}</td>
                <td className="number">{pair.ratio.toFixed(2)}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}

/** Every pair of sets as a dot, in one row per group. `groups`: [{ label, mean, pairs }]. */
export default function PairPlot({ groups, names }) {
  const [table, setTable] = useState(false);
  const [active, setActive] = useState(null);
  const x = useMemo(
    () => scaleLinear(extent(groups.flatMap(({ pairs }) => pairs), (pair) => pair.ratio), [SIDE, WIDTH - SIDE]).nice(),
    [groups],
  );
  const { rows, height } = useMemo(() => {
    let bottom = 0;
    const placed = groups.map((group) => {
      const dots = stack(group.pairs, x);
      const reach = max(dots, (dot) => Math.abs(dot.dy)) + 3 * DOT;
      const top = bottom;
      bottom += LABEL + 2 * reach;
      return { ...group, dots, reach, top, middle: top + LABEL + reach };
    });
    return { rows: placed, height: bottom + AXIS };
  }, [groups, x]);

  return (
    <>
      {table ? (
        <PairTable groups={groups} names={names} />
      ) : (
        <figure className="findings-figure">
          <svg
            viewBox={`0 0 ${WIDTH} ${height}`}
            role="img"
            aria-label={groups.map((group) => `${group.label}: ${group.pairs.length} pairs, mean ${group.mean.toFixed(2)} times chance`).join('. ')}
            onPointerLeave={() => setActive(null)}
          >
            {rows.map((row) => (
              <g key={row.label}>
                {x.ticks(6).map((tick) => (
                  <line
                    key={tick}
                    x1={x(tick)}
                    x2={x(tick)}
                    y1={row.top + LABEL}
                    y2={row.middle + row.reach}
                    stroke={tick === 1 ? 'var(--ink-2)' : 'var(--grid)'}
                  />
                ))}
                <text className="findings-row" x={SIDE} y={row.top + LABEL - 12}>
                  {row.label}
                </text>
                {row.dots.map(({ pair, cx, dy }) => (
                  <circle
                    key={`${pair.a} ${pair.b}`}
                    cx={cx}
                    cy={row.middle + dy}
                    r={pair === active ? DOT + 2 : DOT}
                    className="findings-dot"
                    onPointerEnter={() => setActive(pair)}
                  />
                ))}
                <line
                  className="findings-mean"
                  x1={x(row.mean)}
                  x2={x(row.mean)}
                  y1={row.top + LABEL}
                  y2={row.middle + row.reach}
                />
              </g>
            ))}
            {x.ticks(6).map((tick) => (
              <text key={tick} className="findings-tick" x={x(tick)} y={height - 8} textAnchor="middle">
                {tick.toFixed(1)}
              </text>
            ))}
          </svg>
          <figcaption>
            {active
              ? `${names.get(active.a)} and ${names.get(active.b)}: ${active.ratio.toFixed(2)} times chance.`
              : 'One dot is one pair of sets. The number is how many times more often the pair agrees than chance; 1 is chance. The tall lines are means. Point at a dot to see the pair.'}
          </figcaption>
        </figure>
      )}
      <button type="button" className="button" onClick={() => setTable((on) => !on)}>
        {table ? 'Show chart' : 'Show table'}
      </button>
    </>
  );
}
