import { Link } from 'react-router-dom';
import { useWordPath } from '../../lib/links.js';

export default function WordLink({ word, children }) {
  const wordPath = useWordPath();
  return (
    <Link className="words-word" to={wordPath(word)}>
      {children ?? word}
    </Link>
  );
}
