import { act, renderHook } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { parseLanguages, parseSlots, slotColor, useSelectedLanguages } from './selection.js';

const KNOWN = ['turkish', 'french', 'italian', 'polish'];

function setup(url, knownIds = KNOWN) {
  return renderHook(
    () => {
      const [selected, setSelected] = useSelectedLanguages(knownIds);
      return {
        selected,
        setSelected,
        colors: Object.fromEntries(selected.map((id, position) => [id, slotColor(position)])),
        params: new URLSearchParams(useLocation().search),
      };
    },
    { wrapper: ({ children }) => <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter> },
  );
}

describe('parsing', () => {
  it('drops unknown and repeated ids and keeps at most three', () => {
    expect(parseLanguages('french,klingon,french,italian', KNOWN)).toEqual(['french', 'italian']);
    expect(parseLanguages('turkish,french,italian,polish', KNOWN)).toEqual(['turkish', 'french', 'italian']);
    expect(parseLanguages(null, KNOWN)).toEqual([]);
  });

  it('reads an empty place as a free slot', () => {
    expect(parseSlots('turkish,,italian', KNOWN)).toEqual(['turkish', null, 'italian']);
  });
});

describe('useSelectedLanguages', () => {
  it('uses the default without a parameter and nothing with an empty one', () => {
    expect(setup('/bars').result.current.selected).toEqual(['turkish']);
    expect(setup('/bars?lang=').result.current.selected).toEqual([]);
  });

  it('keeps the colours of the languages that stay when one is removed', () => {
    const { result } = setup('/bars?lang=turkish,french,italian&sort=name');
    const before = result.current.colors;

    act(() => result.current.setSelected(['french', 'italian']));
    expect(result.current.selected).toEqual(['french', 'italian']);
    expect(result.current.colors).toEqual({ french: before.french, italian: before.italian });
    expect(result.current.params.get('sort')).toBe('name');

    act(() => result.current.setSelected(['french', 'italian', 'polish']));
    expect(result.current.colors).toEqual({
      french: before.french,
      italian: before.italian,
      polish: before.turkish,
    });
  });

  it('gives the same colours when a shared link is opened', () => {
    const { result } = setup('/bars?lang=,french');
    expect(result.current.colors).toEqual({ french: 'var(--series-2)' });
  });

  it('remembers that everything was removed', () => {
    const { result } = setup('/bars');
    act(() => result.current.setSelected([]));
    expect(result.current.selected).toEqual([]);
    expect(result.current.params.get('lang')).toBe('');
  });
});
