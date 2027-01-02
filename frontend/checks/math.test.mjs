import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { isolationScores, project } from '../src/engine/math.ts';

// These two bundled numeric fixtures contain no quoted fields. Exclude
// the last column (server labels or wine quality) before fitting either model.
function load(name) {
  const csv = readFileSync(new URL('../../datasets/' + name + '.csv', import.meta.url), 'utf8');
  const raw = csv.trim().split(/\r?\n/).slice(1).map(line => line.split(',').map(Number));
  const labels = raw.map(row => row.pop());
  const means = raw[0].map((_, j) => raw.reduce((sum, row) => sum + row[j], 0) / raw.length);
  const deviations = means.map((m, j) =>
    Math.sqrt(raw.reduce((sum, row) => sum + (row[j] - m) ** 2, 0) / raw.length));
  const rows = raw.map(row => row.map((v, j) => (v - means[j]) / deviations[j]));
  return { labels, rows };
}

function near(actual, expected, epsilon = 1e-7) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} vs ${expected}`);
}

function ranking(rows) {
  const scores = isolationScores(rows);
  assert.equal(scores.length, rows.length);
  assert.ok(scores.every(score => score > 0 && score < 1));
  return scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a]);
}

test('PCA preserves both dimensions and pairwise distances in an isotropic plane', () => {
  const rows = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  const { xy, variance } = project(rows);
  near(variance[0], 50);
  near(variance[1], 50);
  rows.forEach(([x, y], i) => {
    near(Math.hypot(x - rows[0][0], y - rows[0][1]),
      Math.hypot(xy[i][0] - xy[0][0], xy[i][1] - xy[0][1]));
  });
});

test('a rank-one matrix produces a zero-variance second component', () => {
  const { xy, variance } = project([[-1, 1, -1], [1, -1, 1]]);
  near(variance[0], 100);
  near(variance[1], 0);
  xy.forEach(([x, y]) => {
    near(Math.abs(x), Math.sqrt(3));
    near(y, 0);
  });
});

test('models reject invalid matrices', () => {
  for (const rows of [[], [[1], [2]], [[1, 2], [1]], [[1, 2], [Infinity, 3]], [[NaN, 0], [0, 1]]]) {
    assert.throws(() => project(rows), /finite/);
    assert.throws(() => isolationScores(rows), /finite/);
  }
  assert.throws(() => project([[0, 0], [0, 0]]), /variation/);
});

test('tree leaf correction treats identical rows equally and ranks a rare row above them', () => {
  const rows = Array.from({ length: 32 }, () => [0, 0]);
  isolationScores(rows).forEach(score => near(score, .5));
  rows.push([0, 1]);
  const scores = isolationScores(rows);
  assert.ok(scores.at(-1) > scores[0]);
  scores.slice(0, -1).forEach(score => near(score, scores[0]));
});

// Oracle values computed independently in Python with StandardScaler followed
// by sklearn.decomposition.PCA(n_components=2, random_state=42).
test('server PCA agrees with the Python reference and all 25 injected anomalies rank first in sample', () => {
  const { rows, labels } = load('server_metrics_labelled');
  const original = structuredClone(rows);
  assert.equal(rows.length, 500);
  assert.equal(rows[0].length, 4);
  const { xy, variance } = project(rows);
  near(variance[0], 75.46253651);
  near(variance[1], 13.25619270);
  near(xy[0][0], -0.14820297);
  near(xy[0][1], -0.34795945);
  const ordered = ranking(rows);
  assert.equal(labels.filter(Boolean).length, 25);
  assert.ok(ordered.slice(0, 25).every(i => labels[i] === 1));
  assert.deepEqual(ranking(rows), ordered);
  assert.deepEqual(rows, original);
});

test('red wine PCA agrees with Python and the most unusual rows overlap the reference forest', () => {
  const { rows } = load('winequality-red');
  assert.equal(rows.length, 1599);
  assert.equal(rows[0].length, 11);
  const { xy, variance } = project(rows);
  near(variance[0], 28.17393128);
  near(variance[1], 17.50826991);
  near(xy[0][0], -1.61952988);
  near(xy[0][1], 0.45095009);
  near(xy.at(-1)[0], -0.42697475);
  near(xy.at(-1)[1], -0.53669021);
  // These one-based rows are the top 5% under sklearn.ensemble.IsolationForest
  // (100 estimators, seed 42). Agreement measures similarity, not true accuracy.
  const reference = new Set([
    152, 1435, 1436, 1477, 1475, 1080, 1082, 1320, 259, 1245,
    401, 397, 653, 516, 107, 82, 1559, 1261, 1052, 416,
    443, 15, 1371, 1373, 16, 755, 1575, 354, 227, 1018,
    1019, 693, 481, 545, 1132, 282, 170, 1115, 724, 95,
    890, 355, 1236, 87, 92, 1270, 554, 1271, 145, 143,
    93, 558, 556, 555, 650, 379, 1229, 452, 822, 1166,
    202, 1476, 1478, 615, 20, 523, 803, 652, 589, 182,
    1300, 1359, 34, 241, 862, 592, 84, 375, 325, 326,
  ]);
  const top = ranking(rows).slice(0, 80);
  const intersection = top.filter(index => reference.has(index + 1)).length;
  assert.equal(reference.size, 80);
  assert.ok(intersection >= 60, `Only ${intersection}/80 rows overlap`);
});

test('a 10,000-by-50 matrix produces finite outputs without changing shape', () => {
  const rows = Array.from({ length: 10_000 }, (_, i) =>
    Array.from({ length: 50 }, (_, j) => Math.sin((i + 1) * (j + 1))));
  const { xy, variance } = project(rows);
  assert.equal(xy.length, rows.length);
  assert.ok(xy.every(row => row.length === 2 && row.every(Number.isFinite)));
  assert.ok(variance[0] >= variance[1] && variance[1] > 0 && variance[0] + variance[1] <= 100);
  assert.equal(ranking(rows).length, rows.length);
});
