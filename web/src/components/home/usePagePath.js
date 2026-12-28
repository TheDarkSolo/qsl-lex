import { useSearchParams } from 'react-router-dom';
import { languageSearch } from '../../lib/links.js';

/** Returns a function that gives the address of a page and keeps the selected languages. */
export function usePagePath() {
  const [params] = useSearchParams();
  const search = languageSearch(params);
  return (pathname) => pathname + search;
}
