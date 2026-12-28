import { useMemo } from 'react';
import { loadLetter, useAsync } from '../../lib/data.js';
import { LETTERS, listWords } from './words.js';

/** Load the word file of a letter. A letter without a file gives an empty list and no request. */
export function useWordFile(letter) {
  const available = LETTERS.includes(letter);
  const state = useAsync(
    () => (available ? loadLetter(letter) : Promise.resolve({})),
    `words:${letter}`,
  );
  const list = useMemo(() => (state.data ? listWords(state.data) : []), [state.data]);
  return { ...state, list };
}
