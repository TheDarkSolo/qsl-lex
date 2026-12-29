import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { languageSearch } from '../lib/links.js';
import './Layout.css';

const PAGES = [
  ['bubbles', 'Bubbles'],
  ['bars', 'Bars'],
  ['network', 'Network'],
  ['similarity', 'Similarity'],
  ['handshapes', 'Handshapes'],
  ['words', 'Words'],
  ['alphabet', 'Alphabet'],
  ['findings', 'Findings'],
  ['about', 'About'],
];

const HOME_TITLE = 'QSL-LEX: sign language visualization';

/** A handshape or a word has its own title, so tabs and the browser history can be told apart. */
function pageTitle(pathname, params) {
  const [, section, id] = pathname.split('/');
  if (!section) return HOME_TITLE;
  const label = PAGES.find(([path]) => path === section)?.[1] ?? 'Page not found';
  const item = section === 'handshapes' ? id : section === 'words' && params.get('q')?.trim();
  return `${item ? `${item} | ` : ''}${label} | QSL-LEX`;
}

/** Header, footer and what happens around a page change: title, scroll position and focus. */
export default function Layout({ children }) {
  const { pathname, search } = useLocation();
  // /handshapes and /handshapes/ej are one page: opening a handshape must not move the reader.
  const section = pathname.split('/')[1];

  // The menu belongs to the address it was opened on, so any navigation closes it.
  const [menuOpenAt, setMenuOpenAt] = useState(null);
  const menuOpen = menuOpenAt === pathname;
  const menuButton = useRef(null);
  const content = useRef(null);
  const previousPath = useRef(pathname);

  useEffect(() => {
    // Nothing moves on the first load: Tab has to start at "Skip to content".
    if (previousPath.current === pathname) return;
    const changedSection = previousPath.current.split('/')[1] !== section;
    previousPath.current = pathname;
    if (changedSection) {
      window.scrollTo(0, 0);
      content.current.focus({ preventScroll: true });
    } else if (document.activeElement === document.body) {
      // The pressed link went away with the old view. "Next" stays, and so does the focus on it.
      content.current.focus({ preventScroll: true });
    }
  }, [section, pathname]);

  const params = new URLSearchParams(search);
  const title = pageTitle(pathname, params);
  useEffect(() => {
    document.title = title;
  }, [title]);

  // Other parameters belong to one page; the selected languages are shared by all charts.
  const query = languageSearch(params);

  return (
    <div className="layout">
      <a
        className="layout-skip"
        href="#content"
        onClick={(event) => {
          // The part after # is the route, so the browser must not follow this link itself.
          event.preventDefault();
          content.current.focus();
        }}
      >
        Skip to content
      </a>

      <header
        className="layout-header"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && menuOpen) {
            setMenuOpenAt(null);
            menuButton.current.focus();
          }
        }}
      >
        <div className="layout-bar">
          <Link className="layout-wordmark" to={{ pathname: '/', search: query }}>
            QSL-LEX
          </Link>
          <button
            type="button"
            className="layout-menu-button"
            ref={menuButton}
            aria-expanded={menuOpen}
            aria-controls="layout-nav"
            onClick={() => setMenuOpenAt(menuOpen ? null : pathname)}
          >
            Menu
          </button>
          <nav id="layout-nav" className="layout-nav" aria-label="Main" data-open={menuOpen}>
            {PAGES.map(([path, label]) => (
              <NavLink
                key={path}
                to={{ pathname: `/${path}`, search: query }}
                onClick={() => setMenuOpenAt(null)}
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <div className="layout-content" ref={content} tabIndex={-1}>
        {children}
      </div>

      <footer className="layout-footer">
        <div className="layout-footer-inner">
          <p>QSL-LEX. A Nazarbayev University senior project.</p>
          {/* The home page ends with the team already. */}
          {section && (
            <p>
              Team: Nurtore Amangeldi, Aslanbay Myrkalykov, Yerslan Shakenov, Ayan Zhapsar.
              Supervisors: Anara Sandygulova, Medet Mukushev.
            </p>
          )}
          <p>
            <a href="https://github.com/TheDarkSolo/signLanguage">Source code on GitHub</a>
          </p>
        </div>
      </footer>
    </div>
  );
}
