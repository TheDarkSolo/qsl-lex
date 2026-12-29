import { useEffect, useState } from 'react';

const BASE = `${import.meta.env.BASE_URL}data/`;
const cache = new Map();

/** Fetch a JSON file from public/data once; later calls share the same promise. */
export function loadJson(path) {
  if (!cache.has(path)) {
    const request = fetch(BASE + path).then(
      (response) => {
        if (!response.ok) throw new Error(`Could not load ${path} (HTTP ${response.status})`);
        return response.json();
      },
      // The browser's own text, such as "Failed to fetch", does not say what is missing.
      () => {
        throw new Error(`Could not load ${path}. Check the internet connection.`);
      },
    );
    // A failed request must not be remembered, or "Try again" could never succeed.
    request.catch(() => cache.delete(path));
    cache.set(path, request);
  }
  return cache.get(path);
}

export const loadIndex = () => loadJson('index.json');
export const loadLanguage = (id) => loadJson(`languages/${id}.json`);
export const loadLetter = (letter) => loadJson(`words/${letter}.json`);
export const loadSimilarity = () => loadJson('similarity.json');
export const loadFindings = () => loadJson('findings.json');
export const loadAlphabet = () => loadJson('alphabet.json');
export const loadKazakh = () => loadJson('kazakh.json');
export const clearCache = () => cache.clear();

/**
 * Run an async loader and track its state.
 * `key` identifies the request: the loader runs again only when it changes or on retry().
 */
export function useAsync(loader, key) {
  const [attempt, setAttempt] = useState(0);
  const requestKey = `${key}#${attempt}`;
  const [state, setState] = useState({ requestKey: null, data: null, error: null });

  useEffect(() => {
    let current = true;
    loader().then(
      (data) => current && setState({ requestKey, data, error: null }),
      (error) => current && setState({ requestKey, data: null, error }),
    );
    return () => {
      current = false;
    };
    // The loader is usually an inline function; requestKey says when it really changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey]);

  const settled = state.requestKey === requestKey;
  return {
    data: settled ? state.data : null,
    error: settled ? state.error : null,
    loading: !settled,
    retry: () => setAttempt((n) => n + 1),
  };
}

export const useIndex = () => useAsync(loadIndex, 'index');

/** Load several languages; `data` is an array in the order of `ids`. */
export const useLanguages = (ids) =>
  useAsync(() => Promise.all(ids.map(loadLanguage)), `languages:${ids.join(',')}`);
