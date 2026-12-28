/** Centre a skeleton and scale it to unit size, so only its form is left to compare. */
function normalise(skeleton) {
  const n = skeleton.length;
  const cx = skeleton.reduce((sum, [x]) => sum + x, 0) / n;
  const cy = skeleton.reduce((sum, [, y]) => sum + y, 0) / n;
  const centred = skeleton.map(([x, y]) => [x - cx, y - cy]);
  const size = Math.hypot(...centred.flat()) || 1;
  return centred.map(([x, y]) => [x / size, y / size]);
}

/**
 * The classes whose sample skeleton is closest to the given class, closest first.
 * Samples already share one direction and one side (see the pipeline), so points can be compared
 * directly once size and position are taken out.
 */
export function closestHandshapes(handshapes, id, limit = 6) {
  const target = handshapes.find((shape) => shape.id === id);
  if (!target?.skeleton) return [];
  const reference = normalise(target.skeleton);
  return handshapes
    .filter((shape) => shape.id !== id && shape.skeleton)
    .map((shape) => {
      const points = normalise(shape.skeleton);
      const gaps = points.flatMap(([x, y], i) => [x - reference[i][0], y - reference[i][1]]);
      return { id: shape.id, skeleton: shape.skeleton, distance: Math.hypot(...gaps) };
    })
    .sort((a, b) => a.distance - b.distance)
    .slice(0, limit);
}
