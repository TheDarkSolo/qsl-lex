import { useDeferredValue, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import HandGlyph from '../components/HandGlyph.jsx';
import { LoadError, Loading } from '../components/Status.jsx';
import { loadKazakh, useAsync } from '../lib/data.js';
import { formatNumber, formatPercent, formatPercentFine, formatWords } from '../lib/format.js';
import { useHandshapePath, usePagePath } from '../lib/links.js';
import './Kazakh.css';

const METHOD = 'https://github.com/TheDarkSolo/qsl-lex/blob/main/docs/KAZAKH.md';
const PAGE_SIZE = 24;
const TOP_HANDSHAPES = 10;
const TOP_SETS = 5;

const percent = (share) => formatPercent(100 * share);
const lower = (text) => text.toLocaleLowerCase('kk');
const alphabet = new Intl.Collator('kk');

function matches(item, query) {
  return !query || lower(item.word).includes(query) || item.english.toLowerCase().includes(query);
}

function WordCard({ item }) {
  const handshapePath = useHandshapePath();
  const [shape, count] = item.shapes[0];
  return (
    <li className="kazakh-card">
      <HandGlyph skeleton={item.hand} size={84} />
      <strong lang="kk">{item.word}</strong>
      <span className="kazakh-english">{item.english || 'not translated'}</span>
      <span className="kazakh-shape">
        <Link to={handshapePath(shape)} aria-label={`${shape}, main handshape of ${item.word}`}>
          {shape}
        </Link>{' '}
        in {percent(count / item.hands)} of hands
      </span>
      <a href={`https://www.youtube.com/watch?v=${item.video}`} aria-label={`Video of ${item.word}`}>
        Video
      </a>
    </li>
  );
}

function Words({ words }) {
  const [text, setText] = useState('');
  const [shape, setShape] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const query = useDeferredValue(lower(text.trim()));

  const shapes = useMemo(() => {
    const counts = new Map();
    for (const { shapes: [[id]] } of words) counts.set(id, (counts.get(id) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [words]);
  const found = useMemo(
    () => words.filter((item) => matches(item, query) && (!shape || item.shapes[0][0] === shape)),
    [words, query, shape],
  );

  // A new search starts with a short list again.
  const change = (setter) => (event) => {
    setter(event.target.value);
    setLimit(PAGE_SIZE);
  };

  return (
    <section className="kazakh-section">
      <h2>{formatWords(words.length)}</h2>
      <div className="controls">
        <label className="field">
          Search in Kazakh or English
          <input className="input" type="search" value={text} onChange={change(setText)} />
        </label>
        <label className="field">
          Main handshape
          <select className="select" value={shape} onChange={change(setShape)}>
            <option value="">All</option>
            {shapes.map(([id, count]) => (
              <option key={id} value={id}>
                {id} ({count})
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="kazakh-hint" role="status">
        {found.length === 0
          ? 'No word matches. Try fewer letters or another handshape.'
          : `${formatWords(found.length)}. Each drawing is a real hand from the video, turned upright.`}
      </p>
      <ul className="kazakh-words" role="list" aria-label="Kazakh words">
        {found.slice(0, limit).map((item) => (
          <WordCard key={item.video} item={item} />
        ))}
      </ul>
      {found.length > limit && (
        <button type="button" className="button kazakh-more" onClick={() => setLimit(limit + 4 * PAGE_SIZE)}>
          Show more words
        </button>
      )}
    </section>
  );
}

function Handshapes({ handshapes }) {
  const handshapePath = useHandshapePath();
  const top = handshapes.slice(0, TOP_HANDSHAPES);
  const max = Math.max(...top.flatMap(({ share, others }) => [share, others]));
  const bar = (share, color) => (
    <span className="kazakh-bar">
      <span style={{ width: `${(100 * share) / max}%`, background: color }} />
      <span>{formatPercentFine(100 * share)}</span>
    </span>
  );
  return (
    <section className="kazakh-section">
      <h2>Most used handshapes</h2>
      <p>Share of all hands in the Kazakh videos, next to the average of the 36 sets of the other pages.</p>
      <ul className="legend">
        <li>
          <span className="swatch" style={{ background: 'var(--series-1)' }} />
          Kazakh
        </li>
        <li>
          <span className="swatch" style={{ background: 'var(--muted-mark)' }} />
          Average of 36 sets
        </li>
      </ul>
      <ol className="kazakh-bars" role="list" aria-label="Most used handshapes">
        {top.map(({ id, share, others }) => (
          <li key={id}>
            <Link to={handshapePath(id)}>{id}</Link>
            <div>
              <span className="visually-hidden">Kazakh </span>
              {bar(share, 'var(--series-1)')}
              <span className="visually-hidden">, average </span>
              {bar(others, 'var(--muted-mark)')}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function SimilarSets({ similar }) {
  const { typical, sets } = similar;
  return (
    <section className="kazakh-section">
      <h2>Sets with the most similar handshape use</h2>
      <p>
        1 would mean that every handshape has the same share in both. Two of the other sets typically reach{' '}
        {typical.toFixed(2)}, with one of them cut to as many words as there are here. The margin shows how far a
        value moves when the Kazakh words are drawn again at random.
      </p>
      <SetTable sets={sets.slice(0, TOP_SETS)} caption="The five most similar sets" />
      <details>
        <summary>Show all {sets.length} compared sets</summary>
        <SetTable sets={sets} caption="All sets with at least 1,000 words" />
      </details>
      <p className="kazakh-hint">
        No set stands out as the closest one: other ways of counting put other sets first. Similar handshape use
        does not mean that two sign languages are related or that their words look alike. The Kazakh videos also
        come from another source, with one signer, and that alone can lower the values.
      </p>
    </section>
  );
}

function SetTable({ sets, caption }) {
  return (
    <div className="scroll-x" role="region" aria-label={caption} tabIndex={0}>
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Set</th>
            <th scope="col" className="number">Similarity</th>
            <th scope="col" className="number">Margin</th>
          </tr>
        </thead>
        <tbody>
          {sets.map(({ id, name, similarity, margin }) => (
            <tr key={id}>
              <th scope="row">{name}</th>
              <td className="number">{similarity.toFixed(2)}</td>
              <td className="number">± {margin.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SameMeaning({ agreement }) {
  const { words, sets, observed, chance, p } = agreement;
  return (
    <section className="kazakh-section">
      <h2>Same meaning, same handshape?</h2>
      <p>
        {formatNumber(words)} of the Kazakh words have a clear match among the English words of the other sets. A
        Kazakh word and its match have the same main handshape in{' '}
        <strong>{formatPercentFine(100 * observed)}</strong> of cases. If the handshapes were dealt out to the words
        at random, it would be <strong>{formatPercentFine(100 * chance)}</strong>.
      </p>
      <p className="kazakh-hint">
        An average over {sets} sets.{' '}
        {p < 0.05
          ? 'Random dealing rarely gives such a high number, so the difference is more than luck.'
          : 'Random dealing often gives a number this high, so the difference can be luck.'}
      </p>
    </section>
  );
}

function Content({ data }) {
  const pagePath = usePagePath();
  const words = useMemo(() => [...data.words].sort((a, b) => alphabet.compare(a.word, b.word)), [data]);
  return (
    <>
      <p className="kazakh-note">
        The classes on this page come from this project’s own classifier, for the Kazakh videos and for the 36 sets
        they are compared with. The other pages use the classes that came with the source data. So the numbers here
        differ from theirs, and Kazakh is not part of their counts and charts.
      </p>
      <Words words={words} />
      <Handshapes handshapes={data.handshapes} />
      <SimilarSets similar={data.similar} />
      <SameMeaning agreement={data.agreement} />
      <section className="kazakh-section">
        <h2>Source</h2>
        <p>
          Videos: <a href="http://www.surdo.kz">surdo.kz</a>, a dictionary of Kazakh Sign Language by Saule
          Kudubayeva, Gulmira Yermagambetova and Mais Farkhadov, used with permission. All rights to the videos stay
          with their authors. This project publishes only points of the hands, counts and links.
        </p>
        <p>
          There is one video for each word, so this is one way to sign it, not the only one. The English meanings
          were added by this project and were not checked by a signer. The classes can be wrong: on the source data,
          the classifier repeats the source label in 61% of cases. <a href={METHOD}>How it was made</a>
        </p>
        <p>
          The letters have a page of their own: <Link to={pagePath('/alphabet')}>Kazakh alphabet</Link>.
        </p>
      </section>
    </>
  );
}

export default function Kazakh() {
  const { data, error, loading, retry } = useAsync(loadKazakh, 'kazakh');
  return (
    <main className="page">
      <header className="page-head">
        <h1>Kazakh Sign Language</h1>
        <p>Handshapes in the words of the surdo.kz dictionary, compared with 36 other sets.</p>
      </header>
      {loading && <Loading label="Loading the Kazakh words" />}
      {error && <LoadError error={error} onRetry={retry} />}
      {data && <Content data={data} />}
    </main>
  );
}
