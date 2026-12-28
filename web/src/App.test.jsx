import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from './App.jsx';

// The same as a code file that does not load, for example after a new version was published.
vi.mock('./pages/Words.jsx', () => ({
  default: () => {
    throw new Error('Failed to fetch dynamically imported module');
  },
}));

beforeEach(() => {
  window.scrollTo = vi.fn();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500 })));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('keeps the menu when a page fails, and other pages still open', async () => {
  render(
    <MemoryRouter initialEntries={['/words']}>
      <App />
    </MemoryRouter>,
  );
  expect(await screen.findByRole('alert')).toHaveTextContent('This page could not be shown.');
  await userEvent.click(screen.getByRole('link', { name: 'About' }));
  expect(await screen.findByRole('heading', { name: 'About QSL-LEX' })).toBeInTheDocument();
  expect(screen.queryByText(/could not be shown/)).toBeNull();
});
