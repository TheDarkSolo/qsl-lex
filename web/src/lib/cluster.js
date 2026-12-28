/** Smallest and largest value of a square matrix, leaving out the diagonal. */
export function offDiagonalExtent(matrix) {
  let min = Infinity;
  let max = -Infinity;
  matrix.forEach((row, i) =>
    row.forEach((value, j) => {
      if (i === j) return;
      min = Math.min(min, value);
      max = Math.max(max, value);
    }),
  );
  return min <= max ? [min, max] : [0, 1];
}

/** Every other item, most similar first. Equal values keep the order of the matrix. */
export function rankNeighbours(matrix, item) {
  return matrix[item]
    .map((value, index) => ({ index, value }))
    .filter(({ index }) => index !== item)
    .sort((a, b) => b.value - a.value || a.index - b.index);
}

/** Mean similarity over all pairs with one item in each cluster: this is average linkage. */
function meanSimilarity(matrix, a, b) {
  let sum = 0;
  for (const i of a) for (const j of b) sum += matrix[i][j];
  return sum / (a.length * b.length);
}

/**
 * Join two ordered clusters. A cluster can be read in either direction, so pick the
 * directions that put the most similar items next to each other at the seam.
 */
function join(matrix, a, b) {
  const reversedA = [...a].reverse();
  const reversedB = [...b].reverse();
  let best = null;
  let bestSeam = -Infinity;
  for (const [left, right] of [[a, b], [a, reversedB], [reversedA, b], [reversedA, reversedB]]) {
    const seam = matrix[left[left.length - 1]][right[0]];
    if (seam > bestSeam) {
      bestSeam = seam;
      best = [...left, ...right];
    }
  }
  return best;
}

/**
 * Order the items of a symmetric similarity matrix by hierarchical clustering with average
 * linkage, so that similar items end up close together. Returns item indices.
 * Ties go to the earliest pair, so the same matrix always gives the same order.
 */
export function clusterOrder(matrix) {
  let clusters = matrix.map((_, index) => [index]);
  while (clusters.length > 1) {
    let pair = [0, 1];
    let highest = -Infinity;
    for (let i = 0; i < clusters.length; i += 1) {
      for (let j = i + 1; j < clusters.length; j += 1) {
        const value = meanSimilarity(matrix, clusters[i], clusters[j]);
        if (value > highest) {
          highest = value;
          pair = [i, j];
        }
      }
    }
    const [i, j] = pair;
    const merged = join(matrix, clusters[i], clusters[j]);
    clusters = clusters.map((cluster, k) => (k === i ? merged : cluster)).filter((_, k) => k !== j);
  }
  return clusters[0] ?? [];
}
