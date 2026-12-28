import { Link } from 'react-router-dom';
import { Empty, LoadError, Loading } from '../Status.jsx';
import { loadLanguage, useAsync } from '../../lib/data.js';
import { formatNumber } from '../../lib/format.js';
import { useWordPath } from '../../lib/links.js';
import { MIN_FRAMES, exampleWords } from './languageShares.js';

/** `shares` is null until the language comparison is loaded; then the list shows word counts. */
export default function ExampleWords({ languages, languageId, handshapeIndex, shares, onChange }) {
  const wordPath = useWordPath();
  const { data, error, loading, retry } = useAsync(
    () => loadLanguage(languageId),
    `examples:${languageId}`,
  );
  const using = new Map(shares?.map((row) => [row.id, row.using]));
  const name = languages.find((language) => language.id === languageId).name;
  const examples = data && exampleWords(data, handshapeIndex);

  return (
    <section className="handshapes-section" aria-labelledby="handshapes-examples">
      <h2 id="handshapes-examples" tabIndex={-1}>Example words</h2>
      <label className="field handshapes-language">
        Language
        <select className="select" value={languageId} onChange={(event) => onChange(event.target.value)}>
          {languages.map((language) => (
            <option key={language.id} value={language.id}>
              {language.name}
              {using.has(language.id) && ` (${formatNumber(using.get(language.id))})`}
            </option>
          ))}
        </select>
      </label>
      {loading && <Loading label="Loading words" />}
      {error && <LoadError error={error} onRetry={retry} />}
      {examples?.count === 0 && (
        <Empty>
          No word in the {name} set has this class among its five most frequent handshapes. Try
          another language; the comparison above can show where the class is used.
        </Empty>
      )}
      {examples?.count > 0 && (
        <>
          <p className="handshapes-note">
            {examples.count === 1
              ? `One word in the ${name} set uses this class.`
              : `${formatNumber(examples.count)} words in the ${name} set use this class.`}{' '}
            {examples.count > examples.words.length + examples.leftOut
              ? `Here are ${examples.words.length} where it takes the largest part, words with at least ${MIN_FRAMES} such hands first. `
              : examples.leftOut > 0 && 'Offensive words are left out of this list. '}
            {examples.words.length > 0 &&
              'The numbers are hands labelled with this class, out of all labelled hands of the word.'}
          </p>
          <ul className="handshapes-words">
            {examples.words.map(({ word, frames, total }) => (
              <li key={word}>
                <Link to={wordPath(word)}>{word}</Link>
                <span>
                  {formatNumber(frames)} of {formatNumber(total)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
