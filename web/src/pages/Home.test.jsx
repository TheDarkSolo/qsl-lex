import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { blendHands } from '../components/home/hand.js';
import { clearCache } from '../lib/data.js';
import Home from './Home.jsx';

const hand = (turn) =>
  Array.from({ length: 21 }, (_, i) => [Math.cos(i * 0.3 + turn) * (i / 20), Math.sin(i * 0.3 + turn) * (i / 20)]);

const index = {
  totals: { rawRecords: 1234567, records: 1200000, languages: 5, handshapes: 3, words: 4321, entries: 9999 },
  languages: [
    { id: 'spanish-mexico', name: 'Spanish (Mexico)', records: 10, words: 2 },
    { id: 'international-signs', name: 'International Signs', records: 10, words: 1 },
    { id: 'turkish', name: 'Turkish', records: 10, words: 1 },
    { id: 'ukrainian', name: 'Ukrainian', records: 10, words: 1 },
    { id: 'russian-russia', name: 'Russian (Russia)', records: 10, words: 1 },
  ],
  handshapes: [
    { id: 'aa', records: 900, words: 90, languages: 5, skeleton: hand(0) },
    { id: 'bb', records: 500, words: 50, languages: 5, skeleton: hand(1) },
    { id: 'cc', records: 2, words: 1, languages: 1, skeleton: null },
  ],
};
const files = {
  'index.json': index,
  'similarity.json': { metric: 'm', languages: ['a', 'b', 'c'], matrix: [[1, 0.9, 0.4], [0.9, 1, 0.5], [0.4, 0.5, 1]] },
  'languages/spanish-mexico.json': { id: 'spanish-mexico', name: 'Spanish (Mexico)', words: [['sun', 5, [[0, 4], [1, 1]]], ['sea', 3, [[1, 3]]]] },
  'languages/international-signs.json': { id: 'international-signs', name: 'International Signs', words: [['sun', 5, [[0, 5]]]] },
  'words/y.json': { yellow: { turkish: [6, [[1, 6]]], ukrainian: [3, [[0, 3]]], 'russian-russia': [7, [[0, 5], [1, 2]]] } },
};

let broken;
beforeEach(() => {
  broken = new Set();
  clearCache();
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const path = Object.keys(files).find((name) => url.endsWith(name));
    if (!path || broken.has(path)) return { ok: false, status: 500 };
    return { ok: true, json: async () => files[path] };
  }));
});
afterEach(() => vi.unstubAllGlobals());

const show = (address = '/') => render(<MemoryRouter initialEntries={[address]}><Home /></MemoryRouter>);
const targets = () => screen.getAllByRole('link').map((link) => link.getAttribute('href'));

test('the landing does not wait for the data, and Go! opens the bubble chart', () => {
  broken.add('index.json');
  show();
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Kazakh Sign Language');
  expect(screen.getByRole('link', { name: 'Go!' })).toHaveAttribute('href', '/bubbles');
  const team = screen.getByRole('heading', { name: 'Meet our team' }).closest('section');
  expect(within(team).getAllByRole('img')).toHaveLength(6);
});

test('each hearing figure has its source next to it', () => {
  show();
  for (const [text, host] of [['1.5+ billion', 'https://www.who.int/'], ['200,000+', 'https://astanatimes.com/']]) {
    const link = within(screen.getByText(text).closest('figure')).getByRole('link');
    expect(link.getAttribute('href')).toMatch(host);
  }
});

test('the selected languages stay in the address of every page of the site', async () => {
  show('/?lang=turkish');
  await screen.findByRole('link', { name: 'Handshape aa' });
  const inside = targets().filter((target) => target.startsWith('/'));
  expect(inside.filter((target) => !target.endsWith('?lang=turkish'))).toEqual([]);
});

test('key figures and the number of languages come from index.json', async () => {
  show();
  expect(await screen.findByText('1,234,567')).toBeInTheDocument();
  expect(screen.getByText('4,321')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Compare handshapes across 5 sign languages' })).toBeInTheDocument();
});

test('every tool is linked, and the method shows the real counts of its example', async () => {
  show();
  const step = (await screen.findByRole('heading', { name: 'Handshapes to counts' })).closest('li');
  expect(within(step).getByText('5')).toBeInTheDocument();
  expect(step).toHaveTextContent('Russian (Russia)');
  expect(targets()).toEqual(
    expect.arrayContaining(['/bubbles', '/bars', '/network', '/similarity', '/handshapes', '/words', '/about']),
  );
});

test('the page still works when the preview files cannot be loaded', async () => {
  Object.keys(files).filter((name) => name !== 'index.json').forEach((name) => broken.add(name));
  show();
  expect(await screen.findByRole('link', { name: /^Similarity/ })).toHaveAttribute('href', '/similarity');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('a failed index can be loaded again', async () => {
  broken.add('index.json');
  show();
  const retry = await screen.findByRole('button', { name: 'Try again' });
  expect(screen.getByRole('heading', { name: 'Compare handshapes across sign languages' })).toBeInTheDocument();
  broken.clear();
  await userEvent.click(retry);
  expect(await screen.findByText('1,234,567')).toBeInTheDocument();
});

test('pointing at a small hand shows it, and the walk can be paused', async () => {
  const { container } = show();
  expect(await screen.findByRole('link', { name: 'Handshape aa' })).toBeInTheDocument();
  await userEvent.hover(container.querySelectorAll('.home-small-hand')[1]);
  await waitFor(() => expect(screen.getByRole('link', { name: 'Handshape bb' })).toHaveAttribute('href', '/handshapes/bb'));
  await userEvent.click(screen.getByRole('button', { name: 'Pause' }));
  expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
});

test('a hand between two hands starts at one and ends at the other', () => {
  const [from, to] = [hand(0), hand(2)];
  blendHands(from, to, 0).flat().forEach((value, i) => expect(value).toBeCloseTo(from.flat()[i]));
  blendHands(from, to, 1).flat().forEach((value, i) => expect(value).toBeCloseTo(to.flat()[i]));
});
