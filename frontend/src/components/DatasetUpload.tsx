import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Download, FileSpreadsheet, Info, Upload, X } from "lucide-react";
import { local, onDevice } from "../services/api";
import wine from "../../../datasets/winequality-red.csv?url";
import server from "../../../datasets/server_metrics.csv?url";
import PCAChart from "./PCAChart";
import type { AnalysisResult } from "../types/analysis";

const samples=[
  {name:"Red wine quality",url:wine,file:"winequality-red.csv",source:"UCI Wine Quality"},
  {name:"Server metrics",url:server,file:"server_metrics.csv",source:"Synthetic data"}
];

interface Props {
  file:File|null; busy:boolean; rate:number; saving:boolean;
  choose:(file:File|null)=>void; change:(n:number)=>void;
  run:(file:File,rate:number)=>Promise<void>; save:(on:boolean)=>void; guide:()=>void;
}

function Sample({run,busy}:Pick<Props,"run"|"busy">) {
  const [index,set]=useState(0);
  const sample=samples[index];
  const [preview,loaded]=useState<{data:AnalysisResult,file:File}|null>(null);
  const [error,fail]=useState(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    const task=new AbortController();
    async function get(){
      const response=await fetch(sample.url,{signal:task.signal,credentials:"omit"});
      if(!response.ok) throw new Error();
      const file=new File([await response.blob()],sample.file,{type:"text/csv"});
      const data=await onDevice(file,.05,task.signal);
      if(!task.signal.aborted) loaded({data,file});
    }
    void get().catch(()=>{if(!task.signal.aborted)fail(true);});
    return ()=>task.abort();
  },[sample,attempt]);
  function change(delta:number){
    loaded(null);fail(false);set((index+delta+samples.length)%samples.length);
  }
  return <section className="sample" aria-label="Sample analysis">
    <div className="row"><span className="eyebrow">Sample analysis</span>
      <div className="arrows"><button aria-label="Previous sample" disabled={busy} onClick={()=>change(-1)}><ChevronLeft/></button>
        <button aria-label="Next sample" disabled={busy} onClick={()=>change(1)}><ChevronRight/></button></div></div>
    <h2 aria-live="polite">{sample.name}</h2>
    {preview?<><p>{preview.data.overview.total_rows.toLocaleString("en-US")} rows &nbsp;·&nbsp; {preview.data.overview.numeric_columns} features &nbsp;·&nbsp; {preview.data.anomaly_summary.total_anomalies} flagged</p>
      <PCAChart data={preview.data.pca} compact/></>:<div className="waiting" role="status">{error?
        <button onClick={()=>{fail(false);retry(n=>n+1);}}>Sample unavailable. Retry</button>:"Projecting sample data…"}</div>}
    <div className="row sample-end">
      <button disabled={!preview||busy} onClick={()=>preview && void run(preview.file,5)}>Open sample report <ArrowUpRight/></button>
      <a href={sample.url} download={sample.file} aria-label={"Download "+sample.source+" CSV"} title="Download sample CSV"><Download/></a>
    </div>
  </section>;
}

export default function DatasetUpload({file,busy,rate,saving,choose,change,run,save,guide}:Props) {
  const input=useRef<HTMLInputElement>(null);
  const [over,drag]=useState(false);
  return <div className="workspace">
    <section className="import" aria-labelledby="upload">
      <div className="row"><h2 id="upload">Import dataset</h2><button className="hint" onClick={guide}><Info/>File requirements</button></div>
      <input ref={input} hidden type="file" accept=".csv,text/csv" aria-label="Upload CSV" disabled={busy} onChange={e=>{
        if(e.target.files?.[0]) choose(e.target.files[0]); e.target.value="";
      }}/>
      <div className={"drop"+(over?" over":"")} onDragOver={e=>{e.preventDefault();drag(true);}} onDragLeave={()=>drag(false)}
        onDrop={e=>{e.preventDefault();drag(false);if(!busy)choose(e.dataTransfer.files[0]??null);}}>
        <button className="target" disabled={busy} onClick={()=>input.current?.click()}>
          <span className="upload-icon">{file?<FileSpreadsheet/>:<Upload/>}</span>
          <strong>{file?file.name:"Drop your CSV here"}</strong>
          <span>{file?(file.size/1024).toFixed(1)+" KiB · ":"or "}<b>{file?"Replace file":"browse files"}</b></span>
          {!file&&<small>UTF-8 CSV · Up to 5 MiB · 10,000 rows</small>}
        </button>
        {file&&<button className="remove" aria-label="Remove file" disabled={busy} onClick={()=>choose(null)}><X/></button>}
      </div>
      <div className="row"><label htmlFor="rate">Review rate</label><output htmlFor="rate">{rate}%</output></div>
      <input type="range" id="rate" min="1" max="20" value={rate} disabled={busy} onChange={e=>change(+e.target.value)} aria-describedby="rate-info"/>
      <p className="caption" id="rate-info">Flag roughly the most unusual {rate}% of rows for review.</p>
      <button className="primary full" disabled={!file||busy} onClick={()=>file && void run(file,rate)}>Analyze dataset <ArrowRight/></button>
      {local?<label className="check"><input type="checkbox" checked={saving} disabled={busy} onChange={e=>save(e.target.checked)}/>Save summary in this browser</label>:
        <p className="caption">Running an analysis sends this CSV to your configured Django server.</p>}
    </section>
    <Sample run={run} busy={busy}/>
  </div>;
}
