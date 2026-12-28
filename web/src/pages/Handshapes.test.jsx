import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearCache } from '../lib/data.js';
import Handshapes from './Handshapes.jsx';

/** Upright hand; each entry of `up` says whether index, middle, ring and little stand up. */
function hand(up) {
  const thumb = [[-0.15, -0.1], [-0.12, -0.25], [0, -0.35], [0.1, -0.4]];
  const fingers = up.flatMap((isUp, i) => {
    const x = -0.15 + 0.13 * i;
    return (isUp ? [0, 0.2, 0.35, 0.45] : [0, 0.2, 0.05, -0.05]).map((dy) => [x, -0.5 - dy]);
  });
  return [[0, 0], ...thumb, ...fingers];
}

const INDEX = {
  totals: { records: 173 },
  languages: [
    { id: 'turkish', name: 'Turkish', records: 10, words: 1200 },
    { id: 'french', name: 'French', records: 10, words: 1200 },
  ],
  handshapes: [
    { id: 'zz', records: 90, words: 50, languages: 2, skeleton: hand([1, 0, 0, 0]) },
    { id: 'gk', records: 80, words: 40, languages: 2, skeleton: hand([1, 1, 0, 0]) },
    { id: 'aa', records: 3, words: 1, languages: 1, skeleton: null },
  ],
};
const filler = Array.from({ length: 1198 }, (_, i) => [`filler${i}`, 9, [[1, 9]]]);
const FILES = {
  'index.json': INDEX,
  'languages/turkish.json': {
    id: 'turkish',
    name: 'Turkish',
    words: [['shit', 10, [[0, 10]]], ['lamp', 10, [[0, 9], [1, 1]]], ['river', 20, [[1, 12], [0, 8]]], ...filler.slice(1)],
  },
  'languages/french.json': {
    id: 'french',
    name: 'French',
    words: [['bread', 10, [[0, 10]]], ['house', 10, [[1, 10]]], ...filler],
  },
};
let failing;

beforeEach(() => {
  clearCache();
  failing = new Set();
  window.scrollTo = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const path = url.split('data/')[1];
    return failing.has(path) ? { ok: false, status: 503 } : { ok: true, json: async () => FILES[path] };
  }));
});
afterEach(() => vi.unstubAllGlobals());

function Location() {
  const { pathname, search } = useLocation();
  return <output data-testid="url">{pathname + search}</output>;
}

function open(url) {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/handshapes" element={<Handshapes />} />
        <Route path="/handshapes/:id" element={<Handshapes />} />
      </Routes>
      <Location />
    </MemoryRouter>,
  );
}
const cards = () =>
  screen
    .getAllByRole('link')
    .filter((link) => link.className === 'handshapes-card')
    .map((link) => link.querySelector('strong').textContent);

it('lists every class and shows which ones have no sample', async () => {
  open('/handshapes');
  await screen.findByText(/3 of 3 classes/);
  expect(cards()).toEqual(['zz', 'gk', 'aa']);
  expect(screen.getByText('No sample')).toBeInTheDocument();
});

it('gives the share of all labelled hands on each card', async () => {
  open('/handshapes');
  expect(await screen.findByRole('link', { name: /^zz/ })).toHaveTextContent('52.0% of hands');
  expect(screen.getByRole('link', { name: /aa/ })).toHaveTextContent('1.7% of hands');
});

it('counts offensive words but does not give them as examples', async () => {
  open('/handshapes/zz');
  expect(await screen.findByText(/^3 words in the Turkish set/)).toHaveTextContent('Offensive words are left out');
  const examples = within(screen.getByRole('region', { name: 'Example words' }));
  expect(examples.getAllByRole('link').map((link) => link.textContent)).toEqual(['lamp', 'river']);
});

it('filters by finger, sorts by name and keeps both in the URL', async () => {
  open('/handshapes');
  await userEvent.click(await screen.findByRole('button', { name: 'Index' }));
  expect(cards()).toEqual(['zz', 'gk']);
  await userEvent.selectOptions(screen.getByLabelText('Sort by'), 'name');
  expect(cards()).toEqual(['gk', 'zz']);
  await userEvent.click(screen.getByLabelText('No other fingers'));
  expect(cards()).toEqual(['zz']);
  expect(screen.getByTestId('url')).toHaveTextContent('fingers=index&sort=name&only=1');
});

it('offers to clear filters that match nothing', async () => {
  open('/handshapes?q=nothing');
  await userEvent.click(await screen.findByRole('button', { name: 'Clear filters' }));
  expect(cards()).toHaveLength(3);
  expect(screen.getByLabelText('Class name')).toHaveFocus();
});

it('loads the languages only on request and ranks them', async () => {
  open('/handshapes/zz');
  const button = await screen.findByRole('button', { name: 'Compare all 2 language sets' });
  await screen.findByRole('link', { name: 'lamp' });
  expect(fetch).not.toHaveBeenCalledWith(expect.stringContaining('french'));
  await userEvent.click(button);
  expect(screen.getByRole('heading', { name: 'Where it is most and least common' })).toHaveFocus();
  expect(await screen.findByText(/Most common in/)).toHaveTextContent(
    'Most common in Turkish (0.3% of its words), least common in French (0.1%).',
  );
  await userEvent.click(screen.getByRole('button', { name: /^French: 1 of 1,200 words/ }));
  expect(screen.getByRole('heading', { name: 'Example words' })).toHaveFocus();
  expect(await screen.findByRole('link', { name: 'bread' })).toHaveAttribute('href', '/words?lang=french&q=bread');
});

it('does not say a class is absent when it is only outside the top five', async () => {
  // "aa" has records in one language, but no word has it among the kept handshapes.
  open('/handshapes/aa?compare=1');
  expect(await screen.findByText(/^In sets with at least 1,000 words/)).toHaveTextContent(
    'this class is not among the five most frequent handshapes of any word.',
  );
});

it('shows examples of the language the reader came with, and keeps it on the way out', async () => {
  open('/handshapes?lang=,french');
  await userEvent.click(await screen.findByRole('link', { name: /^zz/ }));
  expect(await screen.findByRole('link', { name: 'bread' })).toHaveAttribute('href', '/words?lang=%2Cfrench&q=bread');
  expect(screen.getByRole('link', { name: 'All handshapes' })).toHaveAttribute('href', '/handshapes?lang=%2Cfrench');
});

it('can retry after a language file fails', async () => {
  failing.add('languages/french.json');
  open('/handshapes/zz?compare=1');
  const alert = await screen.findByRole('alert');
  failing.clear();
  await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText(/Most common in/)).toBeInTheDocument();
});

it('credits the presentation only for the classes it drew', async () => {
  open('/handshapes/gk');
  expect(await screen.findByText(/2024 presentation drew this class/)).toHaveTextContent('held together');
  await userEvent.click(screen.getByRole('link', { name: 'Previous: zz' }));
  expect(await screen.findByText(/its meaning is not documented/)).toBeInTheDocument();
});

it('explains a class without a sample', async () => {
  open('/handshapes/aa');
  expect(await screen.findByText(/no sample hand for this class/)).toBeInTheDocument();
  expect(screen.queryByText(/extended in the sample/)).not.toBeInTheDocument();
});

it('explains an unknown class and links back', async () => {
  open('/handshapes/constructor');
  expect(await screen.findByRole('heading', { name: /No class called/ })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'See all handshapes' })).toHaveAttribute('href', '/handshapes');
});
