import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import BubbleChart from '../components/BubbleChart.jsx';
import ChooseLanguage from '../components/ChooseLanguage.jsx';
import LanguagePicker from '../components/LanguagePicker.jsx';
import { Empty, LoadError, Loading } from '../components/Status.jsx';
import { useChartLanguages } from '../lib/chartLanguages.js';
import { handshapeRows } from '../lib/counts.js';
import { useIndex } from '../lib/data.js';
import { formatNumber, formatPercent } from '../lib/format.js';
import { useHandshapePath } from '../lib/links.js';
import { MAX_LANGUAGES, useSelectedLanguages } from '../lib/selection.js';
import './Bubbles.css';

function BubblesTable({ languages, rows }) {
  const several = languages.length > 1;
  const handshapePath = useHandshapePath();
  return (
    <div className="scroll-x" tabIndex={0} role="region" aria-label="Handshapes table">
      <table className="bubbles-table">
        <caption className="visually-hidden">Words that use each handshape, by language</caption>
        <thead>
          <tr>
            <th scope="col">Handshape</th>
            {languages.map((language) => (
              <th key={language.id} scope="col" className="number">
                <span className="swatch" style={{ background: language.color }} /> {language.name}
              </th>
            ))}
            {several && (
              <th scope="col" className="number">
                Total words
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row">
                <Link to={handshapePath(row.id)}>{row.id}</Link>
              </th>
              {row.values.map(({ languageId, words, share }) => (
                <td key={languageId} className="number">
                  {formatNumber(words)} ({formatPercent(share)})
                </td>
              ))}
              {several && <td className="number">{formatNumber(row.total)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BubblesView({ index }) {
  const knownIds = useMemo(() => index.languages.map((language) => language.id), [index]);
  const [selected, setSelected] = useSelectedLanguages(knownIds);
  const [params, setParams] = useSearchParams();
  const showTable = params.get('view') === 'table';
  const { languages, error, loading, retry } = useChartLanguages(selected);
  const rows = useMemo(() => handshapeRows(languages, index.handshapes), [languages, index]);

  const toggleTable = () =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (showTable) next.delete('view');
        else next.set('view', 'table');
        return next;
      },
      { replace: true },
    );

  let content;
  if (!selected.length) {
    content = <ChooseLanguage>Choose a language to see its handshapes.</ChooseLanguage>;
  } else if (error) {
    content = <LoadError error={error} onRetry={retry} />;
  } else if (!languages.length) {
    content = <Loading label="Loading languages" />;
  } else if (!rows.length) {
    content = <Empty>There are no labelled handshapes for this selection.</Empty>;
  } else {
    content = (
      <div className="bubbles-content" aria-busy={loading}>
        {showTable ? (
          <>
            <p className="bubbles-note">
              Number of words that use each handshape, and their share of the language&apos;s words.
            </p>
            <BubblesTable languages={languages} rows={rows} />
          </>
        ) : (
          <BubbleChart languages={languages} rows={rows} handshapes={index.handshapes} />
        )}
        <p className="bubbles-note">
          A word can use several handshapes, so the shares add up to more than 100%. Up to five
          handshapes are counted for each word.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="controls">
        <LanguagePicker
          languages={index.languages}
          selected={selected}
          onChange={setSelected}
          max={MAX_LANGUAGES}
        />
        <button type="button" className="button" onClick={toggleTable}>
          {showTable ? 'Show chart' : 'Show table'}
        </button>
      </div>
      {content}
    </>
  );
}

export default function Bubbles() {
  const { data: index, error, retry } = useIndex();
  return (
    <main className="page">
      <header className="page-head">
        <h1>Most common handshapes</h1>
        <p>The larger the circle, the more words of the language use that handshape.</p>
      </header>
      {index && <BubblesView index={index} />}
      {error && <LoadError error={error} onRetry={retry} />}
      {!index && !error && <Loading />}
    </main>
  );
}
