import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App.jsx';
import './styles/tokens.css';
import './styles/base.css';

// HashRouter keeps deep links working on static hosts such as GitHub Pages.
// Transitions are off because they delay URL updates, and search fields bound to the
// URL would drop fast keystrokes.
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <HashRouter useTransitions={false}>
      <App />
    </HashRouter>
  </StrictMode>,
);
