import { render, screen } from '@testing-library/react';
import HandGlyph, { BONES } from './HandGlyph.jsx';

const hand = Array.from({ length: 21 }, (_, i) => [i / 20, -i / 40]);

it('draws every joint and bone inside the box', () => {
  render(<HandGlyph skeleton={hand} title="Handshape ej" />);
  const svg = screen.getByRole('img', { name: 'Handshape ej' });
  const joints = [...svg.querySelectorAll('circle')];
  expect(joints).toHaveLength(21);
  expect(svg.querySelectorAll('line')).toHaveLength(BONES.length);
  for (const joint of joints) {
    for (const axis of ['cx', 'cy']) {
      const value = Number(joint.getAttribute(axis));
      expect(value).toBeGreaterThanOrEqual(10 - 1e-6);
      expect(value).toBeLessThanOrEqual(90 + 1e-6);
    }
  }
});

it('is hidden from screen readers without a title', () => {
  const { container } = render(<HandGlyph skeleton={hand} />);
  expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
});

it('says when there is no sample', () => {
  render(<HandGlyph skeleton={null} />);
  expect(screen.getByText('No sample')).toBeInTheDocument();
});
