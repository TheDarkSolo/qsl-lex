import { formatNumber } from '../../lib/format.js';
import Paged from './Paged.jsx';

const PAGE_SIZE = 15;
const oneDecimal = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** The lines between handshapes as numbers, strongest first. */
export default function LinkTable({ graph, hub, onSelect }) {
  const ties = hub ? graph.tiesOf(hub) : graph.ties;
  const button = (node) => (
    <button type="button" className="network-link" onClick={() => onSelect(node)}>{node.id}</button>
  );
  return (
    <section className="network-table" aria-labelledby="network-links-title">
      <h2 id="network-links-title">{hub ? `Links of ${hub.id}` : 'Links between handshapes'}</h2>
      <p>
        By chance is the number of shared words expected from how common the two handshapes are. Strength is the
        difference between the two counts, divided by the square root of the expected one.
      </p>
      {ties.length === 0 && (
        <p>
          {hub ? 'This handshape has no link: it shares' : 'There are no links: the handshapes share'} too few words with
          {hub ? ' any other.' : ' each other.'}
        </p>
      )}
      {ties.length > 0 && (
        <Paged key={hub?.index ?? 'all'} items={ties} pageSize={PAGE_SIZE} label="Pages of links">
          {(page) => (
            <div className="scroll-x">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Handshape</th>
                    <th scope="col">Linked to</th>
                    <th scope="col" className="number">Shared words</th>
                    <th scope="col" className="number">By chance</th>
                    <th scope="col" className="number">Strength</th>
                  </tr>
                </thead>
                <tbody>
                  {page.map(({ from, to, shared, expected, strength }) => (
                    <tr key={`${from.index}-${to.index}`}>
                      <th scope="row">{button(to === hub ? to : from)}</th>
                      <td>{button(to === hub ? from : to)}</td>
                      <td className="number">{formatNumber(shared)}</td>
                      <td className="number">{oneDecimal.format(expected)}</td>
                      <td className="number">{oneDecimal.format(strength)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Paged>
      )}
    </section>
  );
}
