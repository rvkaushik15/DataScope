import { useState } from "react";
import { Download, ChevronDown, FileSpreadsheet, Search, SlidersHorizontal } from "lucide-react";
import type { AnalysisResult, AnomalyRecord } from "../types/analysis";
import CorrelationMatrix from "./CorrelationMatrix";
import PCAChart from "./PCAChart";
import TableRegion from "./TableRegion";

const numeric = new Intl.NumberFormat("en-US",{maximumFractionDigits:4});
const fmt = (v:number)=>v!==0 && Math.abs(v)<.0001?v.toExponential(2):numeric.format(v);
function display(value:string|number|null) {
  return typeof value==="number" ? String(Number(value.toPrecision(8))) : value??"—";
}
type Props={result:AnalysisResult};

function strongest({correlation:{columns,values}}:AnalysisResult) {
  let a=0,b=1;
  for(let i=0;i<columns.length;i++)for(let j=0;j<i;j++){
    if(Math.abs(values[i][j])>Math.abs(values[a][b])){a=j;b=i;}
  }
  return {first:columns[a],second:columns[b],value:values[a][b]};
}

function Statistics({result}:Props){
  return <section className="surface">
    <h2>Descriptive statistics</h2>
    <p>Calculated after median imputation. Missing counts refer to the original data.</p>
    <TableRegion label="Descriptive statistics"><table><thead><tr>
      {["Feature","Missing","Count","Mean","Std. dev.","Minimum","Median","Maximum"].map(h=><th scope="col" key={h}>{h}</th>)}
    </tr></thead><tbody>{result.statistics.map(s=><tr key={s.column}><th scope="row">{s.column}</th>
      {[result.missing_values[s.column],s.count,s.mean,s.std,s.min,s.median,s.max].map((v,i)=><td key={i}>{fmt(v)}</td>)}</tr>)}</tbody></table></TableRegion>
    <h3>Missing values by column</h3>
    <ul className="missing">{Object.entries(result.missing_values).map(([name,n])=><li key={name}>{name}<b>{fmt(n)}</b></li>)}</ul>
  </section>;
}

function unusual(row:AnomalyRecord,result:AnalysisResult){
  return result.statistics.flatMap(s=>{
    const v=row.values[s.column];
    return typeof v==="number" && s.std>0 ? [{name:s.column,z:(v-s.mean)/s.std}] : [];
  }).sort((a,b)=>Math.abs(b.z)-Math.abs(a.z))[0];
}

function Review({result}:Props){
  const [query,setQuery]=useState("");
  const [chosen,pick]=useState<number|null>(null);
  const rows=result.anomalies.filter(r=>[r.row,r.score,...Object.values(r.values)].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const active=rows.find(row=>row.row===chosen) || rows[0];
  const top=active && unusual(active,result);
  return <section className="surface">
    <div className="row"><h2>Flagged observations</h2>
      <label className="search"><Search/><input aria-label="Search flagged rows" placeholder="Search row or value" type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
    <p>{rows.length} of {result.anomaly_summary.total_anomalies} flagged rows shown. Search covers the top 100. Download the CSV for all rows. Row numbers start at 1 after the header.</p>
    {active && <div className="detail"><div className="row"><h3>Row {active.row}</h3><strong>Score {active.score.toFixed(4)}</strong></div>
      <p>{top?<><strong>{top.name}</strong> is {Math.abs(top.z).toFixed(2)} standard deviations {top.z>=0?"above":"below"} the mean. This is a descriptive comparison. Isolation Forest scores the full combination of features.</>:"No comparable nonmissing numeric values."}</p>
      <dl>{Object.entries(active.values).map(([name,v])=><div key={name}><dt>{name}</dt><dd>{v??"Missing"}</dd></div>)}</dl></div>}
    <TableRegion label="Flagged rows ranked by score">
      <table><thead><tr><th scope="col">Inspect</th><th scope="col">Score ↓</th>
        {result.overview.columns.map(c=><th scope="col" key={c}>{c}</th>)}</tr></thead>
        <tbody>{rows.map(r=><tr key={r.row} className={active===r?"chosen":""}><th scope="row">
          <button aria-pressed={active===r} onClick={()=>pick(r.row)}>Row {r.row}</button></th>
          <td>{r.score.toFixed(4)}</td>{result.overview.columns.map(c=><td key={c} title={String(r.values[c]??"Missing")}>{display(r.values[c])}</td>)}</tr>)}</tbody></table>
    </TableRegion>
    {!rows.length&&<p role="status">{result.anomalies.length?"No rows match this search.":"No rows crossed this score threshold."}</p>}
  </section>;
}

function exportFile(result:AnalysisResult){
  const url=URL.createObjectURL(new Blob([result.export_csv],{type:"text/csv;charset=utf-8"}));
  const anchor=document.createElement("a");
  anchor.href=url;
  anchor.download=result.filename.replace(/\.csv$/i,"")+"_analyzed.csv";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1500);
}

export default function AnalysisResults({result,busy,run}:Props & {busy:boolean;run:(rate:number)=>void}) {
  const {overview:o, anomaly_summary:a, pca}=result;
  const [view,set]=useState("Overview");
  const original=Math.round(100*a.contamination);
  const [rate,change]=useState(original);
  const pair=strongest(result);
  const omitted=o.columns.filter(c=>!o.numeric_features.includes(c));
  const tabs=["Overview","Flagged rows","Statistics","Correlations"];
  return <article>
    <div className="report-title row"><h1><FileSpreadsheet/>{result.filename}</h1>
      <button className="primary" onClick={()=>exportFile(result)}><Download/>Download CSV</button></div>
    <div className="options"><SlidersHorizontal/><label htmlFor="rate">Review rate</label>
      <input id="rate" type="range" min="1" max="20" value={rate} disabled={busy} onChange={e=>change(+e.target.value)}/>
      <output htmlFor="rate">{rate}%</output><button className="small-btn" disabled={rate===original||busy} onClick={()=>run(rate)}>Reanalyze</button>
      <span>Report at {original}% · Isolation Forest</span>
    </div>
    <dl className="metrics">{[["Rows",fmt(o.total_rows)],["Features",fmt(o.numeric_columns)],["Flagged",fmt(a.total_anomalies)],["Flagged rate",a.anomaly_rate+"%"],["Missing cells",fmt(o.missing_values)],["Duplicate rows",fmt(o.duplicate_rows)]].map(([label,value])=>
      <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <div className="tabs" role="group" aria-label="Report views">{tabs.map(t=><button key={t} aria-pressed={view===t} onClick={()=>set(t)}>{t}</button>)}</div>
    {view==="Overview"?<div className="report-grid">
      <section className="surface"><h2>PCA projection</h2><p>Each point represents one row. Inspect scores by hovering or moving the slider.</p>
        <PCAChart data={pca}/></section>
      <section className="surface findings"><h2>What stands out</h2>
        <div><h3>Strongest linear relationship</h3>
          <p><strong>{pair.first}</strong> and <strong>{pair.second}</strong> have a Pearson coefficient of <b>{pair.value.toFixed(3)}</b>.</p>
          <button onClick={()=>set("Correlations")}>See correlation matrix</button></div>
        <div><h3>Highest anomaly scores</h3>
          {result.anomalies.slice(0,3).map(r=><div className="score" key={r.row}><span>Row {r.row}</span><i><b style={{width:(r.score*100)+"%"}}/></i>{r.score.toFixed(4)}</div>)}
          <p>Higher scores suggest more unusual combinations. A flag is a starting point for review.</p>
          <button onClick={()=>set("Flagged rows")}>Inspect flagged rows</button></div>
        <div><h3>Projection coverage</h3><p>The plot retains {pca.total_explained_variance.toFixed(1)}% of variation. The model uses all {o.numeric_columns} features, so some unusual rows may overlap.</p></div>
      </section>
    </div>:view==="Statistics"?<Statistics result={result}/>:view==="Correlations"?
      <section className="surface"><CorrelationMatrix data={result.correlation}/></section>:<Review result={result}/>}
    <details className="notes"><summary>How this report was prepared <ChevronDown/></summary>
      <p>Numeric gaps were filled with the column median before standardization. All rows including duplicates were scored. Reserved labels and previous output columns are omitted from the analysis and export.</p>
      <p>Features used · {o.numeric_features.join(", ")}</p>
      {omitted.length>0&&<p>Constant, empty or text columns skipped by the model · {omitted.join(", ")}</p>}
      <p>Scores are relative to this dataset. The review rate determines a percentile threshold. Ties may change the number flagged.</p>
    </details>
  </article>;
}
