import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { formatNumber } from '../lib/format.js';
import { slotColor } from '../lib/selection.js';
import './LanguagePicker.css';

const matches = (name, query) => name.toLowerCase().includes(query.trim().toLowerCase());

/** Chips for the selected languages and a searchable list to add or remove them. */
export default function LanguagePicker({ languages = [], selected, onChange, max = 3 }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState(null);
  const root = useRef(null);
  const trigger = useRef(null);
  const popover = useRef(null);
  const list = useRef(null);

  const chosen = selected.map((languageId, position) => ({
    id: languageId,
    name: languages.find((language) => language.id === languageId)?.name ?? languageId,
    color: slotColor(position),
  }));
  const colors = new Map(chosen.map((language) => [language.id, language.color]));
  const full = selected.length >= max;
  const options = languages.filter((language) => matches(language.name, query));
  const active = options.findIndex((language) => language.id === activeId);
  const optionId = (languageId) => `${id}-${languageId}`;

  function openList() {
    setQuery('');
    setActiveId(null);
    setOpen(true);
  }

  function close({ restoreFocus = true } = {}) {
    setOpen(false);
    if (restoreFocus) trigger.current?.focus();
  }

  function toggle(languageId) {
    setActiveId(languageId);
    if (selected.includes(languageId)) onChange(selected.filter((other) => other !== languageId));
    else if (!full) onChange([...selected, languageId]);
  }

  function removeChip(languageId) {
    onChange(selected.filter((other) => other !== languageId));
    // The pressed button disappears, so focus needs a place that stays.
    trigger.current?.focus();
  }

  function moveActive(step) {
    if (!options.length) return;
    const start = active === -1 && step < 0 ? 0 : active;
    setActiveId(options[(start + step + options.length) % options.length].id);
  }

  function onSearchKeyDown(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown') moveActive(1);
    else if (event.key === 'ArrowUp') moveActive(-1);
    else if (event.key === 'Enter') {
      if (active !== -1) toggle(options[active].id);
      else if (query && options.length === 1) toggle(options[0].id);
    } else return;
    event.preventDefault();
  }

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  // The picker can sit anywhere in a row of filters, so pull the list back if it leaves the screen.
  useLayoutEffect(() => {
    if (!open) return;
    const { right } = popover.current.getBoundingClientRect();
    const overflow = right - (document.documentElement.clientWidth - 16);
    if (overflow > 0) popover.current.style.marginInlineStart = `${-overflow}px`;
  }, [open]);

  useEffect(() => {
    if (!open || !activeId) return;
    const option = list.current?.querySelector('[data-active]');
    option?.scrollIntoView?.({ block: 'nearest' });
  }, [open, activeId]);

  return (
    <div
      className="language-picker"
      ref={root}
      role="group"
      aria-labelledby={`${id}-label`}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          close();
        }
      }}
      onBlur={(event) => {
        // Tabbing out closes the list; focus is already where the reader wants it.
        if (open && event.relatedTarget && !root.current.contains(event.relatedTarget)) {
          close({ restoreFocus: false });
        }
      }}
    >
      <span className="language-picker-label" id={`${id}-label`}>
        Languages, {selected.length} of {max} selected
      </span>
      <div className="language-picker-row">
        {chosen.length > 0 && (
          <ul className="language-picker-chips">
            {chosen.map((language) => (
              <li key={language.id} className="language-picker-chip">
                <span className="swatch" style={{ background: language.color }} />
                <span className="language-picker-name">{language.name}</span>
                <button
                  type="button"
                  className="language-picker-remove"
                  aria-label={`Remove ${language.name}`}
                  onClick={() => removeChip(language.id)}
                >
                  <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
                    <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          className="button"
          ref={trigger}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? `${id}-popover` : undefined}
          onClick={() => (open ? close() : openList())}
        >
          Choose languages
        </button>
      </div>

      {open && (
        <div
          className="language-picker-popover"
          id={`${id}-popover`}
          ref={popover}
          role="dialog"
          aria-label="Choose languages"
        >
          <input
            className="input"
            type="text"
            role="combobox"
            aria-label="Search languages"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-controls={`${id}-list`}
            aria-describedby={`${id}-hint`}
            aria-activedescendant={active === -1 ? undefined : optionId(activeId)}
            placeholder="Search languages"
            autoComplete="off"
            spellCheck="false"
            autoFocus
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveId(null);
            }}
            onKeyDown={onSearchKeyDown}
          />
          <p className="language-picker-hint" id={`${id}-hint`} aria-live="polite">
            {full
              ? `${max} of ${max} selected. Remove one to choose another.`
              : `Choose up to ${max}. Selected: ${selected.length}.`}
          </p>
          <ul
            className="language-picker-list"
            id={`${id}-list`}
            ref={list}
            role="listbox"
            aria-label="Languages"
            aria-multiselectable="true"
            hidden={!options.length}
          >
            {options.map((language) => {
              const isSelected = colors.has(language.id);
              return (
                <li
                  key={language.id}
                  id={optionId(language.id)}
                  className="language-picker-option"
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={full && !isSelected}
                  data-active={language.id === activeId || undefined}
                  // Keeps focus in the search field, where the arrow keys work.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => toggle(language.id)}
                >
                  <span className="swatch" style={{ background: colors.get(language.id) }} />
                  <span className="language-picker-name">{language.name}</span>
                  <span className="language-picker-words">{formatNumber(language.words)} words</span>
                </li>
              );
            })}
          </ul>
          {!options.length && <p className="language-picker-hint">No language matches this search.</p>}
          <button type="button" className="button" onClick={() => close()}>
            Done
          </button>
        </div>
      )}
    </div>
  );
}
