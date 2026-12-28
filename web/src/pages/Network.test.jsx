import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearCache } from '../lib/data.js';
import Network from './Network.jsx';

const files = {
  'index.json': {
    languages: [{ id: 'turkish', name: 'Turkish', words: 68 }, { id: 'italian', name: 'Italian', words: 2 }],
    handshapes: ['ej', 'fk', 'dk', 'o', 'na'].map((id) => ({ id, skeleton: null })),
  },
  'languages/turkish.json': {
    id: 'turkish', name: 'Turkish',
    words: [
      ['friend', 10, [[0, 7], [1, 3]]],
      ['bread', 8, [[1, 5], [0, 3]]],
      ...Array.from({ length: 60 }, (_, i) => [`word${String(i).padStart(2, '0')}`, 5, [[2, 5]]]),
      ...Array.from({ length: 6 }, (_, i) => [`pair${i}`, 5, [[3, 4], [4, 1]]]),
    ],
  },
  'languages/italian.json': {
    id: 'italian', name: 'Italian', words: [['friend', 4, [[2, 4]]], ['freedom', 4, [[0, 4]]]],
  },
};

let location;
function Location() {
  const current = useLocation();
  location = Object.fromEntries(new URLSearchParams(current.search));
  return null;
}

function open(search = '') {
  render(
    <MemoryRouter initialEntries={[`/network${search}`]}>
      <Network />
      <Location />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  clearCache();
  // jsdom has no canvas; the page must also work without a drawing.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const body = files[url.split('data/')[1]];
    return { ok: Boolean(body), status: body ? 200 : 404, json: async () => body };
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('finds a word with the keyboard and shows its details', async () => {
  const user = userEvent.setup();
  open('?lang=turkish,italian');
  await screen.findByRole('img', { name: /70 words \(Turkish, Italian\) around 5 handshapes, with 1 link between/ });

  const search = screen.getByRole('combobox', { name: 'Find a word' });
  await user.type(search, 'fr');
  const matches = within(screen.getByRole('listbox', { name: 'Matching words' }));
  expect(matches.getAllByRole('option').map((each) => each.textContent)).toEqual([
    'freedomItalian', 'friendTurkish', 'friendItalian',
  ]);
  await user.keyboard('{ArrowDown}{Enter}');

  const panel = await screen.findByRole('region', { name: 'Selected word' });
  expect(location.word).toBe('turkish:friend');
  expect(within(panel).getByRole('heading', { name: 'friend' })).toBeInTheDocument();
  expect(within(panel).getByText('7 (70%)')).toBeInTheDocument();
  expect(within(panel).getByRole('button', { name: /^bread/ })).toBeInTheDocument();
  expect(within(panel).getByRole('link')).toHaveAttribute('href', '/words?lang=turkish%2Citalian&q=friend');
  expect(search).toHaveFocus();
});

it('opens a shared handshape, pages its words and clears it with Escape', async () => {
  const user = userEvent.setup();
  open('?lang=turkish&shape=dk');
  const panel = await screen.findByRole('region', { name: 'Selected handshape' });
  expect(within(panel).getByText('1–25 of 60')).toBeInTheDocument();
  await user.click(within(panel).getByRole('button', { name: 'Next' }));
  await user.click(within(panel).getByRole('button', { name: /^word25/ }));

  expect(location).toEqual({ lang: 'turkish', shape: 'dk', word: 'turkish:word25' });
  expect(screen.getByRole('heading', { name: 'word25' })).toHaveFocus();
  await user.click(screen.getByRole('button', { name: 'Back to handshape dk' }));
  expect(location).toEqual({ lang: 'turkish', shape: 'dk' });
  await user.keyboard('{Escape}');
  expect(location).toEqual({ lang: 'turkish' });
  expect(screen.queryByRole('region', { name: /Selected/ })).not.toBeInTheDocument();
});

it('offers the same words in a table, limited by the handshape filter', async () => {
  const user = userEvent.setup();
  open('?lang=turkish');
  await screen.findByRole('img');
  await user.click(screen.getByRole('button', { name: 'Show table' }));
  expect(screen.getByText('1–50 of 68')).toBeInTheDocument();
  await user.selectOptions(screen.getByRole('combobox', { name: 'Handshape' }), 'ej');
  const table = within(screen.getByRole('region', { name: 'Words that use ej' }));
  const rows = table.getAllByRole('row').slice(1);
  expect(rows.map((row) => row.textContent)).toEqual(['breadTurkishfkej8', 'friendTurkishejfk10']);
});

it('lists the links between handshapes as numbers', async () => {
  const user = userEvent.setup();
  open('?lang=turkish');
  await screen.findByRole('img');
  await user.click(screen.getByRole('button', { name: 'Show table' }));
  const links = within(screen.getByRole('region', { name: 'Links between handshapes' }));
  const [, row] = links.getAllByRole('row');
  // Both handshapes occur in the same 6 of 68 words: chance gives 6 * 6 / 68.
  expect(row).toHaveTextContent('ona60.57.5');
  await user.click(links.getByRole('button', { name: 'na' }));
  expect(location.shape).toBe('na');
  expect(links.getByRole('heading', { name: 'Links of na' })).toBeInTheDocument();
});

it('explains a word of a language that is not selected', async () => {
  open('?lang=turkish&word=italian:friend');
  // Turkish has "friend" too, so "not in the selected languages" would be wrong.
  expect(await screen.findByText('The address asks for “friend” in Italian, which is not selected.')).toBeInTheDocument();
});

it.each([
  ['turkish:zebra', '“zebra” is not in the Turkish set.'],
  ['zebra', '“zebra” is not in the selected languages.'],
])('explains ?word=%s', async (value, message) => {
  open(`?lang=turkish&word=${value}`);
  expect(await screen.findByText(message)).toBeInTheDocument();
});

it('draws the dots in the colour that the language has in the picker', async () => {
  const drawn = new Set();
  const context = new Proxy({}, {
    get: (target, name) => {
      if (name === 'measureText') return () => ({ width: 10 });
      if (name === 'fillRect' || name === 'fill') return () => drawn.add(target.fillStyle);
      return name in target ? target[name] : () => {};
    },
  });
  HTMLCanvasElement.prototype.getContext.mockReturnValue(context);
  const real = window.getComputedStyle;
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) =>
    element.tagName === 'CANVAS' ? { getPropertyValue: (token) => token } : real(element, pseudo));

  // The first slot is free, so Turkish keeps the second colour.
  open('?lang=,turkish');
  await waitFor(() => expect(drawn).toContain('--series-2'));
  expect(drawn).not.toContain('--series-1');
});

it('asks for a language when none is selected', async () => {
  open('?lang=');
  expect(await screen.findByText(/Choose at least one language/)).toBeInTheDocument();
});

it('lets the reader retry after a failed download', async () => {
  const user = userEvent.setup();
  fetch.mockResolvedValueOnce({ ok: false, status: 503 });
  open();
  await user.click(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('img')).toBeInTheDocument();
});
