import { useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import HandGlyph from '../HandGlyph.jsx';
import { Empty } from '../Status.jsx';
import { FINGERS, describeFingers, extendedFingers } from '../../lib/fingers.js';
import { formatNumber, formatPercentFine } from '../../lib/format.js';
import { useHandshapePath } from '../../lib/links.js';
import NamesNote from './NamesNote.jsx';

const byName = (a, b) => a.id.localeCompare(b.id, 'en', { numeric: true });

function matchesFingers(extended, wanted, exact) {
  if (!wanted.length && !exact) return true;
  if (!extended) return false;
  return (
    wanted.every((finger) => extended.includes(finger)) &&
    (!exact || extended.length === wanted.length)
  );
}

/** `total` is the number of labelled hands in all language sets. */
export default function Gallery({ handshapes, total }) {
  const [params, setParams] = useSearchParams();
  const handshapePath = useHandshapePath();
  const search = useRef(null);
  const query = params.get('q') ?? '';
  const exact = params.get('only') === '1';
  const sort = params.get('sort') === 'name' ? 'name' : 'frequency';
  const chosen = (params.get('fingers') ?? '').split(',');
  const fingers = FINGERS.map(({ id }) => id).filter((id) => chosen.includes(id));

  const shapes = useMemo(
    () => handshapes.map((shape) => ({ ...shape, extended: extendedFingers(shape.skeleton) })),
    [handshapes],
  );
  const needle = query.trim().toLowerCase();
  const visible = shapes.filter(
    (shape) => shape.id.includes(needle) && matchesFingers(shape.extended, fingers, exact),
  );
  if (sort === 'name') visible.sort(byName);

  const update = (key, value) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  const clear = () => {
    // The button goes away together with the empty result.
    search.current.focus();
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        ['q', 'fingers', 'only'].forEach((key) => next.delete(key));
        return next;
      },
      { replace: true },
    );
  };
  const toggle = (id) =>
    update('fingers', (fingers.includes(id) ? fingers.filter((f) => f !== id) : [...fingers, id]).join(','));

  const byFinger = fingers.length > 0 || exact;
  const missing = shapes.filter((shape) => !shape.skeleton).length;

  return (
    <main className="page">
      <header className="page-head">
        <h1>Handshapes</h1>
        <p>Every handshape class in the data, each drawn from one real hand.</p>
      </header>
      <NamesNote />

      <div className="controls">
        <label className="field">
          Class name
          <input
            className="input"
            ref={search}
            type="search"
            value={query}
            placeholder="For example fk"
            autoCapitalize="none"
            onChange={(event) => update('q', event.target.value)}
          />
        </label>
        <fieldset className="handshapes-fingers">
          <legend>Fingers that look extended</legend>
          {FINGERS.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              className="button"
              aria-pressed={fingers.includes(id)}
              onClick={() => toggle(id)}
            >
              {name}
            </button>
          ))}
          <label className="handshapes-only">
            <input
              type="checkbox"
              checked={exact}
              onChange={(event) => update('only', event.target.checked ? '1' : '')}
            />
            No other fingers
          </label>
        </fieldset>
        <label className="field">
          Sort by
          <select
            className="select"
            value={sort}
            onChange={(event) => update('sort', event.target.value === 'name' ? 'name' : '')}
          >
            <option value="frequency">Most frequent</option>
            <option value="name">Name</option>
          </select>
        </label>
      </div>

      <p className="handshapes-count" role="status">
        {visible.length} of {shapes.length} classes. Shares are of all {formatNumber(total)} labelled hands in the data.
        {byFinger && missing > 0 && ` Classes without a sample (${missing}) are left out.`}
      </p>

      {visible.length === 0 ? (
        <div>
          <Empty>No class matches these filters.</Empty>
          <button type="button" className="button" onClick={clear}>
            Clear filters
          </button>
        </div>
      ) : (
        <ul className="handshapes-grid">
          {visible.map((shape) => (
            <li key={shape.id}>
              <Link className="handshapes-card" to={handshapePath(shape.id)}>
                <HandGlyph skeleton={shape.skeleton} size={104} />
                <strong>{shape.id}</strong>
                <span>{formatPercentFine((100 * shape.records) / total)} of hands</span>
                {shape.extended && <span>{describeFingers(shape.extended)}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="handshapes-note">
        Hands are turned upright and may be mirrored. The fingers named on each card look extended in
        a flat picture of one hand, so this can be wrong.
      </p>
    </main>
  );
}
