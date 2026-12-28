import { bonesPath, palmPath } from './hand.js';

/**
 * A hand drawn as its bones over a thick outline, which makes the pose readable at any size.
 * `points` come from fitHand(); `bones` is the line width. Colours: --hand-skin and --hand-bone.
 */
export default function Hand({ points, bones = 2, skin = bones * 6 }) {
  const path = bonesPath(points);
  return (
    <g className="home-hand">
      <path className="home-hand-skin" d={palmPath(points) + path} strokeWidth={skin} />
      {bones > 0 && <path className="home-hand-bones" d={path} strokeWidth={bones} />}
    </g>
  );
}
