import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import HandGlyph from '../HandGlyph.jsx';
import { Empty } from '../Status.jsx';
import { closestHandshapes } from './similar.js';

export default function SimilarClasses({ handshapes, id, search }) {
  const closest = useMemo(() => closestHandshapes(handshapes, id), [handshapes, id]);
  return (
    <section className="handshapes-section" aria-labelledby="handshapes-similar">
      <h2 id="handshapes-similar">Classes that look closest</h2>
      {closest.length === 0 ? (
        <Empty>This class has no sample hand to compare.</Empty>
      ) : (
        <>
          <p className="handshapes-note">
            Closest first, by the distance between the sample skeletons.
          </p>
          <ul className="handshapes-grid">
            {closest.map((shape) => (
              <li key={shape.id}>
                <Link
                  className="handshapes-card"
                  to={{ pathname: `/handshapes/${encodeURIComponent(shape.id)}`, search }}
                >
                  <HandGlyph skeleton={shape.skeleton} size={104} />
                  <strong>{shape.id}</strong>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
