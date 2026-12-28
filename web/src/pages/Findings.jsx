import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import Finding from '../components/findings/Finding.jsx';
import PairPlot from '../components/findings/PairPlot.jsx';
import VideoProfile from '../components/findings/VideoProfile.jsx';
import HandGlyph from '../components/HandGlyph.jsx';
import { LoadError, Loading } from '../components/Status.jsx';
import { loadFindings, loadIndex, useAsync } from '../lib/data.js';
import { formatNumber, formatPercentFine } from '../lib/format.js';
import { useHandshapePath, usePagePath, useWordPath } from '../lib/links.js';
import { seriesColor } from '../lib/selection.js';
import './Findings.css';

const METHOD = 'https://github.com/TheDarkSolo/signLanguage/blob/main/docs/FINDINGS.md';

const percent = (share) => formatPercentFine(100 * share);
const times = (ratio) => ratio.toFixed(2);

function CommonHandshapes({ top, shapes }) {
  const handshapePath = useHandshapePath();
  const max = top[0].share;
  return (
    <ol className="findings-bars" role="list" aria-label="Ten most common handshapes">
      {top.map(({ handshape, share, lowest, highest }) => (
        <li key={handshape}>
          <Link to={handshapePath(handshape)}>
            <HandGlyph skeleton={shapes.get(handshape)?.skeleton} size={40} />
            <strong>{handshape}</strong>
            <span className="findings-track">
              <span style={{ width: `${(100 * share) / max}%` }} />
            </span>
            <span className="findings-value">{percent(share)}</span>
            <span className="findings-range">
              {percent(lowest)} to {percent(highest)} in single sets
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

function SameWords({ words, shapes }) {
  const wordPath = useWordPath();
  return (
    <ol className="findings-words" role="list" aria-label="Words with the most agreement">
      {words.map(({ word, handshape, same, sets }) => (
        <li key={word}>
          <Link to={wordPath(word)}>
            <HandGlyph skeleton={shapes.get(handshape)?.skeleton} size={48} />
            <strong>{word}</strong>
            <span>
              {handshape} in {same} of {sets} sets
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

function SpokenPairs({ pairs, total, names }) {
  return (
    <div className="scroll-x" role="region" aria-label="Pairs named after one spoken language" tabIndex={0}>
      <table>
        <thead>
          <tr>
            <th scope="col">Pair</th>
            <th scope="col" className="number">Times chance</th>
            <th scope="col" className="number">Place among {total} pairs</th>
          </tr>
        </thead>
        <tbody>
          {pairs.map((pair) => (
            <tr key={`${pair.a} ${pair.b}`}>
              <th scope="row">
                {names.get(pair.a)} and {names.get(pair.b)}
              </th>
              <td className="number">{times(pair.ratio)}</td>
              <td className="number">{pair.rank}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Results({ index, findings }) {
  const { settings, common, agreement, words, neighbours, spoken, frequency, unusual, pairs } = findings;
  const names = useMemo(() => new Map(index.languages.map(({ id, name }) => [id, name])), [index]);
  const shapes = useMemo(() => new Map(index.handshapes.map((shape) => [shape.id, shape])), [index]);
  const groups = useMemo(
    () => [
      { label: 'Countries with a common land border', mean: neighbours.neighbours, pairs: pairs.filter((pair) => pair.border === true) },
      { label: 'Countries without one', mean: neighbours.others, pairs: pairs.filter((pair) => pair.border === false) },
    ],
    [neighbours, pairs],
  );
  const { example } = frequency;
  const best = words.top[0];
  const last = spoken.pairs.at(-1);
  const unusualName = names.get(unusual.set);

  return (
    <>
      <Finding
        id="findings-common"
        title={`Five handshapes make up ${Math.round(100 * common.share)}% of all hands`}
        text={
          <p>
            The data has {common.handshapes} handshape classes, but every set leans on a few of them. The five most
            common ones cover between {percent(common.lowest)} and {percent(common.highest)} of the hands of a set, and
            each set needs only {common.halfMin} to {common.halfMax} classes to reach one half.
          </p>
        }
        checks="The share stays between 55% and 60% with only confident labels, only the middle of each video, or one handshape for each word."
      >
        <CommonHandshapes top={common.top} shapes={shapes} />
      </Finding>

      <Finding
        id="findings-agreement"
        title="Two sets agree on a word more often than chance, but not often"
        text={
          <>
            <p>
              Take a word that two sets share and look at its most frequent handshape in each. It is the same in{' '}
              {percent(agreement.observed)} of the cases. If the handshapes of each set were dealt out to its words at
              random, it would be {percent(agreement.chance)}.
            </p>
            <p>
              The real number is higher than chance in {agreement.aboveChance} of {agreement.pairs} pairs. It is still
              low: for most words, two sets use different main handshapes.
            </p>
          </>
        }
        checks={`Every check gives the same picture. In ${agreement.beatShuffles99} pairs the real data has more matches than at least 99% of the random shuffles.`}
      >
        <dl className="findings-compare">
          {[
            ['Same main handshape in the data', agreement.observed, 'var(--series-1)'],
            ['Expected by chance', agreement.chance, 'var(--muted-mark)'],
          ].map(([label, share, color]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <span className="findings-track">
                  <span style={{ width: `${(100 * share) / agreement.observed}%`, background: color }} />
                </span>
                <span className="findings-value">{percent(share)}</span>
              </dd>
            </div>
          ))}
        </dl>
      </Finding>

      <Finding
        id="findings-words"
        title="A few words have the same handshape in most sets"
        text={
          <p>
            Of the {formatNumber(words.ranked)} words found in at least {settings.minSets} sets, {words.aboveChance}{' '}
            agree more than chance can explain. The strongest is “{best.word}”: {best.same} of {best.sets} sets use{' '}
            {best.handshape} most. For a typical word the leading handshape is shared by only about{' '}
            {Math.round(100 * words.medianSame)}% of its sets.
          </p>
        }
        checks={`${words.passedAll} words pass every check; these are the first ${words.top.length}. The same handshape does not mean the same sign, because movement and place are not in the data.`}
      >
        <SameWords words={words.top} shapes={shapes} />
      </Finding>

      <Finding
        id="findings-neighbours"
        title="Sets from neighbouring countries agree a little more"
        text={
          <>
            <p>
              Pairs from countries with a common land border agree {times(neighbours.neighbours)} times as often as
              chance. Other pairs agree {times(neighbours.others)} times as often. The two groups overlap a lot, so a
              border says little about one single pair.
            </p>
            <p>These pairs are among the closest {neighbours.topRank} in every check:</p>
            <ul className="findings-pairs">
              {neighbours.alwaysInTop.map((pair) => (
                <li key={`${pair.a} ${pair.b}`}>
                  <Link to={`/bars?lang=${pair.a},${pair.b}`}>
                    {names.get(pair.a)} and {names.get(pair.b)}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        }
        checks={`Shuffling the countries between the sets gives such a difference in fewer than 1 of 1,000 tries (p = ${neighbours.p}). It also stays when the closest pairs are left out. The data does not show the reason: common history, contact or a similar way of filming are all possible.`}
      >
        <PairPlot groups={groups} names={names} />
      </Finding>

      <Finding
        id="findings-spoken"
        title="A common spoken language does not make the signs alike"
        text={
          <p>
            Seven pairs of sets are named after the same spoken language. The two German sets are the closest pair of
            all. {names.get(last.a)} and {names.get(last.b)} are number {last.rank} of {spoken.allPairs}, only a little
            above chance.
          </p>
        }
        checks="The order of the pairs in the middle of the list changes from check to check. The first two and the last one keep their places near the top and the bottom."
      >
        <SpokenPairs pairs={spoken.pairs} total={spoken.allPairs} names={names} />
      </Finding>

      <Finding
        id="findings-frequency"
        title="Similar handshape use does not mean similar words"
        text={
          <p>
            The <Link to={`/similarity?lang=${example.a}`}>Similarity page</Link> compares how often two sets use each
            handshape. That is only loosely linked to agreement on single words (rank correlation{' '}
            {frequency.correlation.toFixed(2)}).
          </p>
        }
        checks={`The correlation is between ${Math.min(...Object.values(frequency.checks).map((check) => check.correlation)).toFixed(2)} and ${frequency.correlation.toFixed(2)} in all checks. The example is the most extreme one among the ten pairs with the most similar use.`}
      >
        <p className="findings-example">
          {names.get(example.a)} and {names.get(example.b)}
        </p>
        <dl className="findings-ranks">
          <div>
            <dt>place by similar handshape use</dt>
            <dd>
              {example.similarityRank} <small>of {spoken.allPairs}</small>
            </dd>
          </div>
          <div>
            <dt>place by the same handshape for the same word</dt>
            <dd>
              {example.rank} <small>of {spoken.allPairs}</small>
            </dd>
          </div>
        </dl>
      </Finding>

      <Finding
        id="findings-unusual"
        title={`${unusualName} stands apart, perhaps because of its videos`}
        text={
          <>
            <p>
              The handshape {unusual.handshape} makes up {percent(unusual.share)} of the hands in this set. In a typical
              set it is {percent(unusual.typical)}, and the next highest set has {percent(unusual.nextHighest)}.
            </p>
            <p>
              The share is highest at the start and the end of the videos, where a hand often rests or moves. So part of
              the difference may come from how these videos were recorded and not from the language.
            </p>
          </>
        }
        checks={`Without the first and last fifth of each video the share falls to ${percent(unusual.checks.middle.share)}, still far above the other sets.`}
      >
        <VideoProfile
          label={`Share of ${unusual.handshape} in ten parts of the video. ${unusualName} is above the typical set in every part.`}
          series={[
            { label: unusualName, color: seriesColor(0), values: unusual.profile.set },
            { label: 'Highest other set', color: seriesColor(1), values: unusual.profile.highestOther },
            { label: 'Typical set', color: seriesColor(2), values: unusual.profile.typical },
          ]}
        />
      </Finding>

      <section className="findings-method">
        <h2>How these results were made</h2>
        <p>
          Words are compared by their main handshape: the class with the most labelled hands. Pairs of sets are compared
          only when both have at least {formatNumber(settings.minWords)} words and share at least{' '}
          {settings.minSharedWords}. That leaves {settings.largeSets} of the {settings.sets} sets.
        </p>
        <p>
          Each result was computed again with only confident labels (confidence of at least {settings.minConfidence}),
          with only the middle of each video, and with both limits together.
        </p>
        <p>
          The labels come from a classifier and can be wrong. Its mistakes can make sets look more or less alike than
          they are. None of these results says that two sign languages are related. The{' '}
          <a href={METHOD}>findings report</a> has the full method.
        </p>
      </section>
    </>
  );
}

export default function Findings() {
  const pagePath = usePagePath();
  const { data, error, loading, retry } = useAsync(
    () => Promise.all([loadIndex(), loadFindings()]),
    'findings',
  );
  return (
    <main className="page findings">
      <header className="page-head">
        <h1>Findings</h1>
        <p>
          What the data says about handshapes in different sign languages, and how sure we can be.{' '}
          <Link to={pagePath('/about')}>About the data</Link>
        </p>
      </header>
      {loading && <Loading label="Loading findings" />}
      {error && <LoadError error={error} onRetry={retry} />}
      {data && <Results index={data[0]} findings={data[1]} />}
    </main>
  );
}
