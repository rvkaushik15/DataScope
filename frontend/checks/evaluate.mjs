// Run from the repository root with Node 22.18+.
// node --experimental-strip-types frontend/checks/evaluate.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { analyze } from "../src/engine/analyze.ts";

const read = name => readFileSync(new URL("../../datasets/" + name, import.meta.url), "utf8");
const rate = 0.05;
const server = analyze(read("server_metrics.csv"), "server_metrics.csv", rate);
const labelledText = read("server_metrics_labelled.csv");
const labelled = analyze(labelledText, "server_metrics_labelled.csv", rate);
const wine = analyze(read("winequality-red.csv"), "winequality-red.csv", rate);

// The bundled file contains numeric fields only. Read labels for the
// evaluation after fitting. No prediction code consumes this array.
const labels = labelledText.trim().split(/\r?\n/).slice(1).map(line => Number(line.split(",").at(-1)));
if (labels.length !== labelled.pca.points.length || labels.some(y => y !== 0 && y !== 1)) {
  throw new Error("Expected one binary label per server observation.");
}
let tp = 0, fp = 0, tn = 0, fn = 0;
for (const point of labelled.pca.points) {
  if (labels[point.row - 1]) {
    if (point.is_anomaly) tp++;
    else fn++;
  } else if (point.is_anomaly) fp++;
  else tn++;
}
function summarize(result) {
  return {
    rows: result.overview.total_rows,
    features: result.overview.numeric_columns,
    duplicate_rows: result.overview.duplicate_rows,
    flagged: result.anomaly_summary.total_anomalies,
    top_row: result.anomalies[0]?.row ?? null,
    top_score: result.anomalies[0]?.score ?? null,
    pca_variance_percent: result.pca.total_explained_variance,
  };
}
const report = {
  engine: "DataScope browser pipeline evaluated in Node",
  review_fraction: rate,
  [server.filename]: summarize(server),
  [labelled.filename]: {
    ...summarize(labelled),
    same_predictions_as_unlabelled: server.export_csv === labelled.export_csv,
    in_sample: {
      true_positive: tp, false_positive: fp, true_negative: tn, false_negative: fn,
      precision: tp + fp ? tp / (tp + fp) : null,
      recall: tp + fn ? tp / (tp + fn) : null,
      f1: 2 * tp / (2 * tp + fp + fn),
    },
  },
  [wine.filename]: summarize(wine),
  limitations: [
    "Server labels describe injected anomalies. These results use the same rows for fitting and evaluation.",
    "The wine data has no anomaly labels. Quality is excluded from analysis. Flagged rows are review candidates.",
  ],
};
writeFileSync(new URL("../../docs/browser-evaluation.json", import.meta.url), JSON.stringify(report, null, 2) + "\n");
