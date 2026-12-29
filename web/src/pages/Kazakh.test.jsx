import { readFileSync } from 'node:fs';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { clearCache } from '../lib/data.js';
import Kazakh from './Kazakh.jsx';

// The real file: the page has to fit what the pipeline writes.
const kazakh = JSON.parse(readFileSync('public/data/kazakh.json', 'utf8'));

const show = () => render(<Kazakh />, { wrapper: MemoryRouter });
const wordList = async () => within(await screen.findByRole('list', { name: 'Kazakh words' }));

beforeEach(() => {
  clearCache();
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => kazakh })));
});
afterEach(() => vi.unstubAllGlobals());

test('starts with a short list and shows more words on request', async () => {
  show();
  const list = await wordList();
  expect(list.getAllByRole('listitem')).toHaveLength(24);
  await userEvent.click(screen.getByRole('button', { name: 'Show more words' }));
  expect(list.getAllByRole('listitem').length).toBeGreaterThan(24);
});

test('finds a word by its Kazakh spelling and by its English meaning', async () => {
  show();
  const list = await wordList();
  const input = screen.getByRole('searchbox', { name: 'Search in Kazakh or English' });
  await userEvent.type(input, 'АЙРАН');
  expect(await list.findByText('Айран')).toBeInTheDocument();
  expect(list.getAllByRole('listitem')).toHaveLength(1);
  await userEvent.clear(input);
  await userEvent.type(input, 'ayran');
  expect(await list.findByText('Айран')).toBeInTheDocument();
  expect(list.getByRole('link', { name: 'Video of Айран' })).toHaveAttribute(
    'href',
    'https://www.youtube.com/watch?v=WD9VhaeButQ',
  );
});

test('filters by main handshape and says when nothing is left', async () => {
  show();
  const list = await wordList();
  const [[shape]] = kazakh.words[0].shapes;
  const expected = kazakh.words.filter((word) => word.shapes[0][0] === shape).length;
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Main handshape' }), shape);
  expect(screen.getByRole('status')).toHaveTextContent(new RegExp(`^${expected} words?\\.`));
  expect(list.getAllByRole('link', { name: new RegExp(`^${shape}, main handshape of`) })).toHaveLength(
    Math.min(expected, 24),
  );
  await userEvent.type(screen.getByRole('searchbox'), 'zzzz');
  expect(await screen.findByText(/No word matches/)).toBeInTheDocument();
});

test('says where the videos and the labels come from', async () => {
  show();
  expect(await screen.findByText(/come from this project’s own classifier/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'surdo.kz' })).toHaveAttribute('href', 'http://www.surdo.kz');
  expect(screen.getByText(/All rights to the videos stay with their authors/)).toBeInTheDocument();
});

test('lists the five most similar sets first and all of them on request', async () => {
  show();
  const rows = within(await screen.findByRole('table', { name: 'The five most similar sets' })).getAllByRole('row');
  expect(rows).toHaveLength(6);
  expect(rows[1]).toHaveTextContent(kazakh.similar.sets[0].name);
  await userEvent.click(screen.getByText(/^Show all/));
  const all = screen.getByRole('table', { name: 'All sets with at least 1,000 words' });
  expect(within(all).getAllByRole('row')).toHaveLength(kazakh.similar.sets.length + 1);
});

test('offers another try when the file does not load', async () => {
  fetch.mockResolvedValueOnce({ ok: false, status: 500 });
  show();
  await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('list', { name: 'Kazakh words' })).toBeInTheDocument();
});
