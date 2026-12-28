import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { LoadError, Loading } from '../components/Status.jsx';
import UnknownWord from '../components/words/UnknownWord.jsx';
import WordResult from '../components/words/WordResult.jsx';
import WordSearch from '../components/words/WordSearch.jsx';
import WordStart from '../components/words/WordStart.jsx';
import { useWordFile } from '../components/words/useWordFile.js';
import { LETTERS, findSpellings, letterOf } from '../components/words/words.js';
import { useIndex } from '../lib/data.js';
import { languageSearch, useWordPath } from '../lib/links.js';
import './Words.css';

/**
 * After a word link the reader starts again at the top, with the focus on the new heading.
 * A search keeps the focus in the search form. Returns refs for the form and for the heading,
 * which can appear later than the query, when its file has loaded.
 */
function useFocusOnResult(query) {
  const form = useRef(null);
  const heading = useRef(null);
  const waiting = useRef(false);
  const lastQuery = useRef(query);

  const focusHeading = useCallback(() => {
    if (!waiting.current || !heading.current) return;
    waiting.current = false;
    heading.current.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (lastQuery.current === query) return;
    lastQuery.current = query;
    waiting.current = !form.current.contains(document.activeElement);
    if (waiting.current) window.scrollTo(0, 0);
    focusHeading();
  }, [query, focusHeading]);
  const headingRef = useCallback(
    (element) => {
      heading.current = element;
      focusHeading();
    },
    [focusHeading],
  );
  return [form, headingRef];
}

function SearchResult({ query, index, headingRef, onResult }) {
  const letter = letterOf(query);
  const { data, list, loading, error, retry } = useWordFile(letter);
  if (loading) return <Loading label="Loading the word" />;
  if (error) return <LoadError error={error} onRetry={retry} />;

  // Only words listed as own keys are ever looked up, so "constructor" cannot reach Object.prototype.
  const [match, ...otherSpellings] = findSpellings(list, query);
  if (!match) {
    return (
      <UnknownWord query={query} letter={letter} list={list} headingRef={headingRef} onResult={onResult} />
    );
  }
  return (
    <WordResult
      key={match.word}
      word={match.word}
      entry={data[match.word]}
      otherSpellings={otherSpellings}
      index={index}
      headingRef={headingRef}
      onResult={onResult}
    />
  );
}

export default function Words() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const wordPath = useWordPath();
  const index = useIndex();
  const query = (params.get('q') ?? '').trim();
  const [form, headingRef] = useFocusOnResult(query);
  const [result, setResult] = useState('');
  const letter = LETTERS.includes(params.get('letter')) ? params.get('letter') : LETTERS[0];

  return (
    <main className="page">
      <header className="page-head">
        <h1>Words</h1>
        <p>Look up a word and see which handshapes each sign language uses for it.</p>
      </header>
      <WordSearch formRef={form} query={query} onChoose={(word) => navigate(wordPath(word))} />
      {/* Always on the page: screen readers miss a status that appears together with its text. */}
      <p className="visually-hidden" role="status">{query && result}</p>
      {index.loading && <Loading />}
      {index.error && <LoadError error={index.error} onRetry={index.retry} />}
      {index.data &&
        (query ? (
          <SearchResult query={query} index={index.data} headingRef={headingRef} onResult={setResult} />
        ) : (
          <WordStart
            headingRef={headingRef}
            letter={letter}
            onLetter={(item) =>
              setParams(
                (previous) => {
                  const next = new URLSearchParams(languageSearch(previous));
                  next.set('letter', item);
                  return next;
                },
                { replace: true },
              )
            }
            handshapes={index.data.handshapes}
          />
        ))}
    </main>
  );
}
