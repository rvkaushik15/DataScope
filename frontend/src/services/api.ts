import axios from "axios";
import type { AnalysisResult, HistoryRecord } from "../types/analysis";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api/",
  timeout: 120000,
});

export async function checkHealth(): Promise<boolean> {
  try {
    const response = await api.get<{ status: string }>("health/", { timeout: 5000 });
    return response.data.status === "success";
  } catch {
    return false;
  }
}

export async function analyzeCSV(file: File, contamination: number): Promise<AnalysisResult> {
  const form = new FormData();
  form.append("file", file);
  form.append("contamination", String(contamination));
  const response = await api.post<AnalysisResult>("analyze/", form);
  return response.data;
}

export async function getHistory(): Promise<HistoryRecord[]> {
  const response = await api.get<{ history: HistoryRecord[] }>("history/", { timeout: 5000 });
  return response.data.history;
}

export async function clearHistory(): Promise<void> {
  await api.delete("history/clear/");
}

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data: unknown = error.response?.data;
    if (data && typeof data === "object") {
      if ("error" in data && typeof data.error === "string") return data.error;
      if ("detail" in data && typeof data.detail === "string") return data.detail;
    }
    return error.message || "Could not connect to the backend.";
  }
  return error instanceof Error ? error.message : "An unexpected error occurred.";
}
