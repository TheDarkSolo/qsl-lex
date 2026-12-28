import { useMemo } from 'react';
import { max as maxOf } from 'd3';
import { Link, useSearchParams } from 'react-router-dom';
import BarChart, { formatMeasure } from '../components/BarChart.jsx';
import ChooseLanguage from '../components/ChooseLanguage.jsx';
import LanguagePicker from '../components/LanguagePicker.jsx';
import { Empty, LoadError, Loading } from '../components/Status.jsx';
import { useChartLanguages } from '../lib/chartLanguages.js';
import { handshapeRows } from '../lib/counts.js';
import { downloadCsv } from '../lib/csv.js';
import { useIndex } from '../lib/data.js';
import { formatNumber } from '../lib/format.js';
import { useHandshapePath } from '../lib/links.js';
import { MAX_LANGUAGES, useSelectedLanguages } from '../lib/selection.js';
import './Bars.css';

const TOP = 20;

const MEASURES = { share: 'Share of words', words: 'Number of words' };

// Each sort has its own wording for "normal" and "reversed" order.
const SORTS = {
  total: { label: 'Total', desc: 'Most frequent first', asc: 'Least frequent first' },
  diff: { label: 'Difference (first two)', desc: 'Largest first', asc: 'Smallest first' },
  name: { label: 'Class name', desc: 'A to Z', asc: 'Z to A' },
};

const total = (row, measure) => row.values.reduce((sum, value) => sum + value[measure], 0);
const difference = (row, measure) => row.values[0][measure] - (row.values[1]?.[measure] ?? 0);

function sortRows(rows, sort, measure, reversed) {
  const compare = {
    total: (a, b) => total(b, measure) - total(a, measure),
    diff: (a, b) => Math.abs(difference(b, measure)) - Math.abs(difference(a, measure)),
    name: (a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }),
  }[sort];
  const direction = reversed ? -1 : 1;
  return [...rows].sort((a, b) => direction * compare(a, b) || a.index - b.index);
}

export function formatDifference(row, measure) {
  const value = difference(row, measure);
  const size = measure === 'words' ? formatNumber(Math.abs(value)) : Math.abs(value).toFixed(1);
  // "+0.0" would name a direction that the rounded number does not show.
  const sign = Number(size) === 0 ? '' : value > 0 ? '+' : '−';
  return `${sign}${size}`;
}

function csvRows(rows, languages) {
  return [
    ['handshape', ...languages.flatMap(({ name }) => [`${name} words`, `${name} share of words (%)`])],
    ...rows.map((row) => [
      row.id,
      ...row.values.flatMap(({ words, share }) => [words, Number(share.toFixed(2))]),
    ]),
  ];
}

export default function Bars() {
  const { data: index, error, retry } = useIndex();
  return (
    <main className="page">
      <header className="page-head">
        <h1>Most and least frequent handshapes</h1>
        <p>Compare how many words use each handshape in up to three sign languages.</p>
      </header>
      {error && <LoadError error={error} onRetry={retry} />}
      {!error && !index && <Loading />}
      {index && <BarsView index={index} />}
    </main>
  );
}

function BarsView({ index }) {
  const [params, setParams] = useSearchParams();
  const [selected, setSelected] = useSelectedLanguages(index.languages.map((l) => l.id));
  const { languages, error, loading, retry } = useChartLanguages(selected);

  const filter = params.get('q') ?? '';
  const measure = params.get('measure') === 'words' ? 'words' : 'share';
  const canDiff = selected.length >= 2;
  const wantedSort = params.get('sort');
  const sort = wantedSort === 'name' || (wantedSort === 'diff' && canDiff) ? wantedSort : 'total';
  const reversed = params.get('order') === 'asc';
  const showAll = params.get('show') === 'all';
  const showTable = params.get('view') === 'table';

  /** Write settings to the URL; a null value removes the parameter, which means the default. */
  const update = (changes) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );

  const allRows = useMemo(
    () =>
      handshapeRows(languages, index.handshapes).map((row) => ({
        ...row,
        skeleton: index.handshapes[row.index].skeleton,
      })),
    [languages, index],
  );
  const needle = filter.trim().toLowerCase();
  const matching = sortRows(
    allRows.filter((row) => row.id.toLowerCase().includes(needle)),
    sort,
    measure,
    reversed,
  );
  const rows = showAll ? matching : matching.slice(0, TOP);
  const max = maxOf(allRows, (row) => maxOf(row.values, (value) => value[measure]));
  const missing = index.handshapes.length - allRows.length;

  const title =
    (measure === 'share' ? 'Share of words that use each handshape' : 'Number of words that use each handshape') +
    (languages.length === 1 ? `, ${languages[0].name}` : '');

  return (
    <>
      <div className="controls">
        <LanguagePicker
          languages={index.languages}
          selected={selected}
          onChange={setSelected}
          max={MAX_LANGUAGES}
        />
        <label className="field">
          Measure
          <select
            className="select"
            value={measure}
            onChange={(e) => update({ measure: e.target.value === 'share' ? null : e.target.value })}
          >
            {Object.entries(MEASURES).map(([value, text]) => (
              <option key={value} value={value}>{text}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Sort by
          <select
            className="select"
            value={sort}
            // A new sort starts in its normal order: "A to Z", not a leftover "Z to A".
            onChange={(e) => update({ sort: e.target.value === 'total' ? null : e.target.value, order: null })}
          >
            {Object.entries(SORTS)
              .filter(([value]) => value !== 'diff' || canDiff)
              .map(([value, { label }]) => (
                <option key={value} value={value}>{label}</option>
              ))}
          </select>
        </label>
        <label className="field">
          Order
          <select
            className="select"
            value={reversed ? 'asc' : 'desc'}
            onChange={(e) => update({ order: e.target.value === 'asc' ? 'asc' : null })}
          >
            <option value="desc">{SORTS[sort].desc}</option>
            <option value="asc">{SORTS[sort].asc}</option>
          </select>
        </label>
        <label className="field">
          Show
          <select
            className="select"
            value={showAll ? 'all' : 'top'}
            onChange={(e) => update({ show: e.target.value === 'all' ? 'all' : null })}
          >
            <option value="top">First {TOP}</option>
            <option value="all">All</option>
          </select>
        </label>
        <label className="field">
          Class name
          <input
            className="input bars-filter"
            type="search"
            placeholder="For example, ej"
            autoComplete="off"
            spellCheck="false"
            value={filter}
            onChange={(e) => update({ q: e.target.value })}
          />
        </label>
      </div>

      {error && <LoadError error={error} onRetry={retry} />}
      {!error && selected.length === 0 && <ChooseLanguage>Choose at least one language to see its handshapes.</ChooseLanguage>}
      {!error && selected.length > 0 && !languages.length && <Loading />}
      {!error && languages.length > 0 && (
        <section className="bars-section" aria-labelledby="bars-title" aria-busy={loading} data-stale={loading || undefined}>
          <div className="bars-head">
            <div className="bars-heading">
              <h2 id="bars-title">{title}</h2>
              <p className="bars-count" role="status">
                Showing {rows.length} of {matching.length} {needle ? 'matching handshapes' : 'handshapes'}
              </p>
            </div>
            <div className="bars-actions">
              <button
                type="button"
                className="button"
                onClick={() => update({ view: showTable ? null : 'table' })}
              >
                {showTable ? 'Show chart' : 'Show table'}
              </button>
              <button
                type="button"
                className="button"
                disabled={loading || rows.length === 0}
                onClick={() =>
                  downloadCsv(
                    `qsl-lex-handshapes-${languages.map((l) => l.id).join('-')}.csv`,
                    csvRows(rows, languages),
                  )
                }
              >
                Download CSV
              </button>
            </div>
          </div>
          {languages.length > 1 && (
            <ul className="legend" aria-label="Languages">
              {languages.map((language) => (
                <li key={language.id}>
                  <span className="swatch" style={{ background: language.color }} />
                  {language.name}
                </li>
              ))}
            </ul>
          )}
          {rows.length === 0 && <Empty>No handshape class name contains “{filter.trim()}”.</Empty>}
          {rows.length > 0 &&
            (showTable ? (
              <BarsTable rows={rows} languages={languages} measure={measure} title={title} />
            ) : (
              <BarChart rows={rows} languages={languages} measure={measure} max={max} label={title} />
            ))}
          <div className="bars-notes">
            <p>
              A word can use several handshapes, so the shares add up to more than 100%. The data keeps
              the five most frequent handshapes of each word.
            </p>
            {missing > 0 && (
              <p>
                {missing} of {index.handshapes.length} handshape classes{' '}
                {missing === 1 ? 'is' : 'are'} not in this data for the chosen{' '}
                {languages.length === 1 ? 'language' : 'languages'} and {missing === 1 ? 'is' : 'are'} left out.
              </p>
            )}
          </div>
        </section>
      )}
    </>
  );
}

function BarsTable({ rows, languages, measure, title }) {
  const compare = languages.length > 1;
  const handshapePath = useHandshapePath();
  return (
    // Focusable, so a wide table can be scrolled from the keyboard.
    <div className="scroll-x" role="region" aria-label={title} tabIndex={0}>
      <table>
        <caption className="visually-hidden">{title}</caption>
        <thead>
          <tr>
            <th scope="col">Handshape</th>
            {languages.map((language) => [
              <th key={`${language.id}-share`} scope="col" className="number">{language.name}, share</th>,
              <th key={`${language.id}-words`} scope="col" className="number">{language.name}, words</th>,
            ])}
            {compare && (
              <th scope="col" className="number">
                {languages[0].name} minus {languages[1].name}
                {measure === 'share' ? ', percentage points' : ', words'}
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
              {row.values.map((value) => [
                <td key={`${value.languageId}-share`} className="number">{formatMeasure(value.share, 'share')}</td>,
                <td key={`${value.languageId}-words`} className="number">{formatNumber(value.words)}</td>,
              ])}
              {compare && <td className="number">{formatDifference(row, measure)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
