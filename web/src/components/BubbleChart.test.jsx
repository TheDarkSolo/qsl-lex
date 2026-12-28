import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom';
import BubbleChart, { bubbleAt, packBubbles } from './BubbleChart.jsx';
import { handshapeRows } from '../lib/counts.js';

const skeleton = Array.from({ length: 21 }, (_, i) => [i / 21, -i / 21]);
const handshapes = ['ej', 'ij', 'fk'].map((id) => ({ id, skeleton }));
const languages = [
  {
    id: 'turkish',
    name: 'Turkish',
    words: [
      ['a', 9, [[0, 5], [1, 4]]],
      ['b', 9, [[0, 5], [2, 4]]],
      ['c', 9, [[0, 5], [1, 4]]],
      ['d', 9, [[0, 9]]],
    ],
  },
  // Half the vocabulary: "ej" has fewer words here but the same share.
  { id: 'greek', name: 'Greek', words: [['a', 9, [[0, 5], [1, 4]]], ['b', 9, [[0, 9]]]] },
];
const rows = handshapeRows(languages, handshapes);

function Detail() {
  return <p>Page of {useParams().id}</p>;
}

const renderChart = () =>
  render(
    <MemoryRouter>
      <Routes>
        <Route
          path="/"
          element={<BubbleChart languages={languages} rows={rows} handshapes={handshapes} />}
        />
        <Route path="/handshapes/:id" element={<Detail />} />
      </Routes>
    </MemoryRouter>,
  );

const chart = (name) => screen.getByRole('group', { name: `Handshapes in ${name}` });
const bubble = (name, id) => within(chart(name)).getByRole('link', { name: new RegExp(`^${id},`) });

describe('packBubbles', () => {
  const { scale, charts } = packBubbles(rows, 2, 400);

  it('uses one scale, so area follows the share in every chart', () => {
    for (const leaf of charts.flat()) expect(leaf.r ** 2).toBeCloseTo(scale ** 2 * leaf.share, 6);
    expect(charts[0][0].r).toBeCloseTo(charts[1][0].r, 6);
  });

  it('keeps circles inside the square and leaves out unused handshapes', () => {
    for (const { x, y, r } of charts.flat()) {
      expect(Math.hypot(x - 200, y - 200) + r).toBeLessThanOrEqual(200);
    }
    expect(charts[1].map((leaf) => leaf.id)).toEqual(['ej', 'ij']);
  });

  it('finds a tiny circle from a near miss, but nothing far away', () => {
    const tiny = [{ id: 'fk', x: 50, y: 50, r: 1 }];
    expect(bubbleAt(tiny, 55, 50).id).toBe('fk');
    expect(bubbleAt(tiny, 80, 50)).toBeNull();
  });
});

describe('BubbleChart', () => {
  it('has one tab stop per chart and moves by rank with the arrow keys', async () => {
    const user = userEvent.setup();
    renderChart();
    const stops = within(chart('Turkish'))
      .getAllByRole('link')
      .filter((link) => link.getAttribute('tabindex') === '0');
    expect(stops).toEqual([bubble('Turkish', 'ej')]);

    await user.tab();
    expect(bubble('Turkish', 'ej')).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(bubble('Turkish', 'ij')).toHaveFocus();
    expect(bubble('Turkish', 'ij')).toHaveAttribute('tabindex', '0');
    await user.keyboard('{End}');
    expect(bubble('Turkish', 'fk')).toHaveFocus();
    expect(screen.getByRole('tooltip')).toHaveTextContent('Greeknot used');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('highlights the focused handshape in every chart', () => {
    renderChart();
    fireEvent.focus(bubble('Turkish', 'ij'));
    expect(bubble('Turkish', 'ij')).toHaveClass('is-active');
    expect(bubble('Greek', 'ij')).toHaveClass('is-active');
    expect(bubble('Greek', 'ej')).toHaveClass('is-dim');
    expect(screen.getByRole('tooltip')).toHaveTextContent('50%, 2 words');
  });

  it('opens the handshape page on click', async () => {
    renderChart();
    await userEvent.click(bubble('Greek', 'ij'));
    expect(screen.getByText('Page of ij')).toBeInTheDocument();
  });
});
