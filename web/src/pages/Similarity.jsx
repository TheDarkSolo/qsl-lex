import { useCallback, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SimilarityMatrix from '../components/SimilarityMatrix.jsx';
import { Empty, LoadError, Loading } from '../components/Status.jsx';
import { clusterOrder, offDiagonalExtent, rankNeighbours } from '../lib/cluster.js';
import { MIN_RELIABLE_WORDS } from '../lib/counts.js';
import { loadIndex, loadSimilarity, useAsync } from '../lib/data.js';
import { formatNumber } from '../lib/format.js';
import { usePagePath } from '../lib/links.js';
import { DEFAULT_LANGUAGES, useSelectedLanguages } from '../lib/selection.js';
import './Similarity.css';

const CLOSEST = 8;
const FARTHEST = 5;
const RELIABILITY_TEST =
  'https://github.com/TheDarkSolo/signLanguage/blob/main/docs/DATA.md#small-sets-and-similarity';

function Neighbours({ rows, selected, languages, label }) {
  return (
    <ol className="similarity-list" aria-label={label}>
      {rows.map(({ index, value }) => {
        const language = languages[index];
        return (
          <li key={language.id}>
            <Link
              to={`/bars?lang=${selected.id},${language.id}`}
              aria-label={`${language.name}, ${value.toFixed(2)}. Compare with ${selected.name}`}
            >
              <span className="similarity-name">
                {language.name}
                {language.small && ' *'}
              </span>
              <span className="similarity-value">{value.toFixed(2)}</span>
              <span className="similarity-bar">
                <span style={{ width: `${100 * value}%` }} />
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

function SimilarityView({ index, similarity }) {
  const { matrix } = similarity;
  const [params, setParams] = useSearchParams();
  const pagePath = usePagePath();
  const [showAll, setShowAll] = useState(false);
  const [showNumbers, setShowNumbers] = useState(false);
  const [picked, setPicked] = useSelectedLanguages(similarity.languages);
  const byName = params.get('order') === 'name';

  const languages = useMemo(() => {
    const known = new Map(index.languages.map((language) => [language.id, language]));
    return similarity.languages.map((id) => {
      const { name = id, words = 0 } = known.get(id) ?? {};
      return { id, name, words, small: words < MIN_RELIABLE_WORDS };
    });
  }, [index, similarity]);

  const order = useMemo(() => {
    if (!byName) return clusterOrder(matrix);
    return languages.map((_, i) => i).sort((a, b) => languages[a].name.localeCompare(languages[b].name, 'en'));
  }, [byName, languages, matrix]);

  const selectLanguage = useCallback((id) => setPicked([id]), [setPicked]);
  const setOrder = (value) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value === 'name') next.set('order', 'name');
        else next.delete('order');
        return next;
      },
      { replace: true },
    );

  if (languages.length < 2) return <Empty>There are not enough languages to compare.</Empty>;

  // This page looks at one language at a time; a link from another page may carry up to three.
  const position = Math.max(0, similarity.languages.indexOf(picked[0] ?? DEFAULT_LANGUAGES[0]));
  const selected = languages[position];
  const ranked = rankNeighbours(matrix, position);
  const canSplit = ranked.length > CLOSEST + FARTHEST;
  const [low, high] = offDiagonalExtent(matrix);
  const smallCount = languages.filter((language) => language.small).length;

  return (
    <>
      <div className="similarity-note">
        <p>
          A high score means two sets use the same handshapes about equally often. It does not mean the languages are
          related. <Link to={pagePath('/about')}>More about the limits of the data</Link>
        </p>
      </div>

      <div className="controls">
        <label className="field">
          Language
          <select className="select" value={selected.id} onChange={(event) => selectLanguage(event.target.value)}>
            {languages.map((language) => (
              <option key={language.id} value={language.id}>
                {language.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Order of the matrix
          <select
            className="select"
            value={byName ? 'name' : 'cluster'}
            onChange={(event) => setOrder(event.target.value)}
          >
            <option value="cluster">Similar languages together</option>
            <option value="name">By name</option>
          </select>
        </label>
        <button type="button" className="button" onClick={() => setShowNumbers((on) => !on)}>
          {showNumbers ? 'Show colours' : 'Show table'}
        </button>
      </div>

      <p className="visually-hidden" role="status">
        {selected.name}. Closest:{' '}
        {ranked.slice(0, 3).map(({ index: other, value }) => `${languages[other].name} ${value.toFixed(2)}`).join(', ')}.
      </p>

      <div className="similarity-layout">
        <section className="similarity-panel" aria-labelledby="similarity-selected">
          <h2 id="similarity-selected">{selected.name}</h2>
          <p className="similarity-hint">
            {formatNumber(selected.words)} words{selected.small && ' *, so its values are less reliable'}. Choose a
            language below to compare the two in bar charts.
          </p>
          {showAll || !canSplit ? (
            <>
              <h3>All languages, closest first</h3>
              <Neighbours rows={ranked} selected={selected} languages={languages} label="All languages, closest first" />
            </>
          ) : (
            <>
              <h3>Closest</h3>
              <Neighbours rows={ranked.slice(0, CLOSEST)} selected={selected} languages={languages} label="Closest" />
              <h3>Farthest</h3>
              <Neighbours
                rows={ranked.slice(-FARTHEST).reverse()}
                selected={selected}
                languages={languages}
                label="Farthest"
              />
            </>
          )}
          {canSplit && (
            <button type="button" className="button" onClick={() => setShowAll((on) => !on)}>
              {showAll ? 'Show fewer' : `Show all ${ranked.length}`}
            </button>
          )}
        </section>

        <section className="similarity-main" aria-label="Matrix of all languages">
          <div className="similarity-legend">
            {!showNumbers && (
              <>
                <span className="similarity-scale">
                  <span>{low.toFixed(2)} less similar</span>
                  <span className="similarity-gradient" />
                  <span>{high.toFixed(2)} more similar</span>
                </span>
                <span className="similarity-same">
                  <span className="similarity-same-swatch" /> same language
                </span>
              </>
            )}
            <span>* fewer than {formatNumber(MIN_RELIABLE_WORDS)} words, less reliable</span>
          </div>
          <SimilarityMatrix
            languages={languages}
            matrix={matrix}
            order={order}
            selectedId={selected.id}
            onSelect={selectLanguage}
            showNumbers={showNumbers}
          />
          <p className="similarity-hint">
            Click a row, or press Enter on it, to see its closest languages in the list.
          </p>
        </section>
      </div>

      <section className="similarity-method">
        <h2>How to read the numbers</h2>
        <p>
          For each language we count how often each of the {index.handshapes.length} handshapes appears among the
          labelled hands. The value is 1 minus the Jensen-Shannon distance between two such lists of frequencies: 1 means
          the same frequencies, 0 means no handshape in common.
        </p>
        <p>
          Small sets score too low by chance, so the {smallCount} sets with fewer than{' '}
          {formatNumber(MIN_RELIABLE_WORDS)} words are marked with *. In larger sets a difference of one or two
          hundredths can still be chance, so close ranks mean little. The{' '}
          <a href={RELIABILITY_TEST}>data quality report</a> describes the test with random samples behind this.
        </p>
      </section>
    </>
  );
}

export default function Similarity() {
  const { data, error, loading, retry } = useAsync(
    () => Promise.all([loadIndex(), loadSimilarity()]),
    'similarity',
  );
  return (
    <main className="page">
      <div className="page-head">
        <h1>Similarity</h1>
        <p>Which sign languages use handshapes with similar frequency in this dataset.</p>
      </div>
      {loading && <Loading label="Loading similarity data" />}
      {error && <LoadError error={error} onRetry={retry} />}
      {data && <SimilarityView index={data[0]} similarity={data[1]} />}
    </main>
  );
}
