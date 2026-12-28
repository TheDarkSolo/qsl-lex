import { useEffect, useState } from 'react';
import { wordsPerHandshape } from '../../lib/counts.js';
import { loadLanguage } from '../../lib/data.js';

const PARALLEL_REQUESTS = 6;
const START = { loaded: 0, rows: null, error: null };

/**
 * Loads every language file, but only once `enabled` is true, and counts words per handshape.
 * `loaded` grows file by file so the page can show progress.
 */
export function useLanguageCounts(languages, handshapeCount, enabled) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState(START);

  useEffect(() => {
    if (!enabled) return undefined;
    let current = true;
    const rows = new Array(languages.length);
    let next = 0;
    let loaded = 0;

    async function worker() {
      while (current && next < languages.length) {
        const position = next;
        next += 1;
        const { id, name } = languages[position];
        const language = await loadLanguage(id);
        rows[position] = {
          id,
          name,
          words: language.words.length,
          counts: wordsPerHandshape(language, handshapeCount),
        };
        loaded += 1;
        if (current) setState({ loaded, rows: null, error: null });
      }
    }

    Promise.all(Array.from({ length: PARALLEL_REQUESTS }, worker)).then(
      () => current && setState({ loaded, rows, error: null }),
      (error) => {
        if (current) setState({ loaded, rows: null, error });
        // The other workers should not go on and overwrite the error.
        current = false;
      },
    );
    return () => {
      current = false;
    };
  }, [enabled, languages, handshapeCount, attempt]);

  const retry = () => {
    setState(START);
    setAttempt((n) => n + 1);
  };
  return { ...state, retry };
}
