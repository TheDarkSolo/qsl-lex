import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { clearCache } from '../lib/data.js';
import Words from './Words.jsx';

const skeleton = Array.from({ length: 21 }, (_, i) => [i / 20, (i % 4) / 4]);
const index = {
  languages: ['Turkish', 'Czech', 'French', 'Urdu'].map((name) => ({ id: name.toLowerCase(), name })),
  handshapes: [
    { id: 'ej', skeleton },
    { id: 'ij', skeleton },
    { id: 'fk', skeleton: null },
  ],
};
const files = {
  'index.json': index,
  'words/a.json': {
    abilitytowork: {
      turkish: [10, [[1, 9], [0, 1]]],
      czech: [10, [[0, 6], [1, 4]]],
      french: [10, [[0, 8], [2, 2]]],
      urdu: [10, [[0, 5], [1, 5]]],
    },
    able: { turkish: [4, [[0, 4]]], czech: [4, [[1, 4]]] },
    abandon: { turkish: [4, [[0, 4]]] },
  },
  'words/c.json': { construct: { turkish: [4, [[0, 4]]] } },
  'words/e.json': { email: { turkish: [4, [[0, 4]]] }, 'e-mail': { turkish: [4, [[1, 4]]], czech: [4, [[1, 4]]] } },
};

let failing;
let location;

function Location() {
  location = useLocation();
  return null;
}

function open(url) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Words />
      <Location />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  window.scrollTo = vi.fn();
  clearCache();
  failing = new Set();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      const path = url.split('data/')[1];
      const ok = path in files && !failing.has(path);
      return { ok, status: ok ? 200 : 500, json: async () => files[path] };
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

test('groups languages by main handshape, largest group first', async () => {
  open('/words?q=Ability-to work');
  expect(await screen.findByText('3 of 4 languages use ej most.')).toBeInTheDocument();
  const group = screen.getByRole('region', { name: 'Main handshape ej' });
  expect(within(group).getByRole('link', { name: 'Czech' })).toHaveAttribute(
    'href',
    '/network?lang=czech&word=abilitytowork',
  );
  expect(within(group).queryByRole('link', { name: 'Turkish' })).not.toBeInTheDocument();
  expect(within(group).getByText('Tied with ij')).toBeInTheDocument();
  expect(within(group).getByRole('link', { name: 'Handshape fk, 20%, 2 of 10 hands' })).toHaveAttribute(
    'href',
    '/handshapes/fk',
  );
  const others = screen.getByRole('heading', { name: 'Main handshape in one language only' }).parentElement;
  expect(within(others).getByRole('link', { name: 'Turkish' })).toBeInTheDocument();
});

test('the table shows the same numbers', async () => {
  open('/words?q=abilitytowork');
  await userEvent.click(await screen.findByRole('button', { name: 'Show table' }));
  expect(screen.getByRole('row', { name: 'French ej 80% fk 20% 10' })).toBeInTheDocument();
});

test('the search box works with the keyboard alone', async () => {
  const user = userEvent.setup();
  open('/words');
  const box = screen.getByRole('combobox', { name: 'Word in English' });
  await user.type(box, 'AB');
  const options = await screen.findAllByRole('option');
  // Same rank, so the word found in more languages comes first.
  expect(options.map((option) => option.textContent)).toEqual([
    'abilitytowork4 languages',
    'able2 languages',
    'abandon1 language',
  ]);
  await user.keyboard('{ArrowDown}{ArrowDown}');
  expect(box).toHaveAttribute('aria-activedescendant', options[1].id);
  expect(options[1]).toHaveAttribute('aria-selected', 'true');
  await user.keyboard('{Escape}');
  expect(box).toHaveAttribute('aria-expanded', 'false');
  await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
  expect(await screen.findByRole('heading', { name: 'able' })).toBeInTheDocument();
  expect(location.search).toBe('?q=able');
  expect(box).toHaveValue('able');
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
});

test.each(['constructor', '__proto__'])('%s is an unknown word, not an object property', async (word) => {
  files['words/p.json'] = { proton: { turkish: [4, [[0, 4]]] } };
  open(`/words?q=${word}`);
  expect(await screen.findByRole('heading', { name: `No word “${word}”` })).toBeInTheDocument();
  const closest = word === 'constructor' ? 'construct' : 'proton';
  expect(screen.getByRole('link', { name: closest })).toHaveAttribute('href', `/words?q=${closest}`);
});

test('searching keeps the languages chosen on another page', async () => {
  const user = userEvent.setup();
  open('/words?lang=czech');
  await user.type(screen.getByRole('combobox', { name: 'Word in English' }), 'able{Enter}');
  expect(await screen.findByRole('heading', { name: 'able' })).toBeInTheDocument();
  expect(location.search).toBe('?lang=czech&q=able');
});

test('a word link moves to the top and to the new heading, a search does not', async () => {
  const user = userEvent.setup();
  open('/words?q=email');
  await user.click(await screen.findByRole('link', { name: 'e-mail' }));
  expect(screen.getByRole('heading', { name: 'e-mail' })).toHaveFocus();
  expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  window.scrollTo.mockClear();

  const box = screen.getByRole('combobox', { name: 'Word in English' });
  await user.clear(box);
  await user.type(box, 'able{Enter}');
  expect(await screen.findByText('able. Each of the 2 languages has a different main handshape.')).toHaveAttribute(
    'role',
    'status',
  );
  expect(box).toHaveFocus();
  expect(window.scrollTo).not.toHaveBeenCalled();
});

test('says why there are no words starting with x and requests no file for them', async () => {
  open('/words?q=xylophone');
  expect(await screen.findByText(/no words starting with x/)).toBeInTheDocument();
  expect(fetch.mock.calls.flat().filter((url) => url.includes('words/'))).toEqual([]);
});

test('offers the other spelling of a word', async () => {
  open('/words?q=email');
  expect(await screen.findByRole('heading', { name: 'email' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'e-mail' })).toHaveAttribute('href', '/words?q=e-mail');
});

test('a failed word file can be loaded again', async () => {
  failing.add('words/a.json');
  open('/words?q=able');
  const alert = await screen.findByRole('alert');
  failing.clear();
  await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('heading', { name: 'able' })).toBeInTheDocument();
});
