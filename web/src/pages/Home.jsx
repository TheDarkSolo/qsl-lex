import { useRef } from 'react';
import { Link } from 'react-router-dom';
import HandField from '../components/home/HandField.jsx';
import Hero from '../components/home/Hero.jsx';
import Method from '../components/home/Method.jsx';
import PopularClasses from '../components/home/PopularClasses.jsx';
import Portraits from '../components/home/Portraits.jsx';
import {
  BarsPreview, HandshapesPreview, NETWORK_WORDS, NetworkPreview, SimilarityPreview, WordPreview,
} from '../components/home/Previews.jsx';
import Team from '../components/home/Team.jsx';
import { usePagePath } from '../components/home/usePagePath.js';
import { LoadError, Loading } from '../components/Status.jsx';
import { loadLetter, loadSimilarity, useAsync, useIndex, useLanguages } from '../lib/data.js';
import { formatNumber } from '../lib/format.js';
import { seriesColor } from '../lib/selection.js';
import './Home.css';

// The two smallest sets that still hold hundreds of words, so the page stays light.
const PREVIEW_LANGUAGES = ['spanish-mexico', 'international-signs'];
const WORD = 'yellow';
const WORD_LANGUAGES = ['turkish', 'ukrainian', 'chinese-china', 'swedish-sweden'];
const METHOD_LANGUAGE = 'russian-russia';

function Tool({ to, name, question, caption, className = '', children }) {
  const pagePath = usePagePath();
  return (
    <li className={`home-tool ${className}`}>
      <Link to={pagePath(to)}>
        <div className="home-preview">{children}</div>
        <h3>{name}</h3>
        <p>{question}</p>
      </Link>
      {caption && <p className="home-caption">{caption}</p>}
    </li>
  );
}

function wordEntries(letter, index, ids) {
  const byLanguage = letter?.[WORD] ?? {};
  return ids
    .filter((id) => index.handshapes[byLanguage[id]?.[1][0]?.[0]]?.skeleton)
    .map((id) => ({
      word: WORD,
      language: index.languages.find((language) => language.id === id),
      shapes: byLanguage[id][1],
    }))
    .filter((entry) => entry.language);
}

function Tools({ index }) {
  const pagePath = usePagePath();
  const { totals, handshapes } = index;
  // The page is complete without these: a preview that cannot load is left out, its link stays.
  const languages = useLanguages(PREVIEW_LANGUAGES).data;
  const similarity = useAsync(loadSimilarity, 'similarity').data;
  const letter = useAsync(() => loadLetter(WORD[0]), `letter:${WORD[0]}`).data;
  const entries = wordEntries(letter, index, WORD_LANGUAGES);
  const [example] = wordEntries(letter, index, [METHOD_LANGUAGE]);

  return (
    <>
      <PopularClasses handshapes={handshapes} total={totals.records} />

      <section className="home-inner home-section">
        <h2>Five more ways to look at the same hands</h2>
        <ul className="home-tools">
          <Tool
            to="/network"
            name="Network"
            question="Which words share a handshape?"
            className="is-wide is-tall"
            caption={
              languages &&
              `${languages[0].name}: the ${NETWORK_WORDS} words with the most hands (small dots), joined to their top two handshapes (large dots).`
            }
          >
            {languages && <NetworkPreview language={languages[0]} />}
          </Tool>
          <Tool
            to="/similarity"
            name="Similarity"
            question="Which languages use handshapes in the same proportions?"
            className="is-tall"
            caption={similarity && 'One square for every pair of language sets. The more it stands out, the more alike they are.'}
          >
            {similarity && <SimilarityPreview similarity={similarity} />}
          </Tool>
          <Tool
            to="/bars"
            name="Bars"
            question="How much more does one language use a handshape than another?"
            className="is-wide"
            caption={
              languages && (
                <>
                  Share of words with each of 12 common handshapes:{' '}
                  {languages.map((language, slot) => (
                    <span key={language.id} className="home-key">
                      <span className="swatch" style={{ background: seriesColor(slot) }} />
                      {language.name}
                    </span>
                  ))}
                </>
              )
            }
          >
            {languages && <BarsPreview languages={languages} handshapes={handshapes} />}
          </Tool>
          <Tool
            to="/words"
            name="Words"
            question="Which handshapes does one word use in different languages?"
            caption={entries.length > 0 && `The most frequent handshape of the word “${WORD}” in ${entries.length} languages.`}
          >
            {entries.length > 0 && <WordPreview entries={entries} handshapes={handshapes} />}
          </Tool>
          <Tool
            to="/handshapes"
            name="Handshapes"
            question="What does each handshape class look like?"
            className="is-full"
            caption="The 24 most common classes, each drawn from a real hand in the data."
          >
            <HandshapesPreview handshapes={handshapes} />
          </Tool>
        </ul>
        <p className="home-findings">
          <Link className="button button-primary" to={pagePath('/findings')}>
            See what the data shows
          </Link>
        </p>
      </section>

      {example && (
        <section className="home-method">
          <div className="home-inner home-section">
            <h2>From a video to a number</h2>
            <Method handshapes={handshapes} example={example} />
            <p className="home-note">
              The classes were set by a classifier, not by people, so they can be wrong. <Link to={pagePath('/about')}>About the data</Link>
            </p>
          </div>
        </section>
      )}
    </>
  );
}

function Explore({ index, error, loading, retry }) {
  const pagePath = usePagePath();
  const totals = index?.totals;
  const figures = totals && [
    [totals.rawRecords, `labelled hands in the source files, ${formatNumber(totals.records)} without duplicates`],
    [totals.handshapes, 'handshape classes'],
    [totals.words, 'different words'],
  ];
  return (
    <section className="home-explore">
      <div className="home-inner">
        <div className="home-explore-top">
          <div className="home-intro">
            <h2>
              Compare handshapes across {!error && <span className="home-count">{totals?.languages}</span>} sign languages
            </h2>
            <p>See which hand forms each language uses most, and which words and languages share them.</p>
            <p className="home-aside">
              One of the sets is International Signs. There is no Kazakh set yet, because that needs videos of Kazakh
              signs for words. The letters are here: <Link to={pagePath('/alphabet')}>see the Kazakh alphabet</Link>.
            </p>
            <p>
              <Link className="button button-primary" to={pagePath('/handshapes')}>
                Browse the handshapes
              </Link>
            </p>
          </div>
          <div className="home-picture">
            {loading && <Loading />}
            {error && <LoadError error={error} onRetry={retry} />}
            {index && <HandField handshapes={index.handshapes} />}
          </div>
        </div>
        {figures && (
          <dl className="home-figures">
            {figures.map(([value, label]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{formatNumber(value)}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}

export default function Home() {
  const { data: index, error, loading, retry } = useIndex();
  const pagePath = usePagePath();
  const about = useRef(null);

  const showAbout = () => {
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    about.current.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
    about.current.focus({ preventScroll: true });
  };

  return (
    <main className="home">
      <Hero onContinue={showAbout} />

      <section className="home-about" ref={about} tabIndex={-1}>
        <div className="home-inner">
          <h2>About the project</h2>
          <div>
            <p>
              The team is building a research project that visualizes data from many sign languages. Seeing how the
              languages are alike and how they differ helps to form hypotheses about them.
            </p>
            <p>
              The data is shown in several kinds of charts. The <Link to={pagePath('/bubbles')}>bubble chart</Link>{' '}
              shows how popular each handshape class is in different languages. The{' '}
              <Link to={pagePath('/network')}>network diagram</Link> shows the links between handshapes and words. The{' '}
              <Link to={pagePath('/bars')}>bar chart</Link> puts the classes in order, from the most frequent to the
              rarest.
            </p>
          </div>
        </div>
      </section>

      <Portraits />
      <Explore index={index} error={error} loading={loading} retry={retry} />
      {index && <Tools index={index} />}
      <Team />
    </main>
  );
}
