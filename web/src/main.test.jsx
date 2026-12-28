import { act, fireEvent, screen } from '@testing-library/react';

// The search fields read their text from the URL. If the router updated the URL as a low-priority
// transition, React would put the old text back between two fast keystrokes and lose letters.
it('keeps every letter when typing faster than the router can render', async () => {
  vi.stubGlobal('fetch', async () => ({
    ok: true,
    json: async () => ({
      totals: { records: 1 },
      languages: [],
      handshapes: [{ id: 'fk3', records: 1, words: 1, skeleton: null }],
    }),
  }));
  window.location.hash = '#/handshapes';
  document.body.innerHTML = '<div id="root"></div>';
  await act(() => import('./main.jsx'));
  const field = await screen.findByLabelText('Class name');

  // Outside act(), so that updates run with the same priorities as in a browser.
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  for (const letter of 'ijb1x') {
    setValue.call(field, field.value + letter);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  expect(field).toHaveValue('ijb1x');
  expect(window.location.hash).toBe('#/handshapes?q=ijb1x');
  fireEvent.blur(field);
  vi.unstubAllGlobals();
});
