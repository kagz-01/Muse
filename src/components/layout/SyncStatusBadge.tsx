import { useEffect, useState } from "react";
import * as Icons from "lucide-react";
import {
  getSyncQueueStatus,
  type SyncQueueStatus,
} from "../../utils/sync-queue";

export default function SyncStatusBadge() {
  const [isOnline, setIsOnline] = useState(true);
  const [queue, setQueue] = useState<SyncQueueStatus>({
    pending: 0,
    failed: 0,
    locked: 0,
    syncing: false,
  });
  const [error, setError] = useState("");

  useEffect(() => {
    const refresh = () => {
      setIsOnline(navigator.onLine);
      try {
        setQueue(getSyncQueueStatus());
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
    globalThis.addEventListener("muse:sync-queue-changed", refresh);
    return () => {
      globalThis.removeEventListener("online", refresh);
      globalThis.removeEventListener("offline", refresh);
      globalThis.removeEventListener("storage", refresh);
      globalThis.removeEventListener("muse:sync-queue-changed", refresh);
    };
  }, []);

  if (
    !error && queue.pending === 0 && queue.failed === 0 && queue.locked === 0 &&
    isOnline
  ) return null;

  const status = error ||
    (queue.failed > 0
      ? `Sync needs attention (${queue.failed} failed)`
      : queue.pending > 0
      ? !isOnline
        ? `Offline (${queue.pending} pending)`
        : queue.syncing
        ? `Syncing ${queue.pending} items...`
        : `Pending sync (${queue.pending})`
      : queue.locked > 0
      ? "Sign in with the account that saved these changes to sync"
      : "Offline");

  return (
    <div
      role="status"
      aria-live="polite"
      title={error || undefined}
      className={`fixed bottom-24 right-4 z-[55] flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium shadow-lg backdrop-blur-md md:bottom-4 ${
        error || queue.failed > 0 || queue.locked > 0 || !isOnline
          ? "border-amber-500/20 bg-amber-500/10 text-amber-400"
          : "border-blue-500/20 bg-blue-500/10 text-blue-400"
      }`}
    >
      {!isOnline
        ? <Icons.WifiOff size={14} />
        : error || queue.failed > 0 || queue.locked > 0
        ? <Icons.AlertCircle size={14} />
        : <Icons.RefreshCw size={14} className="animate-spin" />}
      <span className="truncate">{status}</span>
    </div>
  );
}
