import { lazy, Suspense } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import Layout from './components/Layout.jsx';
import { Loading } from './components/Status.jsx';

const Home = lazy(() => import('./pages/Home.jsx'));
const Bubbles = lazy(() => import('./pages/Bubbles.jsx'));
const Bars = lazy(() => import('./pages/Bars.jsx'));
const Network = lazy(() => import('./pages/Network.jsx'));
const Similarity = lazy(() => import('./pages/Similarity.jsx'));
const Handshapes = lazy(() => import('./pages/Handshapes.jsx'));
const Words = lazy(() => import('./pages/Words.jsx'));
const Kazakh = lazy(() => import('./pages/Kazakh.jsx'));
const Alphabet = lazy(() => import('./pages/Alphabet.jsx'));
const Findings = lazy(() => import('./pages/Findings.jsx'));
const About = lazy(() => import('./pages/About.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));

export default function App() {
  // The first part of the address names the page; a new page starts without the old error.
  const section = useLocation().pathname.split('/')[1];
  return (
    <Layout>
      <ErrorBoundary key={section}>
        <Suspense fallback={<Loading label="Loading page" />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/bubbles" element={<Bubbles />} />
            <Route path="/bars" element={<Bars />} />
            <Route path="/network" element={<Network />} />
            <Route path="/similarity" element={<Similarity />} />
            <Route path="/handshapes" element={<Handshapes />} />
            <Route path="/handshapes/:id" element={<Handshapes />} />
            <Route path="/words" element={<Words />} />
            <Route path="/kazakh" element={<Kazakh />} />
            <Route path="/alphabet" element={<Alphabet />} />
            <Route path="/findings" element={<Findings />} />
            <Route path="/about" element={<About />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </Layout>
  );
}
