import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import Layout from './Layout.jsx';

function Address() {
  const { pathname, search } = useLocation();
  return <main data-testid="address">{decodeURIComponent(pathname + search)}</main>;
}

function setup(url) {
  window.scrollTo = vi.fn();
  render(
    <MemoryRouter initialEntries={[url]}>
      <Layout>
        <Address />
      </Layout>
    </MemoryRouter>,
  );
  return { user: userEvent.setup(), content: screen.getByTestId('address').parentElement };
}

it('marks the current page and keeps only the languages when moving on', async () => {
  const { user, content } = setup('/bars?lang=turkish,french&sort=name');
  expect(screen.getByRole('link', { name: 'Bars' })).toHaveAttribute('aria-current', 'page');
  expect(document.title).toBe('Bars | QSL-LEX');
  expect(window.scrollTo).not.toHaveBeenCalled();

  await user.click(screen.getByRole('link', { name: 'Network' }));
  expect(screen.getByTestId('address')).toHaveTextContent('/network?lang=turkish,french');
  expect(screen.getByTestId('address')).not.toHaveTextContent('sort');
  expect(screen.getByRole('link', { name: 'Network' })).toHaveAttribute('aria-current', 'page');
  expect(document.title).toBe('Network | QSL-LEX');
  expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  expect(content).toHaveFocus();
});

it('names the handshape or the word in the title', async () => {
  setup('/handshapes/ej');
  expect(document.title).toBe('ej | Handshapes | QSL-LEX');
  cleanup();
  setup('/words?q=mother');
  expect(document.title).toBe('mother | Words | QSL-LEX');
});

it('moves the focus to the content when the pressed link goes away inside a page', async () => {
  window.scrollTo = vi.fn();
  render(
    <MemoryRouter initialEntries={['/handshapes']}>
      <Layout>
        <Routes>
          <Route path="/handshapes" element={<Link to="/handshapes/ej">Card</Link>} />
          <Route path="/handshapes/:id" element={<p>Detail</p>} />
        </Routes>
      </Layout>
    </MemoryRouter>,
  );
  await userEvent.click(screen.getByRole('link', { name: 'Card' }));
  expect(screen.getByText('Detail').parentElement).toHaveFocus();
});

it('keeps an empty selection empty', async () => {
  const { user } = setup('/bars?lang=');
  await user.click(screen.getByRole('link', { name: 'Bubbles' }));
  expect(screen.getByTestId('address')).toHaveTextContent('/bubbles?lang=');
});

it('closes the menu on Escape and on navigation', async () => {
  const { user } = setup('/');
  const menu = screen.getByRole('button', { name: 'Menu' });
  await user.click(menu);
  expect(menu).toHaveAttribute('aria-expanded', 'true');
  await user.keyboard('{Escape}');
  expect(menu).toHaveAttribute('aria-expanded', 'false');
  expect(menu).toHaveFocus();

  await user.click(menu);
  await user.click(screen.getByRole('link', { name: 'Words' }));
  expect(menu).toHaveAttribute('aria-expanded', 'false');
});

it('moves focus to the content from the skip link without changing the route', async () => {
  const { user, content } = setup('/words');
  await user.tab();
  expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(content).toHaveFocus();
  expect(screen.getByTestId('address')).toHaveTextContent('/words');
});
