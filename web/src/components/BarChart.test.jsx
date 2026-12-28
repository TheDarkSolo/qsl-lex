import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import BarChart, { formatMeasure } from './BarChart.jsx';

const languages = [
  { id: 'turkish', name: 'Turkish' },
  { id: 'latvian', name: 'Latvian' },
];
const rows = [
  {
    id: 'ej',
    skeleton: null,
    values: [
      { share: 50, words: 1200 },
      { share: 0, words: 0 },
    ],
  },
  {
    id: 'fk3',
    skeleton: null,
    values: [
      { share: 0.02, words: 1 },
      { share: 25, words: 30 },
    ],
  },
];

const renderChart = (props) =>
  render(
    <MemoryRouter>
      <BarChart rows={rows} languages={languages} measure="share" max={50} label="Shares" {...props} />
    </MemoryRouter>,
  );

test('each row links to its handshape and names every value', () => {
  renderChart();
  const link = screen.getByRole('link', {
    name: 'ej. Turkish: 50%, 1,200 words. Latvian: 0%, 0 words',
  });
  expect(link).toHaveAttribute('href', '/handshapes/ej');
});

test('one word is not "1 words"', () => {
  renderChart();
  expect(screen.getByRole('link', { name: 'fk3. Turkish: <0.1%, 1 word. Latvian: 25%, 30 words' })).toBeInTheDocument();
});

test('bar length follows the measure and its maximum', () => {
  const lengths = (container) =>
    [...container.querySelectorAll('.bars-bar')].map((bar) => Number(bar.style.getPropertyValue('--bar')));
  const { container, unmount } = renderChart();
  expect(lengths(container)).toEqual([1, 0, 0.0004, 0.5]);
  unmount();
  const words = renderChart({ measure: 'words', max: 1200 });
  expect(lengths(words.container)).toEqual([1, 0, 1 / 1200, 0.025]);
});

test('keyboard focus opens the tooltip and Escape closes it', async () => {
  const user = userEvent.setup();
  const { container } = renderChart();
  await user.tab();
  expect(container.querySelector('.tooltip')).toHaveTextContent('50% Turkish, 1,200 words');
  await user.keyboard('{Escape}');
  expect(container.querySelector('.tooltip')).toBeNull();
});

test('a very small share is not shown as zero', () => {
  expect(formatMeasure(0.02, 'share')).toBe('<0.1%');
  expect(formatMeasure(0, 'share')).toBe('0%');
  expect(formatMeasure(1200, 'words')).toBe('1,200');
});
