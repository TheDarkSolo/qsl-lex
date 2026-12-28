// Excel, LibreOffice and Google Sheets run text that starts with one of these as a formula.
const FORMULA_START = /^\s*[=+\-@]|^[\t\r\n]/;

function toCell(value) {
  if (value === null || value === undefined) return '';
  // Real numbers cannot carry a formula, so a negative number stays a number.
  if (typeof value === 'number') return String(value);
  const text = String(value);
  const safe = FORMULA_START.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Turn an array of rows (arrays of cells) into CSV text, one CRLF-ended line per row. */
export function toCsv(rows) {
  return rows.map((row) => `${row.map(toCell).join(',')}\r\n`).join('');
}

/** Save rows as a CSV file on the user's computer. */
export function downloadCsv(filename, rows) {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  // Some browsers read the blob after click() returns, so it is released a little later.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
