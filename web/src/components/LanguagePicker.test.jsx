import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import LanguagePicker from './LanguagePicker.jsx';

const LANGUAGES = [
  { id: 'english-india', name: 'English (India)', words: 2679 },
  { id: 'french', name: 'French', words: 5150 },
  { id: 'italian', name: 'Italian', words: 8127 },
  { id: 'turkish', name: 'Turkish', words: 6543 },
];

function setup(initial) {
  const onChange = vi.fn();
  function Page() {
    const [selected, setSelected] = useState(initial);
    return (
      <>
        <LanguagePicker
          languages={LANGUAGES}
          selected={selected}
          onChange={(ids) => { onChange(ids); setSelected(ids); }}
          max={3}
        />
        <button type="button">Next control</button>
      </>
    );
  }
  render(<Page />);
  return { onChange, user: userEvent.setup(), trigger: screen.getByRole('button', { name: 'Choose languages' }) };
}

it('finds and adds a language with the keyboard, then returns focus', async () => {
  const { onChange, user, trigger } = setup(['turkish']);
  await user.tab();
  await user.tab();
  expect(trigger).toHaveFocus();
  await user.keyboard('{Enter}');

  const search = screen.getByRole('combobox', { name: 'Search languages' });
  expect(search).toHaveFocus();
  await user.keyboard('i{ArrowDown}{ArrowDown}');
  const italian = screen.getByRole('option', { name: /Italian/ });
  expect(search).toHaveAttribute('aria-activedescendant', italian.id);
  await user.keyboard('{Enter}');
  expect(onChange).toHaveBeenLastCalledWith(['turkish', 'italian']);
  expect(italian).toHaveAttribute('aria-selected', 'true');

  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
});

it('blocks more languages at the limit and says why', async () => {
  const { onChange, user, trigger } = setup(['turkish', 'french', 'italian']);
  await user.click(trigger);
  const fourth = screen.getByRole('option', { name: /English/ });
  expect(fourth).toHaveAttribute('aria-disabled', 'true');
  expect(screen.getByText('3 of 3 selected. Remove one to choose another.')).toBeVisible();
  await user.click(fourth);
  expect(onChange).not.toHaveBeenCalled();

  await user.click(screen.getByRole('option', { name: /French/ }));
  expect(onChange).toHaveBeenLastCalledWith(['turkish', 'italian']);
  expect(fourth).toHaveAttribute('aria-disabled', 'false');
});

it('removes a language from its chip and keeps focus in the picker', async () => {
  const { onChange, user, trigger } = setup(['turkish', 'french']);
  await user.click(screen.getByRole('button', { name: 'Remove Turkish' }));
  expect(onChange).toHaveBeenLastCalledWith(['french']);
  expect(trigger).toHaveFocus();
});

it('closes on a click outside and when focus moves on', async () => {
  const { user, trigger } = setup([]);
  await user.click(trigger);
  await user.click(document.body);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

  await user.click(trigger);
  const done = within(screen.getByRole('dialog')).getByRole('button', { name: 'Done' });
  done.focus();
  await user.tab();
  expect(screen.getByRole('button', { name: 'Next control' })).toHaveFocus();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('says when no language matches', async () => {
  const { user, trigger } = setup([]);
  await user.click(trigger);
  await user.keyboard('zzz');
  expect(screen.queryByRole('option')).not.toBeInTheDocument();
  expect(screen.getByText('No language matches this search.')).toBeVisible();
});
