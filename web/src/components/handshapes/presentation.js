/**
 * The four classes drawn on the slide "What are the classes of words?" of the project's 2024
 * presentation, described in words. No other class name has a documented meaning.
 */
const DRAWN = {
  ek: {
    text: 'a flat, upright hand with the four fingers together and the thumb across the palm',
    extended: ['index', 'middle', 'ring', 'little'],
  },
  eka: {
    text: 'the fingers together, bent at the knuckles and pointing sideways',
    extended: ['index', 'middle', 'ring', 'little'],
  },
  gk: {
    text: 'the index and middle fingers extended and held together',
    extended: ['index', 'middle'],
  },
  hk: {
    text: 'the index and middle fingers extended and spread in a V',
    extended: ['index', 'middle'],
  },
};

export const DRAWN_IDS = Object.keys(DRAWN);

export const drawnClass = (id) => (Object.hasOwn(DRAWN, id) ? DRAWN[id] : null);

/** Whether the fingers read from the sample are the ones extended on the slide. */
export const matchesDrawing = (id, extended) =>
  drawnClass(id).extended.join() === (extended ?? []).join();
