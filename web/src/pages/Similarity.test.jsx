import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { clearCache } from '../lib/data.js';
import Similarity from './Similarity.jsx';

const similarity = {
  metric: 'test',
  languages: ['finnish', 'french', 'polish', 'turkish'],
  matrix: [
    [1, 0.6, 0.61, 0.62],
    [0.6, 1, 0.7, 0.9],
    [0.61, 0.7, 1, 0.8],
    [0.62, 0.9, 0.8, 1],
  ],
};
const index = {
  languages: [
    { id: 'finnish', name: 'Finnish', words: 97 },
    { id: 'french', name: 'French', words: 5150 },
    { id: 'polish', name: 'Polish', words: 4541 },
    { id: 'turkish', name: 'Turkish', words: 4956 },
  ],
  handshapes: [{ id: 'ej' }],
};
const respond = (url) =>
  Promise.resolve({ ok: true, json: () => Promise.resolve(url.includes('similarity') ? similarity : index) });

const Address = () => <p data-testid="address">{useLocation().search}</p>;
const open = (path = '/similarity') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Similarity />
      <Address />
    </MemoryRouter>,
  );
const columns = () => screen.getAllByRole('columnheader').map((cell) => cell.textContent);

beforeEach(() => {
  clearCache();
  vi.stubGlobal('fetch', vi.fn(respond));
});
afterEach(() => vi.unstubAllGlobals());

test('ranks the other languages, links to the bar charts and marks small sets', async () => {
  open('/similarity?lang=french');
  const links = within(await screen.findByRole('list')).getAllByRole('link');
  expect(links.map((link) => link.textContent)).toEqual(['Turkish0.90', 'Polish0.70', 'Finnish *0.60']);
  expect(links[0]).toHaveAttribute('href', '/bars?lang=french,turkish');
  expect(screen.getByText(/does not mean the languages are related/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /limits of the data/ })).toHaveAttribute('href', '/about?lang=french');
});

test('order and selected language are kept in the URL', async () => {
  const user = userEvent.setup();
  open();
  await user.selectOptions(await screen.findByLabelText('Order of the matrix'), 'name');
  expect(columns()).toEqual(['Finnish *', 'French', 'Polish', 'Turkish']);
  await user.selectOptions(screen.getByLabelText('Language'), 'polish');
  expect(screen.getByRole('heading', { name: 'Polish' })).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Polish. Closest: Turkish 0.80, French 0.70, Finnish 0.61.');
  const address = new URLSearchParams(screen.getByTestId('address').textContent);
  expect([address.get('order'), address.get('lang')]).toEqual(['name', 'polish']);
  await user.selectOptions(screen.getByLabelText('Order of the matrix'), 'cluster');
  expect(columns()).not.toEqual(['Finnish *', 'French', 'Polish', 'Turkish']);
});

test('a failed request can be retried', async () => {
  const user = userEvent.setup();
  fetch.mockImplementation(() => Promise.resolve({ ok: false, status: 500 }));
  open();
  await screen.findByRole('alert');
  fetch.mockImplementation(respond);
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('heading', { name: 'Turkish' })).toBeInTheDocument();
});
