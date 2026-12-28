import { useSearchParams } from 'react-router-dom';

/**
 * The part of the address that every page shares: "?lang=a,b", or '' when it is not set.
 * Links inside the site carry it, so the selected languages survive a visit to another page.
 */
export function languageSearch(params) {
  const languages = params.get('lang');
  return languages === null ? '' : `?${new URLSearchParams({ lang: languages })}`;
}

/** Returns a function that adds the selected languages to the address of a page, such as "/bars". */
export function usePagePath() {
  const [params] = useSearchParams();
  const search = languageSearch(params);
  return (path) => `${path}${search}`;
}

/** Returns a function that gives the address of a handshape page for a class name. */
export function useHandshapePath() {
  const pagePath = usePagePath();
  return (id) => pagePath(`/handshapes/${encodeURIComponent(id)}`);
}

/** Returns a function that gives the address of a word on the Words page; '' is the start page. */
export function useWordPath() {
  const [params] = useSearchParams();
  return (word) => {
    const next = new URLSearchParams(languageSearch(params));
    if (word) next.set('q', word);
    const search = next.toString();
    return search ? `/words?${search}` : '/words';
  };
}
