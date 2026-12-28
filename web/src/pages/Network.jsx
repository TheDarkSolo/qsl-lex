import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ChooseLanguage from '../components/ChooseLanguage.jsx';
import LanguagePicker from '../components/LanguagePicker.jsx';
import { LoadError, Loading } from '../components/Status.jsx';
import { MIN_SHARED, TIES_PER_HUB, buildGraph, findWord, frameShape, splitWordParam, wordParam } from '../components/network/graph.js';
import LinkTable from '../components/network/LinkTable.jsx';
import NetworkCanvas from '../components/network/NetworkCanvas.jsx';
import NetworkPanel from '../components/network/NetworkPanel.jsx';
import WordSearch from '../components/network/WordSearch.jsx';
import WordTable from '../components/network/WordTable.jsx';
import { useIndex, useLanguages } from '../lib/data.js';
import { formatNumber, formatWords } from '../lib/format.js';
import { MAX_LANGUAGES, useSelectedLanguages } from '../lib/selection.js';
import './Network.css';

/** Class of the frame around the drawing, null until it has been measured. */
function useFrameShape(element) {
  const [shape, setShape] = useState(null);
  useEffect(() => {
    if (!element) return undefined;
    const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => {
      if (width && height) setShape(frameShape(width, height));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return shape;
}

export default function Network() {
  const { data: index, error, retry } = useIndex();
  return (
    <main className="page network-page">
      <header className="page-head">
        <h1>How words share handshapes</h1>
        <p>Every dot is a word, placed around the handshape it uses most.</p>
      </header>
      {error && <LoadError error={error} onRetry={retry} />}
      {!error && !index && <Loading />}
      {index && <NetworkView index={index} />}
    </main>
  );
}

function NetworkView({ index }) {
  const knownIds = useMemo(() => index.languages.map((language) => language.id), [index]);
  const [languageIds, setLanguageIds] = useSelectedLanguages(knownIds);
  const { data: languages, error, retry } = useLanguages(languageIds);
  const [params, setParams] = useSearchParams();
  const [showTable, setShowTable] = useState(false);
  const [stage, setStage] = useState(null);
  const shape = useFrameShape(stage);
  // How the last selection was made: it decides whether the view and the focus move.
  const [move, setMove] = useState({ focus: null, takeFocus: false });

  const graph = useMemo(
    () => (languages?.length && shape ? buildGraph(languages, index.handshapes, shape) : null),
    [languages, index, shape],
  );
  const wordQuery = params.get('word');
  const shapeQuery = params.get('shape');
  const word = useMemo(() => (graph ? findWord(graph, wordQuery) : null), [graph, wordQuery]);
  const hub = graph && shapeQuery ? graph.hubById(shapeQuery) : null;

  /** Select a word or a hub; null clears the selection. */
  const select = (node, { fly = false, takeFocus = false } = {}) => {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (node?.name) {
          next.set('word', wordParam(node));
        } else {
          next.delete('word');
          if (node) next.set('shape', node.id);
          else next.delete('shape');
        }
        return next;
      },
      { replace: true },
    );
    setMove({ focus: fly ? { word: node?.name ? node : null } : null, takeFocus });
  };
  const close = () => {
    select(null);
    // The close button disappears together with the panel, so the focus needs a new place.
    stage.focus({ preventScroll: true });
  };
  const selectAndFly = (node) => select(node, { fly: true });
  const selectFromList = (node) => select(node, { fly: true, takeFocus: true });

  return (
    <>
      <div className="controls">
        <LanguagePicker languages={index.languages} selected={languageIds} onChange={setLanguageIds} max={MAX_LANGUAGES} />
        <WordSearch graph={graph} onChoose={selectAndFly} />
        <ShapeFilter graph={graph} hub={hub} onChange={selectAndFly} />
        <button type="button" className="button" disabled={!graph} onClick={() => setShowTable(!showTable)}>
          {showTable ? 'Hide table' : 'Show table'}
        </button>
      </div>
      {error && <LoadError error={error} onRetry={retry} />}
      {!languageIds.length && <ChooseLanguage>Choose at least one language to see its network.</ChooseLanguage>}
      {graph && wordQuery && !word && (
        <p role="status">{explainMissingWord(wordQuery, index.languages, languageIds)}</p>
      )}
      {graph && shapeQuery && !hub && (
        <p role="status">No word in the selected languages uses handshape “{shapeQuery}”.</p>
      )}
      {languageIds.length > 0 && !error && (
        <figure className="network-figure">
          {/* The frame is there before the data: its shape decides the layout, and nothing jumps. */}
          <div className="chart network-stage" ref={setStage} tabIndex={-1}>
            {!graph && <Loading label="Loading words" />}
            {graph && (
              <NetworkCanvas
                // The raw value also holds the slots, so new colours start a new drawing.
                key={`${params.get('lang')} ${shape}`}
                graph={graph}
                summary={summarise(graph)}
                word={word}
                hub={hub}
                // A shared link with a word opens on that word.
                initialWord={word}
                focus={move.focus}
                panelOpen={Boolean(word || hub)}
                onSelect={(node) => select(node)}
              />
            )}
            {(word || hub) && (
              <NetworkPanel
                graph={graph}
                word={word}
                hub={hub}
                takeFocus={move.takeFocus}
                onSelect={selectFromList}
                onClose={close}
              />
            )}
          </div>
          {graph && <Caption graph={graph} />}
        </figure>
      )}
      <p className="visually-hidden" role="status">
        {word && `Selected ${word.name}, ${word.language.name}. The details follow the chart.`}
        {!word && hub && `Selected handshape ${hub.id}. The details follow the chart.`}
      </p>
      {graph && showTable && (
        <>
          <LinkTable graph={graph} hub={hub} onSelect={selectFromList} />
          <WordTable graph={graph} hub={hub} onSelect={selectFromList} />
        </>
      )}
    </>
  );
}

/** The word may exist in a chosen language: a link names one language, and that one may be gone. */
function explainMissingWord(value, languages, selectedIds) {
  const [languageId, name] = splitWordParam(value);
  const language = languages.find(({ id }) => id === languageId);
  if (!language) return `“${name}” is not in the selected languages.`;
  if (selectedIds.includes(languageId)) return `“${name}” is not in the ${language.name} set.`;
  return `The address asks for “${name}” in ${language.name}, which is not selected.`;
}

function ShapeFilter({ graph, hub, onChange }) {
  const hubs = graph ? [...graph.hubs].sort((a, b) => b.used - a.used || a.index - b.index) : [];
  return (
    <label className="field">
      Handshape
      <select
        className="select"
        disabled={!graph}
        value={hub?.id ?? ''}
        onChange={(event) => onChange(graph.hubById(event.target.value))}
      >
        <option value="">All handshapes</option>
        {hubs.map((each) => (
          <option key={each.id} value={each.id}>{each.id} ({formatWords(each.used)})</option>
        ))}
      </select>
    </label>
  );
}

function Caption({ graph }) {
  const counts = graph.languages.map((language) => `${language.name} ${formatNumber(language.words.length)}`);
  return (
    <figcaption>
      Dots are words in the colour of their language ({counts.join(', ')}). Circles are handshapes; the area shows how
      many words use them. A line joins handshapes that share more words than chance would give; the thicker it is, the
      stronger the link. Each handshape is joined to its strongest partners, up to {TIES_PER_HUB}, if they share at least{' '}
      {MIN_SHARED} words. Select a word to see its
      handshapes, or a circle to see where its words are.
      <span className="network-touch-hint"> On a touch screen, use two fingers to move and zoom.</span>
    </figcaption>
  );
}

function summarise(graph) {
  const largest = [...graph.hubs].sort((a, b) => b.main - a.main).slice(0, 5);
  const names = graph.languages.map((language) => language.name).join(', ');
  return `Network of ${formatNumber(graph.words.length)} words (${names}) around ${graph.hubs.length} handshapes, with ${graph.ties.length} ${graph.ties.length === 1 ? 'link' : 'links'} between handshapes. ` +
    `Largest groups: ${largest.map((hub) => `${hub.id} with ${formatNumber(hub.main)} words`).join(', ')}. ` +
    'The word search, the handshape list and the table give the same information.';
}
