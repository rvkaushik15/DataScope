import { useRef, useState } from "react";
import { ArrowLeft, ChartNoAxesColumn, CircleHelp, History, LockKeyhole, Server, X } from "lucide-react";
import DatasetUpload from "./components/DatasetUpload";
import AnalysisResults from "./components/AnalysisResults";
import AnalysisHistory from "./components/AnalysisHistory";
import { useBackend } from "./hooks/useBackend";
import { analyzeCSV, clearHistory, local, remember } from "./services/api";
import type { AnalysisResult } from "./types/analysis";
import "./App.css";

type View = "workspace" | "history" | "report";
export default function App() {
  const [view,show] = useState<View>("workspace");
  const [file,select] = useState<File|null>(null);
  const [rate,setRate] = useState(5);
  const [result,setResult] = useState<AnalysisResult|null>(null);
  const [error,setError] = useState("");
  const [progress,report] = useState("");
  const [saving,save] = useState(true);
  const [clearing,clear] = useState(false);
  const guide = useRef<HTMLDialogElement>(null);
  const job = useRef<AbortController|null>(null);
  const main = useRef<HTMLElement>(null);
  const {connection,history,refresh,resetHistory,historyError} = useBackend();

  function go(tab:View) {
    show(tab);
    setError("");
    window.scrollTo(0,0);
    main.current?.focus({preventScroll:true});
  }
  function choose(selected:File|null) {
    if (job.current) return;
    setError("");
    setResult(null);
    if (selected && (!selected.name.toLowerCase().endsWith(".csv") || !selected.size || selected.size>5*1024*1024)) {
      select(null);
      setError("Choose a non-empty .csv file up to 5 MiB.");
      return;
    }
    select(selected);
  }
  async function analyze(input:File, percent:number) {
    if (job.current) return;
    const controller = new AbortController();
    job.current = controller;
    setError("");
    report("Reading CSV");
    try {
      const data = await analyzeCSV(input,percent/100,controller.signal,report);
      if (controller.signal.aborted) return;
      select(input);
      setRate(percent);
      setResult(data);
      go("report");
      if (local && saving) {
        try { remember(data); }
        catch { setError("Your report is ready, but browser storage is unavailable. Download the results before leaving."); }
      }
      void refresh();
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Could not analyze this file.");
    } finally {
      job.current=null;
      report("");
    }
  }
  async function remove() {
    if (!window.confirm("Clear all saved summaries? This cannot be undone.")) return;
    clear(true);
    try { await clearHistory(); resetHistory(); setError(""); }
    catch { setError("Could not clear history. Check your connection or browser storage."); }
    finally { clear(false); }
  }
  const busy=!!progress || clearing;
  return <>
    <a className="skip-link" href="#main">Skip to content</a>
    <header><div className="wrap mast">
      <button className="brand" disabled={busy} onClick={()=>go("workspace")} aria-label="DataScope home">
        <img src={import.meta.env.BASE_URL+"favicon.svg"} alt="" width="36" height="36"/>DataScope
      </button>
      <nav aria-label="Main">
        <button disabled={busy} aria-current={view!=="history"?"page":undefined} onClick={()=>go(result?"report":"workspace")}><ChartNoAxesColumn/>Workspace</button>
        <button disabled={busy} aria-current={view==="history"?"page":undefined} onClick={()=>go("history")}><History/>History</button>
      </nav>
      <div className="tools">
        {local?<span><LockKeyhole/>On device</span>:<button onClick={()=>void refresh()}><Server/>Server {connection}</button>}
        <button onClick={()=>guide.current?.showModal()} aria-label="Analysis guide"><CircleHelp/><span>Guide</span></button>
      </div>
    </div></header>
    <main ref={main} id="main" className="wrap" tabIndex={-1}>
      {error && <div className="error" role="alert">{error}<button onClick={()=>setError("")} aria-label="Dismiss error"><X/></button></div>}
      {progress && <div className="progress" role="status"><span className="spin"/>{progress}…<button onClick={()=>job.current?.abort()}>Cancel</button></div>}
      {view==="workspace" && <>
        <div className="intro">
          <h1>Explore your data<span>.</span></h1>
          <p>Find unusual rows, check data quality and discover relationships in a CSV.{local && <span className="mobile-policy"> Files stay on this device.</span>}</p>
        </div>
        <DatasetUpload file={file} rate={rate} change={setRate} choose={choose} busy={busy} run={analyze}
          saving={saving} save={save} guide={()=>guide.current?.showModal()}/>
      </>}
      {view==="history" && <AnalysisHistory records={history} error={historyError} busy={busy}
        onRefresh={()=>void refresh()} onClear={remove} start={()=>go("workspace")}/>}
      {view==="report" && result && file && <>
        <button className="back" disabled={busy} onClick={()=>{select(null);setResult(null);go("workspace");}}><ArrowLeft/>New analysis</button>
        <AnalysisResults key={result.analysis_id} result={result} busy={busy}
          run={value=>void analyze(file,value)}/>
      </>}
    </main>
    <footer className="wrap"><span>DataScope</span>
      <span>{local?"Processed in this browser":"Connected to "+import.meta.env.VITE_API_URL}</span>
      <button onClick={()=>guide.current?.showModal()}>Methods &amp; limits</button>
    </footer>
    <dialog ref={guide} aria-labelledby="guide-title">
      <div className="row"><h2 id="guide-title">Analysis guide</h2><button aria-label="Close guide" onClick={()=>guide.current?.close()}><X/></button></div>
      <h3>Prepare your CSV</h3>
      <p>Use UTF-8 with a header row, unique column names and comma, semicolon, tab or pipe separators. Include 10–10,000 data rows, up to 100 columns and 2–50 varying numerical features. Maximum file size is 5 MiB.</p>
      <p>Remove numeric identifiers and target labels before importing. DataScope automatically omits quality, is_anomaly, Class, ds_anomaly and ds_anomaly_score from the analysis and export. Empty, constant and text columns stay out of the model.</p>
      <h3>Interpret the results</h3>
      <p>Missing numerical cells use the feature median for calculations. Duplicate rows remain in the dataset. The export keeps original missing cells and adds flags and scores. Formula-like text is escaped for spreadsheet safety.</p>
      <p>Isolation Forest ranks unusual combinations of values. The review rate sets a percentile cutoff. Ties can change the actual count. Flagged rows need human review and scores are not probabilities.</p>
      <p>Principal component analysis (PCA) maps standardized features to two axes. The variance percentage measures how much variation the plot retains. Pearson correlation measures linear association. It cannot establish cause.</p>
      <h3>Privacy and storage</h3>
      <p>{local?"Files are processed on this device. By default the latest 50 summaries, including filenames, stay in this browser without the original rows. Turn off summary saving before running a file on a shared computer. Clear history to remove existing summaries.":"Your file is sent to the configured Django API. The server stores summary records in its database. Use this mode only with a trusted, private server. Cancelling cannot recall a file already sent."}</p>
      <p>The browser and Python engines use different random number generators. Individual rankings can differ. Save the CSV before leaving the report.</p>
      <h3>Sample data</h3>
      <p>Red wine measurements from <a href="https://doi.org/10.24432/C56S3T" target="_blank" rel="noreferrer">Cortez et al., UCI</a> under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. Server measurements are synthetic.</p>
    </dialog>
  </>;
}
