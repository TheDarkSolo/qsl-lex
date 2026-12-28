import { Link } from 'react-router-dom';
import { useHandshapePath } from '../../lib/links.js';
import { DRAWN_IDS, drawnClass, matchesDrawing } from './presentation.js';

/** What is known about class names. With `id`, about that class; without, about all of them. */
export default function NamesNote({ id, extended }) {
  const handshapePath = useHandshapePath();
  if (!id) {
    return (
      <p className="handshapes-names">
        Class names come from the source dataset. The project’s 2024 presentation showed what four of
        them look like:{' '}
        {DRAWN_IDS.map((drawn, i) => (
          <span key={drawn}>
            {i > 0 && ', '}
            <Link to={handshapePath(drawn)}>{drawn}</Link>
          </span>
        ))}
        . How the other classes got their names is not documented, so look at the hand, not at the
        name.
      </p>
    );
  }
  const drawn = drawnClass(id);
  if (!drawn) {
    return (
      <p className="handshapes-names">
        The name “{id}” comes from the source dataset and its meaning is not documented, so look at
        the hand, not at the name.
      </p>
    );
  }
  return (
    <p className="handshapes-names">
      The name “{id}” comes from the source dataset. The project’s 2024 presentation drew this class
      as {drawn.text}.
      {!matchesDrawing(id, extended) &&
        ' The fingers read from the sample here do not match that drawing.'}
    </p>
  );
}
