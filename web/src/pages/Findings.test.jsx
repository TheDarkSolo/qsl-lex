import { readFileSync } from 'node:fs';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { clearCache } from '../lib/data.js';
import Findings from './Findings.jsx';

// The real files: the page has to fit what the pipeline writes.
const read = (name) => JSON.parse(readFileSync(`public/data/${name}.json`, 'utf8'));
const files = { index: read('index'), findings: read('findings') };
const respond = (url) =>
  Promise.resolve({ ok: true, json: async () => files[url.includes('findings') ? 'findings' : 'index'] });

const open = () =>
  render(
    <MemoryRouter initialEntries={['/findings']}>
      <Findings />
    </MemoryRouter>,
  );

beforeEach(() => {
  clearCache();
  vi.stubGlobal('fetch', vi.fn(respond));
});
afterEach(() => vi.unstubAllGlobals());

test('states every finding with its checks and links to the pages behind it', async () => {
  open();
  expect(await screen.findByRole('heading', { name: 'Five handshapes make up 55% of all hands' })).toBeInTheDocument();
  expect(screen.getAllByText('Checks.')).toHaveLength(7);
  const { word, handshape, same, sets } = files.findings.words.top[0];
  expect(screen.getByRole('link', { name: new RegExp(`^${word} ?${handshape} in ${same} of ${sets} sets`) })).toHaveAttribute(
    'href',
    `/words?q=${word}`,
  );
  expect(document.body).not.toHaveTextContent(/undefined|NaN/);
});

test('the pairs of the chart are also in a table, closest first', async () => {
  const user = userEvent.setup();
  open();
  const section = (await screen.findByRole('heading', { name: /neighbouring countries/ })).closest('section');
  await user.click(within(section).getByRole('button', { name: 'Show table' }));
  const rows = within(section).getAllByRole('row').slice(1);
  expect(rows).toHaveLength(files.findings.pairs.filter((pair) => pair.border !== null).length);
  expect(rows[0]).toHaveTextContent('German (Austria) and German (Germany)yes1.99');
});

test('a failed request can be retried', async () => {
  const user = userEvent.setup();
  fetch.mockImplementation(() => Promise.resolve({ ok: false, status: 500 }));
  open();
  await screen.findByRole('alert');
  fetch.mockImplementation(respond);
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('heading', { name: /Five handshapes/ })).toBeInTheDocument();
});
