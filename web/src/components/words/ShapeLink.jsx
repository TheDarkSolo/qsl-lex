import { Link } from 'react-router-dom';
import HandGlyph from '../HandGlyph.jsx';
import { formatNumber, formatPercent } from '../../lib/format.js';
import { useHandshapePath } from '../../lib/links.js';

/** One handshape of a word in one language: skeleton, name and share, with the exact count on hover or focus. */
export default function ShapeLink({ shape, use, frames, size = 40 }) {
  const handshapePath = useHandshapePath();
  const count = `${formatNumber(use.frames)} of ${formatNumber(frames)} ${frames === 1 ? 'hand' : 'hands'}`;
  return (
    <Link
      className="words-shape"
      to={handshapePath(shape.id)}
      aria-label={`Handshape ${shape.id}, ${formatPercent(use.share)}, ${count}`}
    >
      <HandGlyph skeleton={shape.skeleton} size={size} />
      <span className="words-shape-name">{shape.id}</span>
      <span className="words-shape-share">{formatPercent(use.share)}</span>
      <span className="tooltip words-tooltip" aria-hidden="true">
        {shape.id}: {count}
      </span>
    </Link>
  );
}
