/** Landmark pairs joined by a bone, in MediaPipe hand order (0 = wrist). */
export const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

/** Draws a handshape skeleton (21 [x, y] points) fitted into a square. */
export default function HandGlyph({ skeleton, size = 96, title, color = 'currentColor' }) {
  if (!skeleton) {
    return (
      <span className="glyph-missing" style={{ width: size, height: size }}>
        No sample
      </span>
    );
  }
  const xs = skeleton.map((p) => p[0]);
  const ys = skeleton.map((p) => p[1]);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const width = Math.max(...xs) - left;
  const height = Math.max(...ys) - top;
  const scale = 80 / Math.max(width, height, 0.001);
  const dx = 50 - (left + width / 2) * scale;
  const dy = 50 - (top + height / 2) * scale;
  const points = skeleton.map(([x, y]) => [x * scale + dx, y * scale + dy]);

  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <g stroke={color} strokeWidth="3" strokeLinecap="round">
        {BONES.map(([a, b]) => (
          <line key={`${a}-${b}`} x1={points[a][0]} y1={points[a][1]} x2={points[b][0]} y2={points[b][1]} />
        ))}
      </g>
      {points.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i === 0 ? 4 : 2.6} fill={color} />
      ))}
    </svg>
  );
}
