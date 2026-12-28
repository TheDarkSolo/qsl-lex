const integer = new Intl.NumberFormat('en-US');

export const formatNumber = (value) => integer.format(value);

/** "1 word", "2,480 words". */
export const formatWords = (count) => `${formatNumber(count)} ${count === 1 ? 'word' : 'words'}`;

/** Always one decimal, for lists where neighbours are close: 14.9%, 13.6%. */
export const formatPercentFine = (value) => (value < 9.95 ? formatPercent(value) : `${value.toFixed(1)}%`);

/** One decimal below 10%. A tiny share is shown as "<0.1%", because "0.0%" would mean never. */
export function formatPercent(value) {
  if (value > 0 && value < 0.05) return '<0.1%';
  return `${value < 9.95 ? value.toFixed(1) : Math.round(value)}%`;
}
