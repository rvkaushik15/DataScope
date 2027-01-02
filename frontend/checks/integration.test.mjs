import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { analyze, cutoff } from "../src/engine/analyze.ts";

const sample = name => readFileSync(new URL("../../datasets/" + name, import.meta.url), "utf8");
const metrics = sample("server_metrics.csv");
const labelled = sample("server_metrics_labelled.csv");
const wine = sample("winequality-red.csv");

test("all injected anomalies rank above the normal observations without exposing their labels", () => {
  const plain = analyze(metrics, "server_metrics.csv", .05);
  const result = analyze(labelled, "server_metrics_labelled.csv", .05);
  const truth = labelled.trim().split(/\r?\n/).slice(1).map(line => line.endsWith(",1"));
  assert.equal(truth.filter(Boolean).length, 25);
  assert.equal(result.overview.numeric_columns, 4);
  assert.ok(!result.overview.columns.includes("is_anomaly"));
  assert.equal(result.pca.total_explained_variance, 88.72);
  assert.deepEqual(result.pca.points.map(p => p.is_anomaly), truth);
  assert.deepEqual(result.pca, plain.pca);
  assert.equal(result.export_csv, plain.export_csv);
  assert.equal(result.anomalies[0].row, 43);
  assert.equal(result.anomalies.length, 25);
});

test("wine review excludes quality, preserves original record numbers and returns descending scores", () => {
  const result = analyze(wine, "winequality-red.csv", .05);
  assert.equal(result.overview.total_rows, 1599);
  assert.equal(result.overview.numeric_columns, 11);
  assert.equal(result.overview.duplicate_rows, 240);
  assert.equal(result.pca.total_explained_variance, 45.68);
  assert.ok(!result.correlation.columns.includes("quality"));
  assert.equal(result.anomaly_summary.total_anomalies, 80);
  assert.equal(result.anomalies[0].row, 152);
  assert.equal(result.anomalies.length, 80);
  for (const [i, record] of result.anomalies.entries()) {
    const point = result.pca.points[record.row - 1];
    assert.equal(point.is_anomaly, true);
    assert.equal(point.score, record.score);
    if (i) assert.ok(result.anomalies[i-1].score >= record.score);
  }
});

test("the review rate changes the classification threshold while keeping scores and coordinates fixed", () => {
  const low = analyze(metrics, "metrics.csv", .01);
  const high = analyze(metrics, "metrics.csv", .20);
  assert.equal(low.anomaly_summary.total_anomalies, 5);
  assert.equal(high.anomaly_summary.total_anomalies, 100);
  const positions = result => result.pca.points.map(p => [p.row, p.score, p.x, p.y]);
  assert.deepEqual(positions(low), positions(high));
  assert.deepEqual(low.anomalies, high.anomalies.slice(0, 5));
  for (const invalid of [NaN, 0, .009, .201, Infinity]) {
    assert.throws(() => analyze(metrics, "metrics.csv", invalid), /review rate/i);
  }
});

test("a percentile between scores interpolates and a tie at the cutoff stays together", () => {
  const scores = [4, 0, 1, 2, 3];
  assert.equal(cutoff(scores, .125), 3.5);
  assert.deepEqual(scores, [4, 0, 1, 2, 3]);
  const data = "a,b\n" + "1,2\n".repeat(8) + "4,6\n4,6\n";
  const result = analyze(data, "ties.csv", .05);
  assert.equal(result.anomaly_summary.total_anomalies, 0);
  assert.equal(result.anomaly_summary.total_normal, 10);
  assert.deepEqual(result.anomalies, []);
  assert.equal(analyze(data, "ties.csv", .20).anomaly_summary.total_anomalies, 2);
});

test("the top 100 displayed rows do not truncate the full review export", () => {
  const result = analyze(wine, "winequality-red.csv", .20);
  assert.equal(result.anomaly_summary.total_anomalies, 320);
  assert.equal(result.anomalies.length, 100);
  const lines = result.export_csv.trim().split(/\r?\n/);
  assert.match(lines.shift(), /"ds_anomaly","ds_anomaly_score"$/);
  assert.equal(lines.length, 1599);
  lines.forEach((line, i) => {
    const { score, is_anomaly } = result.pca.points[i];
    assert.ok(line.endsWith(`"${Number(is_anomaly)}","${score}"`));
  });
  const repeated = analyze(result.export_csv, "export.csv", .2);
  assert.deepEqual(repeated.pca, result.pca);
  assert.equal(repeated.export_csv, result.export_csv);
});
