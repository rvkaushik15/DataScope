// Both routines operate on a numeric, median-imputed matrix. Only the
// projection needs centering and unit-variance scaling from the caller.
function dimensions(rows: number[][]) {
  const width = rows[0]?.length ?? 0;
  if (rows.length < 2 || width < 2 ||
      rows.some(row => row.length !== width || !row.every(Number.isFinite))) {
    throw new Error("Analysis needs a rectangular matrix with at least two finite rows and features.");
  }
  return width;
}

// Symmetric Jacobi rotations diagonalize the correlation matrix while
// accumulating orthonormal eigenvectors. At most 50 features enter this step.
function diagonalize(a: Float64Array[]) {
  const n = a.length;
  const basis = a.map((_, i) => {
    const v = new Float64Array(n);
    v[i] = 1;
    return v;
  });
  for (let sweep = 0; sweep < 40; sweep++) {
    let changed = false;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        const cross = a[p][q];
        if (Math.abs(cross) < 1e-13) continue;
        changed = true;
        // Choose the smaller angle and avoid subtracting nearly equal numbers.
        const tau = (a[q][q] - a[p][p]) / (2 * cross);
        const t = (tau < 0 ? -1 : 1) / (Math.abs(tau) + Math.hypot(1, tau));
        const c = 1 / Math.hypot(1, t);
        const s = c * t;
        a[p][p] -= t * cross;
        a[q][q] += t * cross;
        a[p][q] = a[q][p] = 0;
        for (let k = 0; k < n; k++) {
          const x = basis[p][k], y = basis[q][k];
          basis[p][k] = c * x - s * y;
          basis[q][k] = s * x + c * y;
          if (k === p || k === q) continue;
          const u = a[p][k], v = a[q][k];
          a[k][p] = a[p][k] = c * u - s * v;
          a[k][q] = a[q][k] = s * u + c * v;
        }
      }
    }
    if (!changed) return basis;
  }
  throw new Error("PCA did not converge. Check the scale of your numeric features.");
}

type Pair = [number, number];

export function project(standard: number[][]): { xy: Pair[]; variance: Pair } {
  const d = dimensions(standard);
  const covariance = Array.from({ length: d }, () => new Float64Array(d));
  for (const row of standard) {
    for (let i = 0; i < d; i++) {
      for (let j = 0; j <= i; j++) covariance[i][j] += row[i] * row[j];
    }
  }
  for (let i = 0; i < d; i++) {
    for (let j = 0; j <= i; j++) {
      covariance[j][i] = covariance[i][j] /= standard.length;
    }
  }
  const basis = diagonalize(covariance);
  const spectrum = basis.map((vector, i) => {
    // Keep the most influential loading positive for a repeatable chart.
    let pivot = 0;
    for (let j = 1; j < d; j++) {
      if (Math.abs(vector[j]) > Math.abs(vector[pivot])) pivot = j;
    }
    if (vector[pivot] < 0) for (let j = 0; j < d; j++) vector[j] *= -1;
    return { vector, value: Math.max(0, covariance[i][i]) };
  }).sort((a, b) => b.value - a.value);
  const total = spectrum.reduce((sum, item) => sum + item.value, 0);
  if (!Number.isFinite(total) || total <= 0) {
    throw new Error("PCA needs variation across the selected features.");
  }
  const [first, second] = spectrum;
  const xy = standard.map((row): Pair => {
    let x = 0, y = 0;
    for (let j = 0; j < d; j++) {
      x += row[j] * first.vector[j];
      y += row[j] * second.vector[j];
    }
    return [x, y];
  });
  return { xy, variance: [first.value / total * 100, second.value / total * 100] };
}

type Tree = number | { feature: number; split: number; left: Tree; right: Tree };

// Expected path length for the unfinished part of an isolation tree.
// Use the same harmonic-number approximation as the Python engine.
function remaining(size: number) {
  if (size <= 1) return 0;
  if (size === 2) return 1;
  return 2 * (Math.log(size - 1) + 0.5772156649015329) - 2 * (size - 1) / size;
}

export function isolationScores(standard: number[][]): number[] {
  const d = dimensions(standard);
  const n = standard.length;
  const sampleSize = Math.min(256, n);
  const limit = Math.ceil(Math.log2(sampleSize));
  const trees = 100;
  const indices = Array.from({ length: n }, (_, i) => i);
  const features = Array.from({ length: d }, (_, i) => i);
  const depths = new Float64Array(n);

  // Per-run xorshift32 keeps reanalysis reproducible. Tree choices differ
  // from scikit-learn, so scores need not be identical between engines.
  let state = 42;
  function random() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  }

  // Partial Fisher-Yates shuffle picks rows or candidate columns without replacement.
  function draw(pool: number[], i: number) {
    const j = i + Math.floor(random() * (pool.length - i));
    const value = pool[j];
    pool[j] = pool[i];
    pool[i] = value;
    return value;
  }

  function grow(start: number, end: number, depth: number): Tree {
    if (depth === limit || end - start <= 1) return depth + remaining(end - start);
    for (let f = 0; f < d; f++) {
      const feature = draw(features, f);
      let lo = Infinity, hi = -Infinity;
      for (let i = start; i < end; i++) {
        const value = standard[indices[i]][feature];
        lo = Math.min(lo, value);
        hi = Math.max(hi, value);
      }
      if (lo === hi) continue;
      // Keep both branches populated even for adjacent floating-point values.
      const threshold = lo + random() * (hi - lo);
      const split = threshold > lo && threshold <= hi ? threshold : hi;
      let mid = start;
      for (let i = start; i < end; i++) {
        const row = indices[i];
        if (standard[row][feature] < split) {
          indices[i] = indices[mid];
          indices[mid++] = row;
        }
      }
      return { feature, split, left: grow(start, mid, depth + 1), right: grow(mid, end, depth + 1) };
    }
    return depth + remaining(end - start);
  }

  for (let tree = 0; tree < trees; tree++) {
    for (let i = 0; i < sampleSize; i++) draw(indices, i);
    const root = grow(0, sampleSize, 0);
    for (let i = 0; i < n; i++) {
      let node = root;
      while (typeof node !== "number") {
        node = standard[i][node.feature] < node.split ? node.left : node.right;
      }
      depths[i] += node;
    }
  }
  const scale = trees * remaining(sampleSize);
  return Array.from(depths, depth => 2 ** (-depth / scale));
}
