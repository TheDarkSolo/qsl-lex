import { readFileSync } from 'node:fs';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { clearCache } from '../lib/data.js';
import Alphabet from './Alphabet.jsx';

// The real file: the page has to fit what the pipeline writes.
const alphabet = JSON.parse(readFileSync('public/data/alphabet.json', 'utf8'));

beforeEach(() => {
  clearCache();
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => alphabet })));
});
afterEach(() => vi.unstubAllGlobals());

test('draws every letter once and says which ones move', async () => {
  render(<Alphabet />);
  const cards = within(await screen.findByRole('list', { name: 'Letters' })).getAllByRole('listitem');
  expect(cards.map((card) => card.querySelector('strong').textContent).join('')).toBe(
    'АӘБВГҒДЕЖЗИЙКҚЛМНҢОӨПРСТУҰҮФХҺЦЧШЩЪЫІЬЭЮЯ',
  );
  for (const card of cards) expect(card.querySelector('path').getAttribute('d')).toMatch(/^M\d+ \d+L.*Z$/);
  expect(screen.getAllByText('with movement')).toHaveLength(12);
});

test('says that the alphabet is not a language set and names its authors', async () => {
  render(<Alphabet />);
  expect(await screen.findByText(/This is an alphabet, not a language set/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'CC BY 4.0' })).toBeInTheDocument();
  expect(screen.getByText(/Nurbol Beisov, Vladimir Jotsov and Nurassyl Kerimbayev/)).toBeInTheDocument();
});

test('lists each close pair once, closest first, and has the numbers in a table', async () => {
  render(<Alphabet />);
  const pairs = within(await screen.findByRole('list', { name: 'Pairs with the closest outlines' })).getAllByRole('listitem');
  const names = pairs.map((pair) => [...pair.querySelectorAll('figcaption')].map((n) => n.textContent).sort().join(''));
  expect(new Set(names).size).toBe(6);
  const shares = pairs.map((pair) => parseFloat(pair.querySelector('p').textContent));
  expect(shares).toEqual([...shares].sort((a, b) => b - a));

  await userEvent.click(screen.getByText('Show the numbers for every letter'));
  expect(screen.getAllByRole('row')).toHaveLength(alphabet.letters.length + 1);
});

test('offers another try when the file does not load', async () => {
  fetch.mockResolvedValueOnce({ ok: false, status: 500 });
  render(<Alphabet />);
  await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('list', { name: 'Letters' })).toBeInTheDocument();
});
