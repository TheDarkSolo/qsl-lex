import { useRef, useState } from 'react';
import { scaleLinear } from 'd3';
import { LoadError } from '../Status.jsx';
import { MIN_RELIABLE_WORDS } from '../../lib/counts.js';
import { formatNumber, formatPercent } from '../../lib/format.js';
import { extremes } from './languageShares.js';

function Summary({ rows }) {
  const { most, least, absent } = extremes(rows);
  if (!most) return (
    <p>
      In sets with at least {formatNumber(MIN_RELIABLE_WORDS)} words, this class is not among the five most
      frequent handshapes of any word.
    </p>
  );
  return (
    <p>
      Most common in <strong>{most.name}</strong> ({formatPercent(most.share)} of its words)
      {least && (
        <>
          , least common in <strong>{least.name}</strong> ({formatPercent(least.share)})
        </>
      )}
      .{' '}
      {absent > 0 &&
        `In ${absent} other ${absent === 1 ? 'set' : 'sets'} it is not among the five most frequent handshapes of any word. `}
      Sets under {formatNumber(MIN_RELIABLE_WORDS)} words are left out of this sentence, because a few words change their
      share a lot.
    </p>
  );
}

function Bars({ rows, onPick }) {
  const [active, setActive] = useState(null);
  const width = scaleLinear([0, Math.max(...rows.map((row) => row.share), 0.001)], [0, 100]);
  return (
    <ul className="handshapes-bars" onMouseLeave={() => setActive(null)}>
      {rows.map((row) => (
        <li key={row.id}>
          <button
            type="button"
            className="handshapes-bar"
            aria-label={`${row.name}: ${formatNumber(row.using)} of ${formatNumber(row.words)} words, ${formatPercent(row.share)}. Show example words`}
            onClick={() => onPick(row.id)}
            onMouseEnter={() => setActive(row.id)}
            onFocus={() => setActive(row.id)}
            onBlur={() => setActive(null)}
            onKeyDown={(event) => event.key === 'Escape' && setActive(null)}
          >
            <span className="handshapes-bar-name">
              {row.name}
              {row.small && <small> small set</small>}
            </span>
            <span className="handshapes-bar-track">
              <span className="handshapes-bar-fill" style={{ width: `${width(row.share)}%` }} />
            </span>
            <span className="handshapes-bar-value">{formatPercent(row.share)}</span>
          </button>
          {active === row.id && (
            <div className="tooltip handshapes-tooltip" role="tooltip">
              <strong>{row.name}</strong>
              <br />
              {formatNumber(row.using)} of {formatNumber(row.words)} words
              <br />
              Select to see example words
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function SharesTable({ rows }) {
  return (
    <div className="scroll-x">
      <table>
        <thead>
          <tr>
            <th scope="col">Language set</th>
            <th scope="col" className="number">Words with this class</th>
            <th scope="col" className="number">All words</th>
            <th scope="col" className="number">Share</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>{row.name}</td>
              <td className="number">{formatNumber(row.using)}</td>
              <td className="number">{formatNumber(row.words)}</td>
              <td className="number">{formatPercent(row.share)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function LanguageShares({ total, wanted, progress, rows, onStart, onPick }) {
  const [table, setTable] = useState(false);
  const heading = useRef(null);
  return (
    <section className="handshapes-section" aria-labelledby="handshapes-languages">
      <h2 id="handshapes-languages" ref={heading} tabIndex={-1}>Where it is most and least common</h2>
      <p className="handshapes-note">
        The share of each language’s words that use this class. The data keeps the five most
        frequent handshapes of a word, so rarer uses are not counted here.
      </p>
      {!wanted && (
        <div>
          <button
            type="button"
            className="button button-primary"
            onClick={() => {
              // The button goes away, so the focus needs a place that stays.
              heading.current.focus({ preventScroll: true });
              onStart();
            }}
          >
            Compare all {total} language sets
          </button>
          <p className="handshapes-note">This loads one data file for each set.</p>
        </div>
      )}
      {wanted && progress.error && <LoadError error={progress.error} onRetry={progress.retry} />}
      {wanted && !progress.error && !rows && (
        <label className="handshapes-progress">
          <span>
            Loading language sets: {progress.loaded} of {total}
          </span>
          <progress max={total} value={progress.loaded} />
        </label>
      )}
      {rows && (
        <>
          <Summary rows={rows} />
          <div>
            <button type="button" className="button" onClick={() => setTable(!table)}>
              {table ? 'Show chart' : 'Show table'}
            </button>
          </div>
          {table ? <SharesTable rows={rows} /> : <Bars rows={rows} onPick={onPick} />}
        </>
      )}
    </section>
  );
}
