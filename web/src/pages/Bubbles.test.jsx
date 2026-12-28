import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Bubbles from './Bubbles.jsx';
import { clearCache } from '../lib/data.js';

const files = {
  'index.json': {
    languages: [
      { id: 'turkish', name: 'Turkish', words: 2, records: 10 },
      { id: 'greek', name: 'Greek', words: 1, records: 5 },
    ],
    handshapes: [
      { id: 'ej', skeleton: null },
      { id: 'ij', skeleton: null },
    ],
  },
  'languages/turkish.json': {
    id: 'turkish',
    name: 'Turkish',
    words: [['a', 5, [[1, 5]]], ['b', 5, [[1, 3], [0, 2]]]],
  },
  'languages/greek.json': { id: 'greek', name: 'Greek', words: [['a', 5, [[1, 5]]]] },
};

let failing;

beforeEach(() => {
  clearCache();
  failing = new Set();
  vi.stubGlobal('fetch', async (url) => {
    const path = Object.keys(files).find((name) => url.endsWith(name));
    if (!path || failing.has(path)) return { ok: false, status: 500 };
    return { ok: true, json: async () => files[path] };
  });
});
afterEach(() => vi.unstubAllGlobals());

const open = (query = '') =>
  render(
    <MemoryRouter initialEntries={[`/bubbles${query}`]}>
      <Bubbles />
    </MemoryRouter>,
  );

it('draws one chart per language in the URL', async () => {
  open('?lang=turkish,greek');
  expect(await screen.findByRole('group', { name: 'Handshapes in Turkish' })).toBeInTheDocument();
  expect(screen.getByRole('group', { name: 'Handshapes in Greek' })).toBeInTheDocument();
  expect(screen.getByText(/add up to more than 100%/)).toBeInTheDocument();
});

it('offers a table sorted by the total number of words', async () => {
  open('?lang=turkish,greek');
  await userEvent.click(await screen.findByRole('button', { name: 'Show table' }));
  const [, first, second] = within(await screen.findByRole('table')).getAllByRole('row');
  expect(first).toHaveTextContent('ij2 (100%)1 (100%)3');
  expect(second).toHaveTextContent('ej1 (50%)0 (0.0%)1');
  expect(screen.getByRole('button', { name: 'Show chart' })).toBeInTheDocument();
});

it('asks for a language when none is selected', async () => {
  open('?lang=');
  expect(await screen.findByText(/Choose a language/)).toBeInTheDocument();
});

it('says so when the address has only unknown languages', async () => {
  open('?lang=kazakh,klingon');
  expect(await screen.findByText(/Choose a language/)).toHaveTextContent(
    'The address asks for “kazakh”, “klingon”, which are not language sets in this data. Choose a language',
  );
});

it('can retry after a language fails to load', async () => {
  failing.add('languages/turkish.json');
  open();
  const retry = await screen.findByRole('button', { name: 'Try again' });
  failing.clear();
  await userEvent.click(retry);
  expect(await screen.findByRole('group', { name: 'Handshapes in Turkish' })).toBeInTheDocument();
});
