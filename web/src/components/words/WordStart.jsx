import { useMemo } from 'react';
import HandGlyph from '../HandGlyph.jsx';
import { LoadError, Loading } from '../Status.jsx';
import { LETTERS, MIN_LANGUAGES_FOR_AGREEMENT, mostAgreedWords, mostSharedWords } from './words.js';
import { useWordFile } from './useWordFile.js';
import WordLink from './WordLink.jsx';

/** What the page shows before a search: two short lists for one letter. */
export default function WordStart({ letter, onLetter, handshapes, headingRef }) {
  const { data, list, loading, error, retry } = useWordFile(letter);
  const agreed = useMemo(() => (data ? mostAgreedWords(data) : []), [data]);

  return (
    <section className="words-start">
      <h2 ref={headingRef} tabIndex={-1}>Words starting with {letter}</h2>
      <div className="words-letters" role="group" aria-label="First letter">
        {LETTERS.map((item) => (
          <button
            key={item}
            type="button"
            className="button"
            aria-pressed={item === letter}
            onClick={() => onLetter(item)}
          >
            {item}
          </button>
        ))}
      </div>
      {loading && <Loading label={`Loading words that start with ${letter}`} />}
      {error && <LoadError error={error} onRetry={retry} />}
      {data && (
        <div className="words-lists">
          <section>
            <h3>Found in the most languages</h3>
            <ol>
              {mostSharedWords(list).map((item) => (
                <li key={item.word}>
                  <WordLink word={item.word} />
                  <span>
                    {item.languages} {item.languages === 1 ? 'language' : 'languages'}
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <section>
            <h3>Most agreement on the main handshape</h3>
            {agreed.length > 0 ? (
              <ol>
                {agreed.map((item) => (
                  <li key={item.word}>
                    <HandGlyph skeleton={handshapes[item.shape].skeleton} size={36} />
                    <WordLink word={item.word} />
                    <span>
                      {item.agree} of {item.languages} use {handshapes[item.shape].id}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p>No word here is shared by enough languages.</p>
            )}
            <p className="words-hint">
              Only words found in {MIN_LANGUAGES_FOR_AGREEMENT} or more languages are compared.
            </p>
          </section>
        </div>
      )}
    </section>
  );
}
