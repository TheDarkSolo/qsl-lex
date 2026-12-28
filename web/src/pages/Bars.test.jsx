import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { clearCache } from '../lib/data.js';
import { downloadCsv } from '../lib/csv.js';
import Bars, { formatDifference } from './Bars.jsx';

vi.mock('../lib/csv.js', () => ({ downloadCsv: vi.fn() }));

const files = {
  'index.json': {
    languages: [
      { id: 'turkish', name: 'Turkish' },
      { id: 'latvian', name: 'Latvian' },
    ],
    handshapes: ['ej', 'ij', 'fk3', 'zz'].map((id) => ({ id, skeleton: null })),
  },
  // Turkish: ej 4 words (100%), ij 2 (50%), fk3 1 (25%).
  'languages/turkish.json': {
    id: 'turkish',
    name: 'Turkish',
    words: [
      ['a', 3, [[0, 2], [1, 1]]],
      ['b', 3, [[0, 2], [1, 1]]],
      ['c', 3, [[0, 2], [2, 1]]],
      ['d', 1, [[0, 1]]],
    ],
  },
  // Latvian: ej 1 word (50%), fk3 2 (100%).
  'languages/latvian.json': {
    id: 'latvian',
    name: 'Latvian',
    words: [
      ['a', 2, [[2, 1], [0, 1]]],
      ['b', 1, [[2, 1]]],
    ],
  },
};

let broken;
let held;
beforeEach(() => {
  clearCache();
  broken = null;
  held = {};
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const path = String(url).split('data/')[1];
    if (path === broken) return { ok: false, status: 500 };
    await held[path];
    return { ok: true, json: async () => files[path] };
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function Address() {
  return <output data-testid="address">{useLocation().search}</output>;
}

function open(search = '') {
  return render(
    <MemoryRouter initialEntries={[`/bars${search}`]}>
      <Routes>
        <Route path="/bars" element={<><Bars /><Address /></>} />
        <Route path="/handshapes/:id" element={<p>Handshape page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

const names = async () => {
  const list = await screen.findByRole('list', { name: /of words that use each handshape/ });
  return within(list).getAllByRole('link').map((link) => link.getAttribute('href').match(/\/handshapes\/(\w+)/)[1]);
};

test('shows the most frequent handshapes first and leaves out unused ones', async () => {
  open();
  expect(await names()).toEqual(['ej', 'ij', 'fk3']);
  expect(screen.getByText(/1 of 4 handshape classes is not in this data/)).toBeInTheDocument();
  expect(screen.getByText(/shares add up to more than 100%/)).toBeInTheDocument();
});

test('the order can be turned round, and the choice goes into the URL', async () => {
  const user = userEvent.setup();
  open();
  await names();
  await user.selectOptions(screen.getByLabelText('Order'), 'Least frequent first');
  await waitFor(() => expect(screen.getByTestId('address')).toHaveTextContent('order=asc'));
  expect(await names()).toEqual(['fk3', 'ij', 'ej']);
});

test('the total follows the measure', async () => {
  // Shares: ej 150, fk3 125, ij 50. Words: ej 5, fk3 3, ij 2.
  open('?lang=turkish,latvian&measure=words');
  expect(await names()).toEqual(['ej', 'fk3', 'ij']);
  expect(screen.getByRole('list', { name: 'Languages' })).toHaveTextContent('TurkishLatvian');
});

test('sorts by the difference between two languages, but only when there are two', async () => {
  // Differences in share: fk3 75, then ej 50 and ij 50.
  open('?lang=turkish,latvian&sort=diff');
  expect((await names())[0]).toBe('fk3');
});

test('offers no difference sort for one language', async () => {
  open('?lang=turkish&sort=diff');
  expect((await names())[0]).toBe('ej');
  expect(screen.queryByRole('option', { name: /Difference/ })).toBeNull();
  expect(screen.getByLabelText('Sort by')).toHaveValue('total');
});

test('filters by class name and says when nothing matches', async () => {
  const user = userEvent.setup();
  open();
  await names();
  await user.type(screen.getByLabelText('Class name'), 'J');
  expect(await names()).toEqual(['ej', 'ij']);
  await user.type(screen.getByLabelText('Class name'), 'q');
  expect(screen.getByText('No handshape class name contains “Jq”.')).toBeInTheDocument();
  await waitFor(() => expect(screen.getByTestId('address')).toHaveTextContent('q=Jq'));
});

test('exports the visible rows', async () => {
  const user = userEvent.setup();
  open('?lang=turkish,latvian&q=fk3');
  await names();
  await user.click(screen.getByRole('button', { name: 'Download CSV' }));
  expect(downloadCsv).toHaveBeenCalledWith('qsl-lex-handshapes-turkish-latvian.csv', [
    ['handshape', 'Turkish words', 'Turkish share of words (%)', 'Latvian words', 'Latvian share of words (%)'],
    ['fk3', 1, 25, 2, 100],
  ]);
});

test('the table shows the same rows with the signed difference', async () => {
  const user = userEvent.setup();
  open('?lang=turkish,latvian');
  await names();
  await user.click(screen.getByRole('button', { name: 'Show table' }));
  const row = (await screen.findByRole('rowheader', { name: 'fk3' })).closest('tr');
  expect(within(row).getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
    '25%', '1', '100%', '2', '−75.0',
  ]);
});

test('clicking a row opens the handshape', async () => {
  const user = userEvent.setup();
  open();
  await user.click(await screen.findByRole('link', { name: /^ij\./ }));
  expect(await screen.findByText('Handshape page')).toBeInTheDocument();
});

test('a language keeps its colour while another one loads into a slot before it', async () => {
  const user = userEvent.setup();
  let release;
  held['languages/turkish.json'] = new Promise((resolve) => { release = resolve; });
  const { container } = open('?lang=,latvian');
  await names();
  const colours = () => [...container.querySelectorAll('li:first-child .bars-bar')].map((bar) => bar.style.background);
  expect(colours()).toEqual(['var(--series-2)']);

  await user.click(screen.getByRole('button', { name: 'Choose languages' }));
  await user.click(screen.getByRole('option', { name: /Turkish/ }));
  await waitFor(() => expect(screen.getByTestId('address')).toHaveTextContent('?lang=turkish%2Clatvian'));
  expect(colours()).toEqual(['var(--series-2)']);
  release();
  await waitFor(() => expect(colours()).toEqual(['var(--series-1)', 'var(--series-2)']));
});

test('links to a handshape keep the chosen languages', async () => {
  open('?lang=latvian&sort=name');
  expect(await screen.findByRole('link', { name: /^ej\./ })).toHaveAttribute('href', '/handshapes/ej?lang=latvian');
});

test('a difference that rounds to zero has no sign', () => {
  const row = (a, b) => ({ values: [{ share: a, words: 9 }, { share: b, words: 7 }] });
  expect(formatDifference(row(10.02, 10), 'share')).toBe('0.0');
  expect(formatDifference(row(10, 10.2), 'share')).toBe('−0.2');
  expect(formatDifference(row(1, 1), 'words')).toBe('+2');
});

test('asks for a language when none is chosen', async () => {
  open('?lang=');
  expect(await screen.findByText(/Choose at least one language/)).toBeInTheDocument();
});

test('a failed language file can be tried again', async () => {
  const user = userEvent.setup();
  broken = 'languages/turkish.json';
  open();
  const button = await screen.findByRole('button', { name: 'Try again' });
  broken = null;
  await user.click(button);
  expect(await names()).toEqual(['ej', 'ij', 'fk3']);
});
