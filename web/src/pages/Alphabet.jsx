import { LoadError, Loading } from '../components/Status.jsx';
import { loadAlphabet, useAsync } from '../lib/data.js';
import { formatNumber, formatPercent } from '../lib/format.js';
import './Alphabet.css';

const METHOD = 'https://github.com/TheDarkSolo/signLanguage/blob/main/docs/ALPHABET.md';
const PAIRS = 6;

const percent = (share) => formatPercent(100 * share);

/** The pairs of letters with the closest outlines, each pair once. */
function closestPairs(letters) {
  const pairs = new Map();
  for (const { letter, nearest } of letters) {
    for (const [other, overlap] of nearest) {
      if (!pairs.has(other + letter)) pairs.set(letter + other, [letter, other, overlap]);
    }
  }
  return [...pairs.values()].sort((a, b) => b[2] - a[2]).slice(0, PAIRS);
}

function Outline({ path, viewBox }) {
  return (
    <svg viewBox={`0 0 ${viewBox} ${viewBox}`} aria-hidden="true">
      <path d={path} fillRule="evenodd" />
    </svg>
  );
}

function Letters({ letters, viewBox }) {
  return (
    <ul className="alphabet-grid" role="list" aria-label="Letters">
      {letters.map(({ letter, moves, outline }) => (
        <li key={letter}>
          <Outline path={outline} viewBox={viewBox} />
          <strong lang="kk">{letter}</strong>
          {moves && <span>with movement</span>}
        </li>
      ))}
    </ul>
  );
}

function Pairs({ letters, viewBox }) {
  const outlines = new Map(letters.map(({ letter, outline }) => [letter, outline]));
  return (
    <ol className="alphabet-pairs" role="list" aria-label="Pairs with the closest outlines">
      {closestPairs(letters).map(([first, second, overlap]) => (
        <li key={first + second}>
          {[first, second].map((letter) => (
            <figure key={letter}>
              <Outline path={outlines.get(letter)} viewBox={viewBox} />
              <figcaption lang="kk">{letter}</figcaption>
            </figure>
          ))}
          <p>{percent(overlap)} overlap</p>
        </li>
      ))}
    </ol>
  );
}

function OverlapTable({ letters }) {
  return (
    <details>
      <summary>Show the numbers for every letter</summary>
      <div className="scroll-x" role="region" aria-label="Overlap table" tabIndex={0}>
        <table>
          <caption>Average overlap of two images of the same letter, and with the three closest letters</caption>
          <thead>
            <tr>
              <th scope="col">Letter</th>
              <th scope="col" className="number">Same letter</th>
              <th scope="col">Closest letters</th>
            </tr>
          </thead>
          <tbody>
            {letters.map(({ letter, own, nearest }) => (
              <tr key={letter}>
                <th scope="row" lang="kk">{letter}</th>
                <td className="number">{percent(own)}</td>
                <td>{nearest.map(([other, overlap]) => `${other} ${percent(overlap)}`).join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function Content({ alphabet }) {
  const { letters, missing, sample, viewBox } = alphabet;
  const moving = letters.filter(({ moves }) => moves).length;
  return (
    <>
      <p className="alphabet-note">
        This is an alphabet, not a language set. It has no signs for words, so it is not part of the counts, the
        charts or the comparison of languages on the other pages.
      </p>

      <section className="alphabet-section">
        <h2>{letters.length} letters</h2>
        <p>
          The source has no images of the letter <span lang="kk">{missing.join(', ')}</span>. {moving} letters are
          signed with a movement, and one picture cannot show it. The source images are mirrored at random, so a
          drawing does not tell which hand signs the letter.
        </p>
        <Letters letters={letters} viewBox={viewBox} />
      </section>

      <section className="alphabet-section">
        <h2>Letters with the closest outlines</h2>
        <p>
          Overlap is the area that two outlines share, divided by the area that they cover together. Each number is
          an average over {formatNumber(sample)} images of each letter. An outline hides the fingers inside it, so
          letters that look close here can be easy to tell apart on a real hand.
        </p>
        <Pairs letters={letters} viewBox={viewBox} />
        <OverlapTable letters={letters} />
      </section>

      <section className="alphabet-section">
        <h2>Source</h2>
        <p>
          Images: <a href="https://doi.org/10.5281/zenodo.22830162">QazSL: A Kazakh Sign Language Fingerspelling Dataset</a>{' '}
          by Nurbol Beisov, Vladimir Jotsov and Nurassyl Kerimbayev, licence{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. This project chose one typical image
          of each letter, smoothed it and traced its outline.
        </p>
        <p>
          The images are black and white shapes of 50 by 50 pixels. Finger positions cannot be read from them
          reliably, so the letters have no hand skeletons and no handshape classes. <a href={METHOD}>How it was made</a>
        </p>
      </section>
    </>
  );
}

export default function Alphabet() {
  const { data, error, loading, retry } = useAsync(loadAlphabet, 'alphabet');
  return (
    <main className="page">
      <header className="page-head">
        <h1>Kazakh alphabet</h1>
        <p>How the letters of the Kazakh alphabet are shown with one hand.</p>
      </header>
      {loading && <Loading label="Loading the alphabet" />}
      {error && <LoadError error={error} onRetry={retry} />}
      {data && <Content alphabet={data} />}
    </main>
  );
}
