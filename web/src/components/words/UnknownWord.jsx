import { useEffect } from 'react';
import { closestWords } from './words.js';
import { NoFileReason } from './NoFileReason.jsx';
import WordLink from './WordLink.jsx';

export default function UnknownWord({ query, letter, list, headingRef, onResult }) {
  const title = `No word “${query}”`;
  useEffect(() => onResult(title), [onResult, title]);
  const closest = closestWords(list, query);
  return (
    <section className="words-unknown">
      <h2 ref={headingRef} tabIndex={-1}>{title}</h2>
      {closest.length === 0 ? (
        <p>
          <NoFileReason letter={letter} />
        </p>
      ) : (
        <>
          <p>These words starting with {letter} are spelled most like it:</p>
          <ul className="words-links">
            {closest.map((item) => (
              <li key={item.word}>
                <WordLink word={item.word} />
              </li>
            ))}
          </ul>
        </>
      )}
      <p>
        <WordLink word="">Browse words by letter</WordLink>
      </p>
    </section>
  );
}
