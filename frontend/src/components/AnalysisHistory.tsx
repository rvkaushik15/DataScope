import { RefreshCw, Trash2 } from "lucide-react";
import type { HistoryRecord } from "../types/analysis";
import TableRegion from "./TableRegion";

interface Props {
  records: HistoryRecord[];
  error: string;
  busy: boolean;
  clearing: boolean;
  onRefresh: () => void;
  onClear: () => void;
}

export default function AnalysisHistory({ records, error, busy, clearing, onRefresh, onClear }: Props) {
  return (
    <section className="report-section history-section" aria-labelledby="history-heading">
      <div className="section-heading">
        <div><p className="section-index">Archive / Local database</p><h2 id="history-heading">Saved analyses</h2><p className="small muted">{records.length} recent records · summaries only</p></div>
        <div className="button-group">
          <button type="button" className="button secondary" onClick={onRefresh} disabled={clearing}><RefreshCw size={16} aria-hidden="true" /> Refresh</button>
          <button type="button" className="button destructive" onClick={onClear} disabled={!records.length || busy || clearing}><Trash2 size={16} aria-hidden="true" /> {clearing ? "Clearing…" : "Clear history"}</button>
        </div>
      </div>
      <p className="small history-status" role="status">{error || (clearing ? "Clearing saved summaries…" : "History is stored locally in SQLite.")}</p>
      <TableRegion label="Scrollable saved analyses">
        <table className="data-table">
          <caption className="sr-only">Saved analysis summaries</caption>
          <thead><tr>{["Dataset", "Rows", "Features", "Flagged", "Rate", "PCA variance", "Analyzed on"].map((name) => <th scope="col" key={name}>{name}</th>)}</tr></thead>
          <tbody>
            {records.map((record) => <tr key={record.id}><th scope="row">{record.filename}</th><td>{record.total_rows.toLocaleString()}</td><td>{record.numeric_columns}</td><td>{record.total_anomalies}</td><td>{record.anomaly_rate.toFixed(2)}%</td><td>{record.pca_variance.toFixed(2)}%</td><td><time dateTime={record.created_at}>{new Date(record.created_at).toLocaleString()}</time></td></tr>)}
            {!records.length && <tr><td colSpan={7}>No saved analyses yet.</td></tr>}
          </tbody>
        </table>
      </TableRegion>
    </section>
  );
}
