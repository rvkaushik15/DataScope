import { useRef, useState } from "react";
import { FileSpreadsheet, Upload } from "lucide-react";

interface Props {
  file: File | null;
  contamination: number;
  loading: boolean;
  blocked: boolean;
  onSelect: (file?: File) => void;
  onContamination: (value: number) => void;
  onAnalyze: () => void;
}

export default function DatasetUpload({
  file, contamination, loading, blocked, onSelect, onContamination, onAnalyze,
}: Props) {
  const disabled = loading || blocked;
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <section className="upload-workspace" aria-labelledby="upload-heading">
      <div className="upload-intro">
        <p className="section-index">01 / Input</p>
        <h2 id="upload-heading">Select a dataset</h2>
        <p id="upload-help" className="muted">CSV, up to 5 MB and 10,000 rows. At least two varying numerical features.</p>
        <input
          ref={input}
          type="file"
          accept=".csv,text/csv"
          hidden
          disabled={disabled}
          onChange={(event) => {
            onSelect(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <button
          type="button"
          className={`file-picker${dragging ? " is-dragging" : ""}`}
          disabled={disabled}
          aria-describedby="upload-help"
          onClick={() => input.current?.click()}
          onDragOver={(event) => { event.preventDefault(); if (!disabled) setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            if (!disabled) onSelect(event.dataTransfer.files[0]);
          }}
        >
          {file ? <FileSpreadsheet size={24} aria-hidden="true" /> : <Upload size={24} aria-hidden="true" />}
          <span className="file-copy">
            <strong>{file ? file.name : "Choose CSV file"}</strong>
            <span>{file ? `${(file.size / 1024).toFixed(1)} KB · Click to replace` : "or drop a file here"}</span>
          </span>
        </button>
      </div>
      <div className="upload-controls">
        <div className="range-heading">
          <label htmlFor="contamination">Assumed anomaly proportion</label>
          <output htmlFor="contamination">{contamination}%</output>
        </div>
        <input
          id="contamination"
          type="range"
          min={1} max={20} step={1}
          value={contamination}
          disabled={disabled}
          aria-valuetext={`${contamination} percent`}
          aria-describedby="contamination-help"
          onChange={(event) => onContamination(Number(event.target.value))}
        />
        <div className="range-labels"><span>1%</span><span>20%</span></div>
        <p id="contamination-help" className="muted small">Controls approximately how many observations the model flags.</p>
        <button type="button" className="button primary run-button" disabled={!file || disabled} onClick={onAnalyze}>
          {loading ? "Analyzing…" : "Run analysis"}
        </button>
        <div className="run-status small" role="status" aria-live="polite" aria-atomic="true">
          {loading ? <span>Working: training Isolation Forest and computing PCA.</span> : blocked ? <span>Finishing history update.</span> : <span>Isolation Forest / Principal component analysis</span>}
        </div>
      </div>
    </section>
  );
}
