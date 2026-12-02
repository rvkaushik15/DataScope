export interface DatasetOverview {
  total_rows: number;
  total_columns: number;
  missing_values: number;
  duplicate_rows: number;
  numeric_columns: number;
  numeric_features: string[];
  columns: string[];
}
export interface ColumnStatistics {
  column: string;
  count: number;
  mean: number;
  std: number;
  min: number;
  median: number;
  max: number;
}
export interface AnomalySummary {
  total_anomalies: number;
  total_normal: number;
  anomaly_rate: number;
  contamination: number;
}
export interface PCAPoint {
  row: number;
  x: number;
  y: number;
  is_anomaly: boolean;
  score: number;
}
export interface PCAResult {
  explained_variance: number[];
  total_explained_variance: number;
  points: PCAPoint[];
}
export interface CorrelationResult {
  columns: string[];
  values: number[][];
}
export interface AnomalyRecord {
  row: number;
  score: number;
  values: Record<string, string | number | null>;
}
export interface AnalysisResult {
  status: string;
  filename: string;
  analysis_id: number;
  created_at: string;
  overview: DatasetOverview;
  missing_values: Record<string, number>;
  statistics: ColumnStatistics[];
  correlation: CorrelationResult;
  anomaly_summary: AnomalySummary;
  pca: PCAResult;
  anomalies: AnomalyRecord[];
  export_csv: string;
}
export interface HistoryRecord {
  id: number;
  filename: string;
  total_rows: number;
  total_columns: number;
  numeric_columns: number;
  missing_values: number;
  total_anomalies: number;
  anomaly_rate: number;
  contamination: number;
  pca_variance: number;
  created_at: string;
}
