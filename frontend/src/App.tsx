import { useState } from "react";
import { RefreshCw } from "lucide-react";
import DatasetUpload from "./components/DatasetUpload";
import AnalysisResults from "./components/AnalysisResults";
import AnalysisHistory from "./components/AnalysisHistory";
import { useBackend } from "./hooks/useBackend";
import { analyzeCSV, clearHistory, getErrorMessage } from "./services/api";
import type { AnalysisResult } from "./types/analysis";
import "./App.css";

export default function App() {
  const [tab, setTab] = useState<"dashboard" | "history">("dashboard");
  const [file, setFile] = useState<File | null>(null);
  const [contamination, setContamination] = useState(5);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [analyzedFile, setAnalyzedFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState("");
  const { connection, history, historyError, refresh, resetHistory } = useBackend();

  function selectFile(selected?: File) {
    if (!selected || loading) return;
    setError("");
    if (!selected.name.toLowerCase().endsWith(".csv")) {
      setError("Please select a CSV file.");
      return;
    }
    if (selected.size > 5 * 1024 * 1024) {
      setError("File size cannot exceed 5 MB.");
      return;
    }
    setFile(selected);
  }

  async function runAnalysis() {
    if (!file || loading || clearing) return;
    setLoading(true);
    setError("");
    try {
      const response = await analyzeCSV(file, contamination / 100);
      setResult(response);
      setAnalyzedFile(file);
      void refresh();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  function exportCSV() {
    if (!result) return;
    const url = URL.createObjectURL(new Blob([result.export_csv], { type: "text/csv;charset=utf-8;" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = result.filename.replace(/\.csv$/i, "") + "_analyzed.csv";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function removeHistory() {
    if (loading || clearing || !window.confirm("Delete all saved analysis history?")) return;
    setClearing(true);
    setError("");
    try {
      await clearHistory();
      resetHistory();
      void refresh();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setClearing(false);
    }
  }

  const previous = !!result && (loading || file !== analyzedFile || Math.abs(result.anomaly_summary.contamination * 100 - contamination) > 0.0001);
  const connectionText = { checking: "Checking engine", online: "Engine online", offline: "Engine offline" }[connection];

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <header className="site-header">
        <div className="header-inner">
          <span className="wordmark">Data<span>Scope</span><span className="wordmark-version"> / 01</span></span>
          <nav className="navigation" aria-label="Main navigation">
            <button type="button" aria-current={tab === "dashboard" ? "page" : undefined} onClick={() => setTab("dashboard")}>Dashboard</button>
            <button type="button" aria-current={tab === "history" ? "page" : undefined} onClick={() => setTab("history")}>History</button>
          </nav>
          <button type="button" className={`connection-button ${connection}`} onClick={() => void refresh()} aria-label={`${connectionText}. Refresh backend connection`}>
            <RefreshCw size={16} aria-hidden="true" /><span role="status" aria-live="polite">{connectionText}</span>
          </button>
        </div>
      </header>
      <main id="main-content" className="main-container" tabIndex={-1}>
        <div className="page-heading">
          <p className="section-index">DataScope / {tab === "dashboard" ? "Workspace" : "Archive"}</p>
          <h1>{tab === "dashboard" ? "Dataset intelligence" : "Analysis history"}</h1>
          <p className="muted">{tab === "dashboard" ? "Explore numerical datasets, identify unusual observations and examine the relationships behind them." : "Review the summaries of previous datasets stored on this computer."}</p>
        </div>
        {error && <div className="error-message"><p role="alert"><strong>Unable to complete request.</strong> {error}</p><button type="button" className="button secondary" onClick={() => setError("")}>Dismiss</button></div>}
        {tab === "dashboard" ? <>
          <DatasetUpload file={file} contamination={contamination} loading={loading} blocked={clearing} onSelect={selectFile} onContamination={setContamination} onAnalyze={() => void runAnalysis()} />
          {result ? <AnalysisResults result={result} previous={previous} loading={loading} onExport={exportCSV} /> : <section className="empty-report" aria-labelledby="empty-heading" aria-busy={loading}>
            <p className="section-index">02 / Overview</p><h2 id="empty-heading">{loading ? "Analysis in progress" : "No analysis yet"}</h2><p className="muted">{loading ? "Results will appear here when processing is complete." : "Choose a CSV file and run the analysis to see your results."}</p>
          </section>}
        </> : <AnalysisHistory records={history} error={historyError || (connection === "offline" ? "Engine offline. Displayed records may be out of date." : "")} busy={loading} clearing={clearing} onRefresh={() => void refresh()} onClear={() => void removeHistory()} />}
      </main>
      <footer className="site-footer"><div><span>DataScope v1.0</span><span>Local analysis · Django / React / scikit-learn</span></div></footer>
    </div>
  );
}
