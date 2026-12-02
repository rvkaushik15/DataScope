import { useEffect, useRef, useState } from "react";
import { checkHealth, getHistory } from "../services/api";
import type { HistoryRecord } from "../types/analysis";

type Connection = "checking" | "online" | "offline";
interface Snapshot {
  connection: Connection;
  records?: HistoryRecord[];
  error?: string;
}

// Network reads are independent of React state.
async function readSnapshot(): Promise<Snapshot> {
  if (!(await checkHealth())) return { connection: "offline" };
  try {
    return { connection: "online", records: await getHistory() };
  } catch {
    return { connection: "online", error: "Could not load analysis history. Try refreshing." };
  }
}

export function useBackend() {
  const [connection, setConnection] = useState<Connection>("checking");
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [historyError, setHistoryError] = useState("");
  const requestId = useRef(0);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    function poll() {
      const id = ++requestId.current;
      void readSnapshot().then((snapshot) => {
        if (!mounted.current || id !== requestId.current) return;
        setConnection(snapshot.connection);
        if (snapshot.records) setHistory(snapshot.records);
        setHistoryError(snapshot.error ?? "");
      });
    }
    poll();
    const timer = window.setInterval(poll, 15000);
    return () => {
      mounted.current = false;
      window.clearInterval(timer);
    };
  }, []);

  async function refresh() {
    const id = ++requestId.current;
    const snapshot = await readSnapshot();
    if (!mounted.current || id !== requestId.current) return;
    setConnection(snapshot.connection);
    if (snapshot.records) setHistory(snapshot.records);
    setHistoryError(snapshot.error ?? "");
  }

  function resetHistory() {
    ++requestId.current;
    setHistory([]);
    setHistoryError("");
  }

  return { connection, history, historyError, refresh, resetHistory };
}
