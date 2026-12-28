import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SimilarityMatrix from './SimilarityMatrix.jsx';

const props = {
  languages: [
    { id: 'a', name: 'Alpha', words: 5000, small: false },
    { id: 'b', name: 'Beta', words: 90, small: true },
    { id: 'c', name: 'Gamma', words: 4000, small: false },
  ],
  matrix: [
    [1, 0.6, 0.9],
    [0.6, 1, 0.7],
    [0.9, 0.7, 1],
  ],
  order: [0, 2, 1],
  selectedId: 'a',
};

test('is one tab stop, and arrow keys move between cells and show the value', async () => {
  const user = userEvent.setup();
  render(<SimilarityMatrix {...props} onSelect={() => {}} />);
  await user.tab();
  expect(screen.getByRole('gridcell', { name: 'Alpha, same language' })).toHaveFocus();
  await user.keyboard('{ArrowRight}');
  expect(screen.getByRole('gridcell', { name: 'Alpha and Gamma: 0.90' })).toHaveFocus();
  expect(screen.getByRole('tooltip')).toHaveTextContent('0.90Alpha and Gamma');
  await user.keyboard('{End}{ArrowRight}{ArrowDown}');
  expect(screen.getByRole('gridcell', { name: 'Gamma and Beta: 0.70' })).toHaveFocus();
  expect(screen.getByRole('tooltip')).toHaveTextContent('Beta has only 90 words');
  await user.tab();
  expect(document.body).toHaveFocus();
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
});

test('hover shows the pair, and Enter or a click selects the language of the row', async () => {
  const user = userEvent.setup();
  const onSelect = vi.fn();
  render(<SimilarityMatrix {...props} onSelect={onSelect} />);
  await user.hover(screen.getByRole('gridcell', { name: 'Beta and Alpha: 0.60' }));
  expect(screen.getByRole('tooltip')).toHaveTextContent('Beta and Alpha');
  await user.click(screen.getByRole('gridcell', { name: 'Gamma and Alpha: 0.90' }));
  expect(onSelect).toHaveBeenLastCalledWith('c');
  await user.keyboard('{ArrowDown}{Enter}');
  expect(onSelect).toHaveBeenLastCalledWith('b');
});

test('colour level covers the off-diagonal range only, and numbers can replace colours', () => {
  const { rerender } = render(<SimilarityMatrix {...props} onSelect={() => {}} />);
  const level = (name) => screen.getByRole('gridcell', { name }).style.getPropertyValue('--level');
  expect(level('Alpha and Beta: 0.60')).toBe('0.0%');
  expect(level('Alpha and Gamma: 0.90')).toBe('100.0%');
  expect(level('Alpha, same language')).toBe('');
  rerender(<SimilarityMatrix {...props} onSelect={() => {}} showNumbers />);
  expect(screen.getByRole('gridcell', { name: 'Alpha and Beta: 0.60' })).toHaveTextContent('0.60');
});
