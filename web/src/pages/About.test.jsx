import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { clearCache } from '../lib/data.js';
import About from './About.jsx';

const INDEX = {
  totals: { rawRecords: 1500, records: 1200, languages: 2, handshapes: 6, words: 200, entries: 250 },
  languages: [
    { id: 'finnish', name: 'Finnish', records: 200, words: 50 },
    { id: 'icelandic', name: 'Icelandic', records: 1000, words: 200 },
  ],
  handshapes: ['ej', 'ek', 'eka', 'gk', 'hk', 'fk3'].map((id) => ({ id, records: 1, words: 1, languages: 1, skeleton: null })),
};

const ok = () => Promise.resolve({ ok: true, json: () => Promise.resolve(INDEX) });

function show(url = '/about') {
  render(
    <MemoryRouter initialEntries={[url]}>
      <About />
    </MemoryRouter>,
  );
}

beforeEach(clearCache);
afterEach(() => vi.unstubAllGlobals());

test('lists every language set, largest first, with its share of all words', async () => {
  vi.stubGlobal('fetch', vi.fn(ok));
  show();
  const rows = within(await screen.findByRole('table')).getAllByRole('row').slice(1);
  expect(rows.map((row) => row.textContent)).toEqual(['Icelandic1,000200100%', 'Finnish2005025%']);
});

test('describes only the four classes the presentation illustrated', async () => {
  vi.stubGlobal('fetch', vi.fn(ok));
  show();
  expect(await screen.findByRole('link', { name: 'hk' })).toHaveAttribute('href', '/handshapes/hk');
  expect(screen.queryByRole('link', { name: 'fk3' })).not.toBeInTheDocument();
  expect(screen.getByText(/naming scheme of the other 2 is not/)).toBeInTheDocument();
});

test('links to the handshapes keep the selected languages', async () => {
  vi.stubGlobal('fetch', vi.fn(ok));
  show('/about?lang=finnish');
  expect(await screen.findByRole('link', { name: 'ek' })).toHaveAttribute('href', '/handshapes/ek?lang=finnish');
  expect(screen.getByRole('link', { name: /sample skeleton/ })).toHaveAttribute('href', '/handshapes?lang=finnish');
});

test('keeps the text when the numbers fail to load, and can try again', async () => {
  const fetch = vi.fn().mockResolvedValueOnce({ ok: false, status: 500 }).mockImplementation(ok);
  vi.stubGlobal('fetch', fetch);
  show();
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(screen.getByText('There is no Kazakh language set.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('table')).toBeInTheDocument();
});
