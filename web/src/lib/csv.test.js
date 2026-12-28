import { toCsv } from './csv.js';

test('writes plain cells separated by commas, one line per row', () => {
  expect(toCsv([['handshape', 'words'], ['ej', 12]])).toBe('handshape,words\r\nej,12\r\n');
});

test('quotes commas, quotes and line breaks', () => {
  expect(toCsv([['a,b', 'say "hi"', 'two\nlines']])).toBe('"a,b","say ""hi""","two\nlines"\r\n');
});

test.each(['=1+1', '+1', '-1', '@SUM(A1)', '\t=1', ' =1'])('stops %j from running as a formula', (value) => {
  expect(toCsv([[value]])).toBe(`'${value}\r\n`);
});

test('quotes a neutralised formula that also contains quotes', () => {
  expect(toCsv([['=HYPERLINK("x","y")']])).toBe('"\'=HYPERLINK(""x"",""y"")"\r\n');
});

test('keeps negative numbers as numbers and empty values empty', () => {
  expect(toCsv([[-2.5, null, undefined, 0]])).toBe('-2.5,,,0\r\n');
});
