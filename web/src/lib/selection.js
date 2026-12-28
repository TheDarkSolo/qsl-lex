import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

export const MAX_LANGUAGES = 3;
export const DEFAULT_LANGUAGES = ['turkish'];

// Slot held by each selected language, by position in the selection. Always a permutation of all
// slots, so two positions never share a colour. There is one selection per page (the URL), and
// useSelectedLanguages refreshes this before the page asks for colours.
let slotOfPosition = [0, 1, 2];

const seriesToken = (slot) => `--series-${slot + 1}`;

/** Colour of a fixed slot, for pictures that do not follow the selection. */
export const seriesColor = (slot) => `var(${seriesToken(slot)})`;

/** Name of the CSS variable behind slotColor(), for a canvas, which cannot use var(). */
export const slotToken = (position) => seriesToken(slotOfPosition[position] ?? position);

/**
 * Colour of the language at this position in the selection.
 * A language keeps its colour until it is removed, even if one before it goes away.
 */
export const slotColor = (position) => `var(${slotToken(position)})`;

/** Put each new id into the lowest free slot; ids that do not fit are dropped. */
function fillFreeSlots(slots, ids) {
  for (const id of ids) {
    const free = slots.indexOf(null);
    if (free === -1) break;
    if (!slots.includes(id)) slots[free] = id;
  }
  return slots;
}

/**
 * Parse "a,,c" into one entry per slot: ['a', null, 'c'].
 * An empty place is a slot whose language was removed.
 */
export function parseSlots(value, knownIds) {
  const ids = (value ?? '').split(',').map((id) => (id && (knownIds?.includes(id) ?? true) ? id : null));
  const slots = new Array(MAX_LANGUAGES).fill(null);
  ids.slice(0, MAX_LANGUAGES).forEach((id, slot) => {
    if (!slots.includes(id)) slots[slot] = id;
  });
  return fillFreeSlots(slots, ids.slice(MAX_LANGUAGES).filter(Boolean));
}

/** Parse "a,b,c" into at most MAX_LANGUAGES known, unique ids. */
export const parseLanguages = (value, knownIds) => parseSlots(value, knownIds).filter(Boolean);

/** Apply a new selection: languages that stay keep their slot, new ones take the free slots. */
export function assignSlots(slots, ids) {
  const kept = slots.map((id) => (ids.includes(id) ? id : null));
  return fillFreeSlots(kept, ids);
}

const readSlots = (raw, knownIds) => parseSlots(raw ?? DEFAULT_LANGUAGES.join(','), knownIds);
const writeSlots = (slots) => slots.map((id) => id ?? '').join(',').replace(/,+$/, '');

/**
 * Selected languages in slot order, kept in the URL (?lang=a,b) so every view can be shared.
 * An absent parameter means the default; an empty one means nothing is selected.
 */
export function useSelectedLanguages(knownIds) {
  const [params, setParams] = useSearchParams();
  const raw = params.get('lang');
  const known = knownIds?.join(',');
  const slots = useMemo(() => readSlots(raw, known?.split(',')), [raw, known]);
  const selected = useMemo(() => slots.filter(Boolean), [slots]);

  const used = slots.flatMap((id, slot) => (id ? [slot] : []));
  const free = slots.flatMap((id, slot) => (id ? [] : [slot]));
  slotOfPosition = [...used, ...free];

  const setSelected = useCallback(
    (ids) =>
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          next.set('lang', writeSlots(assignSlots(readSlots(previous.get('lang')), ids)));
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  return [selected, setSelected];
}
