import { Link } from 'react-router-dom';
import { image } from './images.js';
import { usePagePath } from './usePagePath.js';

/**
 * The photograph the project started with. The text stays in the sky and the button in the grass,
 * so that nothing covers the rider and the flock.
 */
export default function Hero({ onContinue }) {
  const pagePath = usePagePath();
  return (
    <header className="home-hero">
      <picture>
        {/* On a phone held upright the wide photo would be enlarged; this cut keeps the rider sharp. */}
        <source media="(max-aspect-ratio: 5/8)" srcSet={image('steppe-tall')} width="700" height="1118" />
        <img
          className="home-hero-photo"
          srcSet={`${image('steppe-1120')} 1120w, ${image('steppe')} 1680w`}
          sizes="max(100vw, 150vh)"
          src={image('steppe')}
          width="1680"
          height="1118"
          alt="A rider on a chestnut horse beside a flock of sheep on the steppe at sunset"
          fetchPriority="high"
          decoding="async"
        />
      </picture>
      <div className="home-hero-text">
        <h1>
          Kazakh <span>Sign Language</span>
        </h1>
        <p>
          <span>Hands That Speak,</span> <span>Hearts That Understand</span>
        </p>
      </div>
      <div className="home-hero-actions">
        <Link className="home-go" to={pagePath('/bubbles')}>
          Go!
        </Link>
        <button type="button" className="home-down" onClick={onContinue} aria-label="Scroll to About the project">
          <svg viewBox="0 0 40 20" width="40" height="20" aria-hidden="true">
            <path d="M3 3l17 13L37 3" />
          </svg>
        </button>
      </div>
    </header>
  );
}
