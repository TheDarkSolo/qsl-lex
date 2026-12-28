import { formatNumber } from '../../lib/format.js';
import Paged from './Paged.jsx';

const PAGE_SIZE = 50;

/** The same information as the drawing: every word with its handshapes. */
export default function WordTable({ graph, hub, onSelect }) {
  const words = hub ? graph.sorted.filter((word) => word.shapes.some(([index]) => index === hub.index)) : graph.sorted;
  const name = ([index]) => graph.hub(index).id;
  return (
    <section className="network-table" aria-labelledby="network-words-title">
      <h2 id="network-words-title">{hub ? `Words that use ${hub.id}` : 'Words'}</h2>
      <Paged key={hub?.index ?? 'all'} items={words} pageSize={PAGE_SIZE} label="Pages of words">
        {(page) => (
          <div className="scroll-x">
            <table>
              <thead>
                <tr>
                  <th scope="col">Word</th>
                  <th scope="col">Language</th>
                  <th scope="col">Most frequent handshape</th>
                  <th scope="col">Other handshapes</th>
                  <th scope="col" className="number">Labelled hands</th>
                </tr>
              </thead>
              <tbody>
                {page.map((word) => (
                  <tr key={word.id}>
                    <th scope="row">
                      <button type="button" className="network-link" onClick={() => onSelect(word)}>{word.name}</button>
                    </th>
                    <td>{word.language.name}</td>
                    <td>{name(word.shapes[0])}</td>
                    <td>{word.shapes.slice(1).map(name).join(', ') || 'none'}</td>
                    <td className="number">{formatNumber(word.frames)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Paged>
    </section>
  );
}
