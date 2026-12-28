import { useId, useRef, useState } from 'react';
import { letterOf, normalizeWord, suggestWords } from './words.js';
import { useWordFile } from './useWordFile.js';
import { NoFileReason } from './NoFileReason.jsx';

/** Search box with suggestions, following the ARIA combobox pattern with a listbox popup. */
export default function WordSearch({ query, onChoose, formRef }) {
  const id = useId();
  const input = useRef(null);
  const [text, setText] = useState(query);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  // The query also changes from outside: a word link on the page, or the back button.
  const [lastQuery, setLastQuery] = useState(query);
  if (query !== lastQuery) {
    setLastQuery(query);
    setText(query);
    setOpen(false);
  }

  const letter = letterOf(text);
  const { list, loading, error, retry } = useWordFile(letter);
  const typed = normalizeWord(text) !== '' || text.trim() !== '';
  const options = suggestWords(list, text);
  const listOpen = open && options.length > 0;
  const optionId = (index) => `${id}-option-${index}`;

  const choose = (word) => {
    setText(word);
    setOpen(false);
    setActive(-1);
    onChoose(word);
  };

  const move = (step) => {
    if (!options.length) return;
    if (!open) {
      setOpen(true);
      setActive(step > 0 ? 0 : options.length - 1);
      return;
    }
    // Position -1 is the text field itself, so the arrows pass through it when they wrap.
    const places = options.length + 1;
    setActive((index) => ((index + 1 + step + places) % places) - 1);
  };

  const onKeyDown = (event) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      move(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter' && listOpen && options[active]) {
      event.preventDefault();
      choose(options[active].word);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      if (open) setOpen(false);
      else setText('');
      setActive(-1);
    }
  };

  let message = null;
  if (typed && open) {
    if (!letter || letter === 'x') message = <NoFileReason letter={letter} />;
    else if (loading) message = `Loading words that start with ${letter}…`;
    else if (error) message = error.message;
    else if (!options.length) message = 'No suggestions. Press Enter to see the closest words.';
  }

  return (
    <form
      ref={formRef}
      className="words-search"
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        choose(text.trim());
      }}
    >
      <div className="field words-search-field">
        <label htmlFor={`${id}-input`}>Word in English</label>
        <div
          className="words-combo"
          onBlur={(event) => {
            if (event.currentTarget.contains(event.relatedTarget)) return;
            setOpen(false);
            setActive(-1);
          }}
        >
          <input
            ref={input}
            id={`${id}-input`}
            className="input"
            type="text"
            role="combobox"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck="false"
            aria-autocomplete="list"
            aria-expanded={listOpen}
            aria-controls={listOpen ? `${id}-list` : undefined}
            aria-activedescendant={listOpen && active >= 0 ? optionId(active) : undefined}
            aria-describedby={`${id}-hint`}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setOpen(true);
              setActive(-1);
            }}
            onClick={() => setOpen(true)}
            onKeyDown={onKeyDown}
          />
          {listOpen && (
            <ul className="words-options" id={`${id}-list`} role="listbox" aria-label="Matching words">
              {options.map((option, index) => (
                <li
                  key={option.word}
                  id={optionId(index)}
                  role="option"
                  aria-selected={index === active}
                  // Keeps the focus in the text field while the mouse picks an option.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(option.word)}
                >
                  <span className="words-option-word">{option.word}</span>
                  <span className="words-option-count">
                    {option.languages} {option.languages === 1 ? 'language' : 'languages'}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {message && (
            <div className="words-options words-message">
              <p>{message}</p>
              {error && (
                <button
                  type="button"
                  className="button"
                  onClick={() => {
                    // The button disappears while loading, so the focus goes back to the field.
                    input.current.focus();
                    retry();
                  }}
                >
                  Try again
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      <button type="submit" className="button button-primary">
        Search
      </button>
      <p className="words-hint" id={`${id}-hint`}>
        Words are written as in the data, without spaces: abilitytowork. Spaces, hyphens and capital
        letters do not matter when you search.
      </p>
      <p className="visually-hidden" role="status">
        {message ??
          (listOpen && `${options.length} ${options.length === 1 ? 'suggestion' : 'suggestions'}`)}
      </p>
    </form>
  );
}
