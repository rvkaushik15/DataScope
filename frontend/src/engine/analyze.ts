import type { AnalysisResult } from "../types/analysis";
import { prepare, exportCSV } from "./csv.ts";
import { isolationScores, project } from "./math.ts";

const round = (n:number, places=4) => Number(n.toFixed(places));

// Like sklearn, keep ties at the percentile together. Actual rates can be lower.
export function cutoff(scores:number[], fraction:number) {
  const ordered = [...scores].sort((a,b)=>a-b);
  const position = (1-fraction)*(ordered.length-1);
  const low = ordered[Math.floor(position)];
  return low+(ordered[Math.ceil(position)]-low)*(position%1);
}

export function analyze(text:string, filename:string, fraction:number, progress?:(stage:string)=>void):AnalysisResult {
  if (!(fraction >= .01 && fraction <= .20)) throw new Error("Choose a review rate between 1% and 20%.");
  progress?.("Checking columns and missing values");
  const { rows, standard, overview, correlation, statistics, missing_values } = prepare(text);
  progress?.("Scoring rows with Isolation Forest");
  const scores = isolationScores(standard);
  const threshold = cutoff(scores, fraction);
  const flags = scores.map(score => score > threshold);
  const ranked = scores.map((_, i) => i).filter(i => flags[i]).sort((a,b) => scores[b]-scores[a]);
  progress?.("Projecting the data into two dimensions");
  const { xy, variance } = project(standard);
  if (!scores.every(Number.isFinite) || !variance.every(Number.isFinite) ||
      xy.some(pair => !pair.every(Number.isFinite))) {
    throw new Error("Some numbers are outside the supported range. Rescale the features and try again.");
  }
  const now = Date.now();
  return {
    overview, correlation, statistics, missing_values, filename, status: "success",
    analysis_id: now, created_at: new Date(now).toISOString(),
    anomaly_summary: {
      total_anomalies: ranked.length, total_normal: rows.length - ranked.length,
      anomaly_rate: round(100 * ranked.length / rows.length, 2), contamination: fraction
    },
    pca: {
      explained_variance: variance.map(n => round(n,2)),
      total_explained_variance: round(variance[0]+variance[1],2),
      points: xy.map(([x,y],i) => ({
        row: i+1, x: round(x), y: round(y), is_anomaly: flags[i], score: round(scores[i])
      }))
    },
    anomalies: ranked.slice(0,100).map(i => ({row: i+1, score: round(scores[i]), values: rows[i]})),
    export_csv: exportCSV(rows, overview.columns, scores.map(n=>round(n)), flags)
  };
}
