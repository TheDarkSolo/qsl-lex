import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { LoadError, Loading } from '../components/Status.jsx';
import Detail, { UnknownHandshape } from '../components/handshapes/Detail.jsx';
import Gallery from '../components/handshapes/Gallery.jsx';
import { useIndex } from '../lib/data.js';
import './Handshapes.css';

export default function Handshapes() {
  const { id } = useParams();
  const { data: index, error, loading, retry } = useIndex();

  // Links between classes are far down the page, and the router keeps the scroll position.
  useEffect(() => {
    if (id) window.scrollTo(0, 0);
  }, [id]);

  if (loading || error) {
    return (
      <main className="page">
        <h1>Handshapes</h1>
        {error ? <LoadError error={error} onRetry={retry} /> : <Loading label="Loading handshapes" />}
      </main>
    );
  }
  if (!id) return <Gallery handshapes={index.handshapes} total={index.totals.records} />;
  const position = index.handshapes.findIndex((shape) => shape.id === id);
  return position < 0 ? <UnknownHandshape id={id} /> : <Detail index={index} position={position} />;
}
