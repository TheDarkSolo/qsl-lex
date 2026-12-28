import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import HandGlyph from '../HandGlyph.jsx';
import { describeFingers, extendedFingers, looksSpread } from '../../lib/fingers.js';
import { formatNumber, formatPercentFine } from '../../lib/format.js';
import { languageSearch, usePagePath } from '../../lib/links.js';
import { DEFAULT_LANGUAGES, parseLanguages } from '../../lib/selection.js';
import ExampleWords from './ExampleWords.jsx';
import LabelledHand from './LabelledHand.jsx';
import LanguageShares from './LanguageShares.jsx';
import NamesNote from './NamesNote.jsx';
import SimilarClasses from './SimilarClasses.jsx';
import { sharesForHandshape } from './languageShares.js';
import { useLanguageCounts } from './useLanguageCounts.js';

function FingerReading({ skeleton, extended }) {
  const spread = looksSpread(skeleton);
  return (
    <div className="handshapes-reading">
      <p>
        <strong>{describeFingers(extended)}</strong>{' '}
        {extended.length === 1 || extended.length === 0 ? 'looks' : 'look'} extended in the sample.
        {spread !== null && ` The extended fingers look ${spread ? 'spread apart' : 'close together'}.`}
      </p>
      <p className="handshapes-note">
        Worked out from a flat picture of one hand, so it can be wrong.
      </p>
    </div>
  );
}

export function UnknownHandshape({ id }) {
  const pagePath = usePagePath();
  return (
    <main className="page">
      <header className="page-head">
        <h1>No class called “{id}”</h1>
        <p>The link may have a typing mistake. All class names are listed in the gallery.</p>
      </header>
      <p>
        <Link to={pagePath('/handshapes')}>See all handshapes</Link>
      </p>
    </main>
  );
}

/** `position` is the handshape index, the number the other data files use for this class. */
export default function Detail({ index, position }) {
  const { handshapes, languages } = index;
  const shape = handshapes[position];
  const [params, setParams] = useSearchParams();
  const wanted = params.get('compare') === '1';
  const languageIds = languages.map(({ id }) => id);
  const languageId =
    parseLanguages(params.get('lang'), languageIds)[0] ??
    parseLanguages(DEFAULT_LANGUAGES.join(','), languageIds)[0] ??
    languageIds[0];

  const update = (key, value) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.set(key, value);
        return next;
      },
      { replace: true },
    );

  const progress = useLanguageCounts(languages, handshapes.length, wanted);
  const rows = useMemo(
    () => (wanted && progress.rows ? sharesForHandshape(progress.rows, position) : null),
    [wanted, progress.rows, position],
  );

  const extended = extendedFingers(shape.skeleton);
  const search = params.toString() ? `?${params}` : '';
  const neighbours = [
    { label: 'Previous', shape: handshapes[position - 1] },
    { label: 'Next', shape: handshapes[position + 1] },
  ].filter((neighbour) => neighbour.shape);

  return (
    <main className="page">
      <nav className="handshapes-nav" aria-label="Handshape classes">
        <Link to={{ pathname: '/handshapes', search: languageSearch(params) }}>All handshapes</Link>
        <span>
          {neighbours.map(({ label, shape: other }) => (
            <Link key={label} to={{ pathname: `/handshapes/${encodeURIComponent(other.id)}`, search }}>
              {label}: {other.id}
            </Link>
          ))}
        </span>
      </nav>
      <header className="page-head">
        <h1>Handshape {shape.id}</h1>
        <p>
          Number {position + 1} of {handshapes.length} by number of labelled hands.
        </p>
      </header>

      <div className="handshapes-overview">
        <figure className="chart handshapes-figure">
          {shape.skeleton ? (
            <>
              <LabelledHand
                skeleton={shape.skeleton}
                extended={extended}
                title={`Skeleton of handshape ${shape.id}. Looks extended: ${describeFingers(extended).toLowerCase()}.`}
              />
              <figcaption>
                One real hand from the data, the closest to the middle of its class. It is turned
                upright and may be mirrored, so it shows the shape of the hand, not its direction in
                the sign. Thick lines are fingers that look extended.
              </figcaption>
            </>
          ) : (
            <>
              <HandGlyph skeleton={null} size={160} />
              <figcaption>
                The data has no sample hand for this class, so its form cannot be shown.
              </figcaption>
            </>
          )}
        </figure>
        <div className="handshapes-facts">
          {extended && <FingerReading skeleton={shape.skeleton} extended={extended} />}
          <dl>
            <div>
              <dt>Labelled hands</dt>
              <dd>{formatNumber(shape.records)}</dd>
              <dd className="handshapes-note">{formatPercentFine((100 * shape.records) / index.totals.records)} of all labelled hands</dd>
            </div>
            <div>
              <dt>Words</dt>
              <dd>{formatNumber(shape.words)}</dd>
              <dd className="handshapes-note">different words, in any language</dd>
            </div>
            <div>
              <dt>Language sets</dt>
              <dd>
                {shape.languages} of {languages.length}
              </dd>
              <dd className="handshapes-note">have at least one such hand</dd>
            </div>
          </dl>
          <NamesNote id={shape.id} extended={extended} />
        </div>
      </div>

      <SimilarClasses handshapes={handshapes} id={shape.id} search={search} />
      <LanguageShares
        total={languages.length}
        wanted={wanted}
        progress={progress}
        rows={rows}
        onStart={() => update('compare', '1')}
        onPick={(id) => {
          update('lang', id);
          const examples = document.getElementById('handshapes-examples');
          examples.focus({ preventScroll: true });
          examples.scrollIntoView?.({ block: 'start' });
        }}
      />
      <ExampleWords
        languages={languages}
        languageId={languageId}
        handshapeIndex={position}
        shares={rows}
        onChange={(id) => update('lang', id)}
      />
    </main>
  );
}
