import type { AnalysisResult, HistoryRecord } from "../types/analysis";

const endpoint = import.meta.env.VITE_API_URL?.replace(/\/*$/, "/");
export const local = !endpoint;
const storageKey = "datascope.v2.summaries";

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(endpoint + path, { ...init, credentials:"omit", redirect:"error" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || data.detail || "Request failed. Check the CSV and try again.");
  return data;
}

export async function checkHealth(): Promise<boolean> {
  if (local) return typeof Worker !== "undefined";
  try {
    const data = await request<{ status:string }>("health/", {signal: AbortSignal.timeout(5000)});
    return data.status === "success";
  } catch { return false; }
}

export function onDevice(file: File, fraction: number, signal: AbortSignal, progress?: (s:string) => void) {
  return new Promise<AnalysisResult>((resolve,reject) => {
    signal.throwIfAborted();
    const worker = new Worker(new URL("../engine/worker.ts", import.meta.url), {type:"module"});
    function stop() {
      worker.terminate();
      signal.removeEventListener("abort", cancel);
    }
    function cancel() { stop(); reject(signal.reason); }
    signal.addEventListener("abort", cancel, {once:true});
    worker.onerror = () => {stop(); reject(new Error("The local engine could not start. Reload the page and try again."));};
    worker.onmessage = ({data}) => {
      if (data.stage) { progress?.(data.stage); return; }
      stop();
      if (data.error) reject(new Error(data.error));
      else resolve(data.result);
    };
    worker.postMessage({file,fraction});
  });
}

export async function analyzeCSV(file: File, fraction: number, signal: AbortSignal, progress: (s:string)=>void) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(120000)]);
  if (local) return onDevice(file, fraction, deadline, progress);
  const form = new FormData();
  form.append("file", file);
  form.append("contamination", String(fraction));
  progress("Analyzing with the configured Django server");
  return request<AnalysisResult>("analyze/", {method:"POST",body:form,signal:deadline});
}

function stored(): HistoryRecord[] {
  const list = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
  if (!Array.isArray(list)) throw new Error("Could not read saved summaries.");
  return list.filter((item) => item && typeof item.filename === "string" && typeof item.created_at === "string" &&
    ["id","total_rows","total_columns","numeric_columns","missing_values","total_anomalies","anomaly_rate","contamination","pca_variance"].every(key => Number.isFinite(item[key])));
}

export function remember(result:AnalysisResult) {
  const {overview,anomaly_summary,pca,filename,created_at,analysis_id:id} = result;
  const summary:HistoryRecord = { id, filename, created_at, total_rows:overview.total_rows,
    total_columns:overview.total_columns, numeric_columns:overview.numeric_columns,
    missing_values:overview.missing_values, total_anomalies:anomaly_summary.total_anomalies,
    anomaly_rate:anomaly_summary.anomaly_rate, contamination:anomaly_summary.contamination,
    pca_variance:pca.total_explained_variance };
  localStorage.setItem(storageKey,JSON.stringify([summary,...stored()].slice(0,50)));
}

export async function getHistory(): Promise<HistoryRecord[]> {
  if (local) return stored();
  return (await request<{history:HistoryRecord[]}>("history/", {signal:AbortSignal.timeout(5000)})).history;
}

export async function clearHistory(): Promise<void> {
  if (local) { localStorage.removeItem(storageKey); return; }
  await request("history/clear/",{method:"DELETE",signal:AbortSignal.timeout(10000)});
}
