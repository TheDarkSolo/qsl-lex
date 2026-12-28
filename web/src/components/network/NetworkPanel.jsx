import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import HandGlyph from '../HandGlyph.jsx';
import { formatNumber, formatPercent, formatWords } from '../../lib/format.js';
import { useHandshapePath, useWordPath } from '../../lib/links.js';
import { slotColor } from '../../lib/selection.js';
import Paged from './Paged.jsx';

const PAGE_SIZE = 25;
const PARTNERS = 5;

/** Details of the selected word, or of the selected handshape when there is no word. */
export default function NetworkPanel({ graph, word, hub, takeFocus, onSelect, onClose }) {
  const heading = useRef(null);
  const selected = word ?? hub;

  // A choice made inside the panel or the table removes the button that had the focus.
  useEffect(() => {
    if (takeFocus) heading.current.focus();
  }, [selected, takeFocus]);

  return (
    <section
      className="network-panel"
      aria-label={word ? 'Selected word' : 'Selected handshape'}
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
    >
      <div className="network-panel-head">
        <h2 ref={heading} tabIndex={-1}>{word ? word.name : hub.id}</h2>
        <button type="button" className="button" aria-label="Close details" onClick={onClose}>×</button>
      </div>
      {word ? (
        <WordDetails key={word.id} graph={graph} word={word} hub={hub} onSelect={onSelect} />
      ) : (
        <HubDetails key={hub.index} graph={graph} hub={hub} onSelect={onSelect} />
      )}
    </section>
  );
}

function WordDetails({ graph, word, hub, onSelect }) {
  const twins = graph.twins(word);
  const wordPath = useWordPath();
  return (
    <>
      <p className="network-language">
        <span className="swatch" style={{ background: slotColor(word.slot) }} />
        {word.language.name}
      </p>
      <p>{formatNumber(word.frames)} labelled hands. <Link to={wordPath(word.name)}>Compare this word in all languages</Link></p>
      <h3>Handshapes</h3>
      <ul className="network-shapes">
        {word.shapes.map(([index, frames]) => {
          const shape = graph.hub(index);
          return (
            <li key={index}>
              <button type="button" className="network-shape" onClick={() => onSelect(shape)}>
                <HandGlyph skeleton={shape.skeleton} size={56} />
                <strong>{shape.id}</strong>
                <span>{formatNumber(frames)} ({formatPercent((100 * frames) / word.frames)})</span>
              </button>
            </li>
          );
        })}
      </ul>
      <h3>Words with the same handshapes ({formatNumber(twins.length)})</h3>
      {twins.length ? (
        <WordList words={twins} label="Pages of words with the same handshapes" onSelect={onSelect} />
      ) : (
        <p>No other word in the selected languages has exactly this set.</p>
      )}
      {hub && (
        <button type="button" className="button" onClick={() => onSelect(hub)}>Back to handshape {hub.id}</button>
      )}
    </>
  );
}

function HubDetails({ graph, hub, onSelect }) {
  const words = graph.wordsUsing(hub.index);
  const handshapePath = useHandshapePath();
  const partners = graph.hubs
    .filter((other) => other !== hub && graph.shared(hub.index, other.index))
    .sort((a, b) => graph.shared(hub.index, b.index) - graph.shared(hub.index, a.index))
    .slice(0, PARTNERS);
  return (
    <>
      <div className="network-hub-summary">
        <HandGlyph skeleton={hub.skeleton} size={96} title={`Hand skeleton of handshape ${hub.id}`} />
        <p>
          Used by {formatWords(hub.used)}. It is the most frequent handshape of{' '}
          {formatWords(hub.main)}. <Link to={handshapePath(hub.id)}>About this handshape</Link>
        </p>
      </div>
      {partners.length > 0 && (
        <>
          <h3>Most often in the same words</h3>
          <ul className="network-partners">
            {partners.map((other) => (
              <li key={other.index}>
                <button type="button" className="network-row" onClick={() => onSelect(other)}>
                  <strong>{other.id}</strong>
                  <span>{formatWords(graph.shared(hub.index, other.index))}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3>Words</h3>
      <WordList words={words} label={`Pages of words that use ${hub.id}`} onSelect={onSelect} />
    </>
  );
}

function WordList({ words, label, onSelect }) {
  return (
    <Paged items={words} pageSize={PAGE_SIZE} label={label}>
      {(page) => (
        <ul className="network-words">
          {page.map((word) => (
            <li key={word.id}>
              <button type="button" className="network-row" onClick={() => onSelect(word)}>
                <span className="swatch" style={{ background: slotColor(word.slot) }} />
                <span className="network-row-word">{word.name}</span>
                <span>{word.language.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Paged>
  );
}
