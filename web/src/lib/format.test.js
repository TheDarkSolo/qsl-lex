import { formatNumber, formatPercent, formatPercentFine, formatWords } from './format.js';

it('groups thousands', () => {
  expect(formatNumber(4250305)).toBe('4,250,305');
});

it('has a singular for one word', () => {
  expect([0, 1, 2480].map(formatWords)).toEqual(['0 words', '1 word', '2,480 words']);
});

it.each([
  [0, '0.0%'],
  [0.012, '<0.1%'],
  [4.26, '4.3%'],
  [9.96, '10%'],
  [62.4, '62%'],
])('formats %s as %s', (value, text) => {
  expect(formatPercent(value)).toBe(text);
});

it.each([
  [0.012, '<0.1%'],
  [4.26, '4.3%'],
  [9.96, '10.0%'],
  [14.904, '14.9%'],
])('formats %s finely as %s', (value, text) => {
  expect(formatPercentFine(value)).toBe(text);
});
