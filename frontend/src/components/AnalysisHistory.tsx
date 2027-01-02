import { useState } from "react";
import { ArrowRight, History, RefreshCw, Trash2 } from "lucide-react";
import { local } from "../services/api";
import type { HistoryRecord } from "../types/analysis";
import TableRegion from "./TableRegion";

interface Props {
  records:HistoryRecord[]; error:string; busy:boolean;
  onRefresh:()=>void; onClear:()=>void; start:()=>void;
}
export default function AnalysisHistory({records,error,busy,onRefresh,onClear,start}:Props){
  const [query,set]=useState("");
  const shown=records.filter(row=>row.filename.toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <div className="intro"><h1>Analysis history<span>.</span></h1>
      <p>{local?"Up to 50 summaries in this browser.":"Summaries on the configured Django server."} Reimport the original CSV to run a new report.</p>
    </div>
    <section className="surface history">
      <div className="row"><h2>Saved summaries</h2>
        <div className="actions"><button disabled={busy} onClick={onRefresh}><RefreshCw/>Refresh</button>
          <button disabled={busy || (!records.length&&!error)} onClick={onClear}><Trash2/>Clear history</button></div></div>
      {error&&<p role="alert">{error}</p>}
      {!records.length?<div className="empty"><History/><h3>No saved analyses yet</h3>
        <button className="primary" onClick={start}>Explore a dataset<ArrowRight/></button></div>:<>
        <label className="search"><input type="search" aria-label="Find a dataset" placeholder="Find a dataset" value={query} onChange={e=>set(e.target.value)}/></label>
        <TableRegion label="Saved analyses"><table>
        <thead><tr>{["Dataset","Rows","Features","Flagged","Rate","PCA variance","Analyzed on"].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
        <tbody>{shown.map(r=><tr key={r.id}><th scope="row">{r.filename}</th><td>{r.total_rows.toLocaleString()}</td>
          <td>{r.numeric_columns}</td><td>{r.total_anomalies}</td><td>{r.anomaly_rate}%</td>
          <td>{r.pca_variance}%</td><td><time dateTime={r.created_at}>{new Date(r.created_at).toLocaleString()}</time></td></tr>)}</tbody>
        </table></TableRegion>
        {!shown.length&&<p>No matching summaries.</p>}
      </>}
    </section>
  </>;
}
