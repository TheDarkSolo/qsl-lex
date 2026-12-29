import { Link } from 'react-router-dom';
import { LoadError, Loading } from '../components/Status.jsx';
import { useIndex } from '../lib/data.js';
import { formatNumber, formatPercent } from '../lib/format.js';
import { useHandshapePath, usePagePath } from '../lib/links.js';
import './About.css';

// The classes drawn in the team's 2024 presentation, described from those drawings.
const ILLUSTRATED = [
  ['ek', 'Flat upright hand, four fingers together, thumb across the palm'],
  ['eka', 'Fingers together, bent at the knuckles'],
  ['gk', 'Index and middle fingers extended together'],
  ['hk', 'Index and middle fingers extended and spread'],
];

const SOURCES = [
  ['https://www.spreadthesign.com', 'Spread the Sign', 'the online dictionary the sign videos come from'],
  ['https://doi.org/10.5281/zenodo.22830162', 'QazSL', 'the images behind the Kazakh alphabet, licence CC BY 4.0'],
  ['https://asl-lex.org/visualization/', 'ASL-LEX', 'the visual lexicon of American Sign Language that this project follows'],
  [
    'https://aclanthology.org/2022.signlang-1.23',
    'ISL-LEX v.1: An Online Lexical Resource of Israeli Sign Language',
    'Morgan, Sandler, Stamp and Novogrodsky, LREC 2022 workshop on sign languages',
  ],
  ['https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker', 'MediaPipe Hands', 'finds 21 points on each hand'],
  ['https://d3js.org', 'D3', 'layouts and scales of the charts'],
];

function Section({ title, children }) {
  return (
    <section className="about-section">
      <h2>{title}</h2>
      <div className="about-body">{children}</div>
    </section>
  );
}

function LanguageTable({ languages, totals }) {
  const rows = [...languages].sort((a, b) => b.records - a.records || a.name.localeCompare(b.name));
  return (
    <div className="scroll-x about-table" role="region" aria-label="Language sets table" tabIndex={0}>
      <table>
        <caption>Labelled hands and words per language set, largest first</caption>
        <thead>
          <tr>
            <th scope="col">Language set</th>
            <th scope="col" className="number">Labelled hands</th>
            <th scope="col" className="number">Words</th>
            <th scope="col" className="number">Share of all words</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((language) => (
            <tr key={language.id}>
              <th scope="row">{language.name}</th>
              <td className="number">{formatNumber(language.records)}</td>
              <td className="number">{formatNumber(language.words)}</td>
              <td className="number">{formatPercent((100 * language.words) / totals.words)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DataSummary({ index }) {
  const { totals, languages } = index;
  const bySize = [...languages].sort((a, b) => b.records - a.records);
  const largest = bySize[0];
  const smallest = bySize.at(-1);
  return (
    <>
      <p>
        The source files hold {formatNumber(totals.rawRecords)} labelled hands. After exact duplicates are removed,{' '}
        {formatNumber(totals.records)} are left, in {totals.languages} language sets and{' '}
        {formatNumber(totals.words)} different words.
      </p>
      <p>
        The sets differ a lot in size: {largest.name} has {formatNumber(largest.records)} labelled hands and{' '}
        {smallest.name} has {formatNumber(smallest.records)}. Compare shares rather than counts, and treat the
        smallest sets with care.
      </p>
      <LanguageTable languages={languages} totals={totals} />
    </>
  );
}

export default function About() {
  const { data: index, error, loading, retry } = useIndex();
  const handshapePath = useHandshapePath();
  const pagePath = usePagePath();

  return (
    <main className="page about">
      <header className="page-head">
        <h1>About QSL-LEX</h1>
        <p>A Nazarbayev University senior project.</p>
      </header>

      <Section title="The project">
        <p>
          A sign combines a handshape with a place, a movement and more. QSL-LEX looks at the handshape only.
          It shows which handshapes each sign language uses, how often, and in which words, so that languages can be
          compared. The team set out to help people with hearing loss in Kazakhstan by finding similarities between
          sign languages.
        </p>
      </Section>

      <Section title="How the data was made">
        <ol className="about-steps">
          <li>
            <strong>Videos.</strong> Each video shows the sign for one word in one sign language.
          </li>
          <li>
            <strong>Frames.</strong> The video is split into still images.
          </li>
          <li>
            <strong>Keypoints.</strong> MediaPipe finds 21 points on every visible hand. The points are moved so that
            the wrist is at zero, and scaled so that hand size does not matter.
          </li>
          <li>
            <strong>Handshape.</strong> A classifier made by the supervisors’ research group gives each hand a class and a
            confidence.
          </li>
          <li>
            <strong>Counts.</strong> This project removes exact duplicates, counts classes per word and language, and
            draws the charts from the counts.
          </li>
        </ol>
        <p>The keypoints and labels came from the research group. A labelled hand is one hand in one frame, not one sign.</p>
      </Section>

      <Section title="What a handshape class is">
        <p>
          A class is a hand position. The team’s 2024 presentation illustrated four of them:
        </p>
        <dl className="about-shapes">
          {ILLUSTRATED.map(([id, description]) => (
            <div key={id}>
              <dt>
                <Link to={handshapePath(id)}>{id}</Link>
              </dt>
              <dd>{description}</dd>
            </div>
          ))}
        </dl>
        <p>
          The naming scheme of the other {index ? index.totals.handshapes - ILLUSTRATED.length : 'classes'} is not
          documented, so this site does not explain names such as ej or ijb1. It shows{' '}
          <Link to={pagePath('/handshapes')}>a sample skeleton of each class</Link> instead. A sample is one hand, not a definition:
          hands of one class can be left or right and point in any direction, so it can differ from the usual form.
          Samples are turned upright and may be mirrored. The site also names the fingers that look extended. It reads
          them from the flat picture, so a finger that points at the camera or is half bent can be read wrongly.
        </p>
      </Section>

      <Section title="The data in numbers">
        {loading && <Loading />}
        {error && <LoadError error={error} onRetry={retry} />}
        {index && <DataSummary index={index} />}
      </Section>

      <Section title="Limits">
        <ul className="about-list">
          <li>
            <strong>There is no Kazakh language set.</strong> The 2024 demo showed the Russian (Belarus) set under
            the name Kazakh. This version uses the source name. The{' '}
            <Link to={pagePath('/alphabet')}>Kazakh alphabet</Link> comes from another source and has letters only.
          </li>
          <li>
            <strong>Labels come from a classifier, not from people.</strong> Every label has a confidence of at least
            0.5. How often the labels are right has not been measured against human annotation.
          </li>
          <li>
            <strong>Words that start with X are missing.</strong> The labelled X file is a copy of the Z file.
          </li>
          <li>
            <strong>Longer videos count more.</strong> Hands are counted per frame, so a slow sign adds more than a
            fast one.
          </li>
          <li>
            <strong>Every frame counts,</strong> including frames where the hand may be moving into or out of the sign.
          </li>
          <li>
            <strong>Only handshape is compared.</strong> Similar handshape use does not mean that two languages are
            related or that their signers understand each other. Differences in how the videos were recorded can also
            change the values.
          </li>
          <li>
            <strong>Some classes are very rare.</strong> A few have under a hundred labelled hands in total.
          </li>
          <li>
            <strong>The source word list contains some offensive words.</strong> They are kept in the data but not suggested.
          </li>
        </ul>
        <p>
          The{' '}
          <a href="https://github.com/TheDarkSolo/signLanguage/blob/main/docs/DATA.md">data quality report</a> has the
          numbers and the method behind each of them.
        </p>
      </Section>

      <Section title="Expert review">
        <p>
          In 2024 an expert evaluated the first version. The comments in favour were its design and that it opens
          potential research areas. There were two against, and this version addresses both.
        </p>
        <dl className="about-review">
          <div>
            <dt>Load time</dt>
            <dd>The first version loaded one file of 18.8 MB. Now each language is a separate file of up to 400 KB.</dd>
          </div>
          <div>
            <dt>No information on what the classes represent</dt>
            <dd>Classes are now drawn as hand skeletons taken from the data.</dd>
          </div>
        </dl>
      </Section>

      <Section title="People">
        <dl className="about-people">
          <div>
            <dt>Team</dt>
            <dd>Nurtore Amangeldi, Aslanbay Myrkalykov, Yerslan Shakenov, Ayan Zhapsar</dd>
          </div>
          <div>
            <dt>Supervisors</dt>
            <dd>Anara Sandygulova, Medet Mukushev</dd>
          </div>
        </dl>
      </Section>

      <Section title="Sources and rights">
        <ul className="about-list">
          {SOURCES.map(([href, name, note]) => (
            <li key={href}>
              <a href={href}>{name}</a>: {note}.
            </li>
          ))}
        </ul>
        <p>
          The videos, keypoints and labels belong to their owners and are not part of this repository. It holds only
          aggregated counts, one sample skeleton per class and the outlines of the Kazakh letters.
        </p>
      </Section>
    </main>
  );
}
