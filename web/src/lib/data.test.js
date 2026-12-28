import { act, renderHook, waitFor } from '@testing-library/react';
import { clearCache, loadJson, useAsync, useLanguages } from './data.js';

const ok = (body) => ({ ok: true, json: async () => body });

beforeEach(() => {
  clearCache();
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => vi.unstubAllGlobals());

it('fetches a file once', async () => {
  fetch.mockResolvedValue(ok({ totals: {} }));
  await Promise.all([loadJson('index.json'), loadJson('index.json')]);
  expect(await loadJson('index.json')).toEqual({ totals: {} });
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('reports the failed file and can load it again', async () => {
  fetch.mockResolvedValueOnce({ ok: false, status: 404 }).mockResolvedValueOnce(ok([1]));
  const { result } = renderHook(() => useAsync(() => loadJson('index.json'), 'index'));
  await waitFor(() => expect(result.current.error).toBeTruthy());
  expect(result.current.error.message).toBe('Could not load index.json (HTTP 404)');

  act(() => result.current.retry());
  expect(result.current.loading).toBe(true);
  await waitFor(() => expect(result.current.data).toEqual([1]));
  expect(result.current.error).toBeNull();
});

it('names the file when the network fails', async () => {
  fetch.mockRejectedValue(new TypeError('Failed to fetch'));
  await expect(loadJson('index.json')).rejects.toThrow('Could not load index.json. Check the internet connection.');
});

it('ignores an answer for languages that are no longer selected', async () => {
  const answer = {};
  fetch.mockImplementation((url) => {
    const id = url.match(/(\w+)\.json/)[1];
    return new Promise((resolve) => { answer[id] = () => resolve(ok({ id })); });
  });
  const { result, rerender } = renderHook(({ ids }) => useLanguages(ids), {
    initialProps: { ids: ['turkish'] },
  });
  rerender({ ids: ['french'] });
  await act(async () => answer.french());
  await act(async () => answer.turkish());
  expect(result.current.data).toEqual([{ id: 'french' }]);
});
