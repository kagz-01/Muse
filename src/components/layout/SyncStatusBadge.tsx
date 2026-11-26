import { useEffect, useState } from "react";
import * as Icons from "lucide-react";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readPendingCount(): number {
  const raw = globalThis.localStorage.getItem("muse_sync_queue");
  if (!raw) return 0;
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value) || !value.every(isRecord)) {
    throw new Error("Saved sync queue has an invalid format.");
  }
  return value.filter((item) => item.failed !== true).length;
}

export default function SyncStatusBadge() {
  const [isOnline, setIsOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    const refresh = () => {
      setIsOnline(navigator.onLine);
      try {
        setPendingCount(readPendingCount());
        setError("");
      } catch (queueError) {
        console.error("Unable to read the pending sync queue.", queueError);
        setError("Sync status unavailable.");
      }
    };
    refresh();
    globalThis.addEventListener("online", refresh);
    globalThis.addEventListener("offline", refresh);
    globalThis.addEventListener("storage", refresh);
    return () => {
      globalThis.removeEventListener("online", refresh);
      globalThis.removeEventListener("offline", refresh);
      globalThis.removeEventListener("storage", refresh);
    };
  }, []);

  if (!error && pendingCount === 0 && isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      title={error || undefined}
      className={`fixed bottom-24 right-4 z-[55] flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium shadow-lg backdrop-blur-md md:bottom-4 ${
        error || !isOnline
          ? "border-amber-500/20 bg-amber-500/10 text-amber-400"
          : "border-blue-500/20 bg-blue-500/10 text-blue-400"
      }`}
    >
      {!isOnline
        ? <Icons.WifiOff size={14} />
        : error
        ? <Icons.AlertCircle size={14} />
        : <Icons.RefreshCw size={14} className="animate-spin" />}
      <span>{error || (!isOnline ? `Offline (${pendingCount} pending)` : `Syncing ${pendingCount} items...`)}</span>
    </div>
  );
}
