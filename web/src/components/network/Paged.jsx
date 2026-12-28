import { useState } from 'react';
import { formatNumber } from '../../lib/format.js';

/**
 * Shows a long list one page at a time. `children` receives the rows of the page.
 * Give it a `key` that changes with the list, so a new list starts on page one.
 */
export default function Paged({ items, pageSize, label, children }) {
  const [page, setPage] = useState(0);
  const start = page * pageSize;
  const end = Math.min(items.length, start + pageSize);
  return (
    <>
      {children(items.slice(start, end))}
      {items.length > pageSize && (
        <nav className="network-pager" aria-label={label}>
          <button type="button" className="button" disabled={page === 0} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <span role="status">
            {formatNumber(start + 1)}–{formatNumber(end)} of {formatNumber(items.length)}
          </span>
          <button type="button" className="button" disabled={end === items.length} onClick={() => setPage(page + 1)}>
            Next
          </button>
        </nav>
      )}
    </>
  );
}
