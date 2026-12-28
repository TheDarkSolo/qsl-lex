import { useId, useState } from 'react';
import { slotColor } from '../../lib/selection.js';
import { searchWords } from './graph.js';

/** Search box with suggestions, following the ARIA combobox pattern. */
export default function WordSearch({ graph, onChoose }) {
  const id = useId();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(0);
  const matches = open && graph ? searchWords(graph, text) : [];
  const searched = open && graph && text.trim() !== '';

  const choose = (word) => {
    setText(word.name);
    setOpen(false);
    onChoose(word);
  };

  const onKeyDown = (event) => {
    if (event.key === 'Escape' && open) {
      setOpen(false);
      event.stopPropagation();
    } else if (event.key === 'Enter' && matches.length) {
      event.preventDefault();
      choose(matches[current]);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setCurrent(0);
      } else if (matches.length) {
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setCurrent((current + step + matches.length) % matches.length);
      }
    }
  };

  return (
    <div className="field network-search">
      <label htmlFor={`${id}-input`}>Find a word</label>
      <input
        id={`${id}-input`}
        className="input"
        type="text"
        role="combobox"
        autoComplete="off"
        spellCheck="false"
        placeholder="for example, friend"
        aria-autocomplete="list"
        aria-expanded={matches.length > 0}
        aria-controls={`${id}-list`}
        aria-activedescendant={matches.length ? `${id}-${current}` : undefined}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setCurrent(0);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
      />
      <ul id={`${id}-list`} role="listbox" aria-label="Matching words" className="network-options" hidden={!matches.length}>
        {matches.map((word, i) => (
          <li
            key={word.id}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === current}
            // Keeps focus in the input, otherwise blur would close the list before the click.
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => choose(word)}
          >
            <span className="swatch" style={{ background: slotColor(word.slot) }} />
            <span className="network-option-word">{word.name}</span>
            <span className="network-option-language">{word.language.name}</span>
          </li>
        ))}
      </ul>
      {searched && !matches.length && (
        <p className="network-options network-no-match" role="status">No suggestions for “{text.trim()}”.</p>
      )}
    </div>
  );
}
