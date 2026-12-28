import { memo, useMemo, useRef, useState } from 'react';
import { offDiagonalExtent } from '../lib/cluster.js';

const STEPS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

const LanguageName = ({ language }) => (
  <>
    {language.name}
    {language.small && <span aria-hidden="true"> *</span>}
  </>
);

// 1,296 cells: memo keeps hover and focus from re-rendering more than the rows that change.
const Row = memo(function Row({ row, item, languages, order, matrix, domain, focusColumn, selected, showNumbers }) {
  const language = languages[item];
  return (
    <tr className={selected ? 'is-selected' : undefined}>
      <th scope="row" data-language={language.id} title={language.name}>
        <LanguageName language={language} />
      </th>
      {order.map((other, column) => {
        const value = matrix[item][other];
        const same = item === other;
        const position = (value - domain[0]) / (domain[1] - domain[0] || 1);
        return (
          <td
            key={other}
            role="gridcell"
            className={same ? 'is-same' : undefined}
            style={same ? undefined : { '--level': `${(100 * position).toFixed(1)}%` }}
            tabIndex={column === focusColumn ? 0 : -1}
            data-row={row}
            data-column={column}
            data-language={language.id}
            aria-label={
              same ? `${language.name}, same language` : `${language.name} and ${languages[other].name}: ${value.toFixed(2)}`
            }
          >
            {showNumbers && (same ? '–' : value.toFixed(2))}
          </td>
        );
      })}
    </tr>
  );
});

/**
 * Heatmap of a symmetric similarity matrix.
 * `languages` ({id, name, words, small}) follows the matrix; `order` says how to arrange both.
 * Arrow keys, Home and End move between cells, so the whole matrix is a single tab stop.
 */
export default function SimilarityMatrix({ languages, matrix, order, selectedId, onSelect, showNumbers = false }) {
  const wrapper = useRef(null);
  const [active, setActive] = useState({ row: 0, column: 0 });
  const [tip, setTip] = useState(null);
  const domain = useMemo(() => offDiagonalExtent(matrix), [matrix]);

  const showTip = (cell) => {
    const box = wrapper.current.getBoundingClientRect();
    const rect = cell.getBoundingClientRect();
    const middle = rect.left + rect.width / 2 - box.left;
    setTip({
      row: Number(cell.dataset.row),
      column: Number(cell.dataset.column),
      // Half of the tooltip's fixed width, plus a margin, stays inside the wrapper.
      left: Math.max(118, Math.min(middle, box.width - 118)),
      top: rect.top - box.top,
      bottom: rect.bottom - box.top,
      below: rect.top < 140,
    });
  };

  // Moving the focus with the keyboard can scroll the matrix: the tooltip then follows its cell,
  // unless the reader has scrolled that cell out of view.
  const onScroll = (event) => {
    if (!tip) return;
    const cell = wrapper.current.querySelector(`td[data-row="${tip.row}"][data-column="${tip.column}"]`);
    const box = event.currentTarget.getBoundingClientRect();
    const rect = cell.getBoundingClientRect();
    const inside =
      rect.left >= box.left && rect.right <= box.right && rect.top >= box.top && rect.bottom <= box.bottom;
    if (cell === document.activeElement && inside) showTip(cell);
    else setTip(null);
  };

  const onPointer = (event) => {
    const cell = event.target.closest('td');
    if (cell) showTip(cell);
    else setTip(null);
  };

  const onFocus = (event) => {
    const cell = event.target.closest('td');
    if (!cell) return;
    setActive({ row: Number(cell.dataset.row), column: Number(cell.dataset.column) });
    showTip(cell);
  };

  const onKeyDown = (event) => {
    const cell = event.target.closest('td');
    if (!cell) return;
    const last = order.length - 1;
    let row = Number(cell.dataset.row);
    let column = Number(cell.dataset.column);
    if (STEPS[event.key]) {
      row = Math.max(0, Math.min(last, row + STEPS[event.key][0]));
      column = Math.max(0, Math.min(last, column + STEPS[event.key][1]));
    } else if (event.key === 'Home') column = 0;
    else if (event.key === 'End') column = last;
    else if (event.key === 'Enter' || event.key === ' ') onSelect(cell.dataset.language);
    else if (event.key === 'Escape') setTip(null);
    else return;
    event.preventDefault();
    if (event.key !== 'Escape') {
      wrapper.current.querySelector(`td[data-row="${row}"][data-column="${column}"]`).focus();
    }
  };

  const onClick = (event) => {
    const target = event.target.closest('[data-language]');
    if (target) onSelect(target.dataset.language);
  };

  const first = tip && languages[order[tip.row]];
  const second = tip && languages[order[tip.column]];

  return (
    <div className="similarity-matrix" ref={wrapper} onMouseLeave={() => setTip(null)}>
      <div className="chart similarity-scroll" onScroll={onScroll}>
        <table
          role="grid"
          aria-label="Similarity of every pair of languages"
          className={showNumbers ? 'has-numbers' : undefined}
          style={{ '--columns': order.length }}
          onMouseOver={onPointer}
          onFocus={onFocus}
          onBlur={() => setTip(null)}
          onKeyDown={onKeyDown}
          onClick={onClick}
        >
          <thead>
            <tr>
              <td className="similarity-corner" />
              {order.map((item) => (
                <th
                  key={item}
                  scope="col"
                  data-language={languages[item].id}
                  title={languages[item].name}
                  className={languages[item].id === selectedId ? 'is-selected' : undefined}
                >
                  <span>
                    <LanguageName language={languages[item]} />
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {order.map((item, row) => (
              <Row
                key={item}
                row={row}
                item={item}
                languages={languages}
                order={order}
                matrix={matrix}
                domain={domain}
                focusColumn={active.row === row ? active.column : -1}
                selected={languages[item].id === selectedId}
                showNumbers={showNumbers}
              />
            ))}
          </tbody>
        </table>
      </div>
      {tip && (
        <div
          className={`tooltip similarity-tip${tip.below ? ' is-below' : ''}`}
          role="tooltip"
          style={{ left: tip.left, top: tip.below ? tip.bottom : tip.top }}
        >
          {first === second ? (
            <p>{first.name}: same language</p>
          ) : (
            <>
              <strong>{matrix[order[tip.row]][order[tip.column]].toFixed(2)}</strong>
              <p>
                {first.name} and {second.name}
              </p>
              {[first, second]
                .filter((language) => language.small)
                .map((language) => (
                  <p key={language.id} className="similarity-tip-note">
                    * {language.name} has only {language.words} words, so this value is less reliable.
                  </p>
                ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
