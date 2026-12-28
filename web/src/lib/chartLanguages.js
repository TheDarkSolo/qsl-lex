import { useMemo, useState } from 'react';
import { useLanguages } from './data.js';
import { slotColor } from './selection.js';

/**
 * Language files for a chart, in the order of the selection, each with the `color` of its slot.
 * While a newly chosen language loads, the others stay on screen, so the page does not jump.
 * The colour is tied to the language id: the new one can take a slot before the ones on screen.
 */
export function useChartLanguages(selected) {
  const { data, error, loading, retry } = useLanguages(selected);
  const [loaded, setLoaded] = useState([]);
  if (data && data !== loaded) setLoaded(data);

  const languages = useMemo(
    () =>
      selected.flatMap((id, position) => {
        const language = (data ?? loaded).find((each) => each.id === id);
        return language ? [{ ...language, color: slotColor(position) }] : [];
      }),
    [data, loaded, selected],
  );
  return { languages, error, loading, retry };
}
