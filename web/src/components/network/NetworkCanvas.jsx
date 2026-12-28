import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { select, zoom, zoomIdentity } from 'd3';
import { formatNumber, formatWords } from '../../lib/format.js';
import { highlight } from './graph.js';
import { drawNetwork, dotRadius, readTheme } from './render.js';

const MAX_ZOOM = 16;
const WORD_ZOOM = 5;
const FLY_MS = 700;
const MARGIN = 14;
/** Same sizes as .network-panel in Network.css. */
const NARROW = 720;
const PANEL_WIDTH = 352;
const POINTER_REACH = 9;

const media = (query) => window.matchMedia?.(query);

/** One finger scrolls the page and two move the drawing. The second line is the default of d3-zoom. */
const allowGesture = (event) =>
  !(event.type === 'touchstart' && event.touches.length < 2) &&
  (!event.ctrlKey || event.type === 'wheel') && !event.button;

/** The part of the canvas that the open panel does not cover. */
function freeArea({ width, height }, panelOpen) {
  if (!panelOpen) return { width, height };
  return width < NARROW ? { width, height: height * 0.45 } : { width: width - PANEL_WIDTH, height };
}

const centredOn = (x, y, k, area) =>
  zoomIdentity.translate(area.width / 2 - k * x, area.height / 2 - k * y).scale(k);

function fitBounds({ left, right, top, bottom }, area) {
  const k = Math.min(
    (area.width - 2 * MARGIN) / Math.max(1, right - left),
    (area.height - 2 * MARGIN) / Math.max(1, bottom - top),
    MAX_ZOOM,
  );
  return centredOn((left + right) / 2, (top + bottom) / 2, Math.max(0.02, k), area);
}

/**
 * The drawing. It owns pan, zoom and hover; the selection comes from the page.
 * `focus` is { word } and moves the view each time a new object is passed: to the word, or to
 * the whole network when `word` is null, so that all links of a handshape can be seen.
 */
export default function NetworkCanvas({ graph, summary, word, hub, focus, initialWord, panelOpen, onSelect }) {
  const canvasRef = useRef(null);
  const zoomRef = useRef(null);
  const drawRef = useRef(() => {});
  const [hover, setHover] = useState(null);
  const selection = useMemo(() => ({ word, hub, ...highlight(graph, { word, hub }) }), [graph, word, hub]);

  // The effect below lives as long as the graph and reads the newest props from here.
  const latest = useRef(null);
  useEffect(() => {
    latest.current = { selection, hover: hover?.node ?? null, initialWord, panelOpen };
    drawRef.current();
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const surface = select(canvas);
    const size = { width: 0, height: 0 };
    let transform = zoomIdentity;
    let theme = readTheme(canvas);
    let moved = false;
    let frame = 0;

    const draw = () => {
      frame = 0;
      if (!ctx || !size.width) return;
      const view = { ...size, ratio: canvas.width / size.width, transform };
      drawNetwork(ctx, graph, view, theme, latest.current.selection, latest.current.hover);
    };
    drawRef.current = () => {
      frame ||= requestAnimationFrame(draw);
    };

    const behaviour = zoom()
      .filter(allowGesture)
      .extent(() => [[0, 0], [size.width, size.height]])
      .on('zoom', (event) => {
        transform = event.transform;
        if (event.sourceEvent) moved = true;
        // The tooltip belongs to a place on the screen that has just moved.
        setHover(null);
        drawRef.current();
      });
    surface.call(behaviour).on('dblclick.zoom', null);

    const jump = (target, animate) => {
      const calm = media('(prefers-reduced-motion: reduce)')?.matches;
      (animate && !calm ? surface.transition().duration(FLY_MS) : surface).call(behaviour.transform, target);
    };
    const fit = (animate) => {
      moved = false;
      jump(fitBounds(graph.bounds, freeArea(size, latest.current.panelOpen)), animate);
    };
    const flyTo = (target, animate) => {
      if (!size.width) return;
      if (!target) {
        fit(animate);
        return;
      }
      moved = true;
      jump(centredOn(target.x, target.y, WORD_ZOOM, freeArea(size, latest.current.panelOpen)), animate);
    };
    zoomRef.current = {
      fit: () => fit(true),
      flyTo: (target) => flyTo(target, true),
      by(factor) {
        moved = true;
        surface.interrupt().call(behaviour.scaleBy, factor);
      },
      toWorld: (x, y) => ({ point: transform.invert([x, y]), k: transform.k }),
    };

    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (!width || !height) return;
      const first = !size.width;
      const centre = transform.invert([size.width / 2, size.height / 2]);
      Object.assign(size, { width, height });
      // More than two device pixels per CSS pixel costs time and cannot be seen here.
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      const whole = fitBounds(graph.bounds, size).k;
      behaviour.scaleExtent([whole * 0.6, MAX_ZOOM]);
      if (first) flyTo(latest.current.initialWord, false);
      else if (moved) jump(centredOn(...centre, transform.k, size), false);
      else fit(false);
    });
    observer.observe(canvas);

    const dark = media('(prefers-color-scheme: dark)');
    const onTheme = () => {
      theme = readTheme(canvas);
      drawRef.current();
    };
    dark?.addEventListener('change', onTheme);

    return () => {
      observer.disconnect();
      dark?.removeEventListener('change', onTheme);
      cancelAnimationFrame(frame);
      drawRef.current = () => {};
      surface.interrupt().on('.zoom', null);
    };
  }, [graph]);

  useEffect(() => {
    if (focus) zoomRef.current.flyTo(focus.word);
  }, [focus]);

  const nodeAt = useCallback((event) => {
    const box = canvasRef.current.getBoundingClientRect();
    const [x, y] = [event.clientX - box.left, event.clientY - box.top];
    const { point, k } = zoomRef.current.toWorld(x, y);
    const near = (reach) =>
      graph.hubs.find((each) => Math.hypot(each.x - point[0], each.y - point[1]) <= Math.max(each.radius, reach));
    const node = near(0) ?? graph.wordAt(...point, (dotRadius(k) + POINTER_REACH) / k) ?? near(POINTER_REACH / k);
    return node ? { node, x, y, width: box.width, height: box.height } : null;
  }, [graph]);

  const onPointerMove = (event) => {
    if (event.pointerType === 'touch' || event.buttons) return;
    const next = nodeAt(event);
    if (next?.node !== hover?.node) setHover(next);
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        className={hover ? 'network-canvas network-canvas-hit' : 'network-canvas'}
        role="img"
        aria-label={summary}
        onPointerMove={onPointerMove}
        onPointerLeave={() => setHover(null)}
        onClick={(event) => onSelect(nodeAt(event)?.node ?? null)}
      />
      <div className="network-zoom" role="group" aria-label="Zoom">
        <button type="button" className="button" aria-label="Zoom in" onClick={() => zoomRef.current.by(1.6)}>+</button>
        <button type="button" className="button" aria-label="Zoom out" onClick={() => zoomRef.current.by(1 / 1.6)}>−</button>
        <button type="button" className="button" onClick={() => zoomRef.current.fit()}>Fit</button>
      </div>
      {hover && <Tooltip graph={graph} hover={hover} hub={hub} />}
    </>
  );
}

function Tooltip({ graph, hover, hub }) {
  const { node, x, y, width, height } = hover;
  // Opens towards the middle, so it is never cut off by the edge of the chart.
  const style = {
    left: x, top: y,
    transform: `translate(${x > width / 2 ? 'calc(-100% - 12px)' : '12px'}, ${y > height / 2 ? 'calc(-100% - 12px)' : '12px'})`,
  };
  const linked = graph.tiesOf(node).slice(0, 3).map((tie) => (tie.from === node ? tie.to : tie.from).id);
  return (
    <div className="tooltip" style={style}>
      <strong>{node.name ?? node.id}</strong>
      {node.name ? (
        <>
          <div>{node.language.name}</div>
          <div>Most frequent handshape: {graph.hub(node.shapes[0][0]).id}</div>
        </>
      ) : (
        <>
          <div>Used by {formatWords(node.used)}</div>
          <div>Most frequent handshape of {formatNumber(node.main)}</div>
          {linked.length > 0 && <div>Strongest links: {linked.join(', ')}</div>}
          {hub && hub !== node && (
            <div>Used together with {hub.id}: {formatWords(graph.shared(hub.index, node.index))}</div>
          )}
        </>
      )}
    </div>
  );
}
