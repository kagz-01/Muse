import * as Icons from "lucide-react";

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  timestamp: number;
  read: boolean;
}

export default function NotificationsPanel({
  notifications,
  onMarkRead,
  onDismiss,
  onDismissAll,
}: {
  notifications: AppNotification[];
  onMarkRead: (id: string) => void;
  onDismiss: (id: string) => void;
  onDismissAll: () => void;
}) {
  return (
    <div className="absolute right-0 mt-4 w-[min(360px,calc(100vw-24px))] overflow-hidden rounded-[2rem] border border-[var(--muse-border)] bg-[var(--muse-surface)] shadow-2xl">
      <div className="flex items-center justify-between border-b border-[var(--muse-border)] px-5 py-4">
        <div>
          <h2 className="text-[10px] font-bold uppercase tracking-[0.2em] text-canvas-primary">Signals</h2>
          <p className="mt-1 text-[9px] uppercase tracking-widest text-[var(--muse-muted)]">
            {notifications.length} {notifications.length === 1 ? "active signal" : "active signals"}
          </p>
        </div>
        <button
          type="button"
          onClick={onDismissAll}
          disabled={notifications.length === 0}
          className="rounded-full px-3 py-2 text-[9px] font-bold uppercase tracking-widest text-[var(--muse-muted)] transition-colors hover:bg-[var(--muse-surface-soft)] hover:text-[var(--muse-text)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Dismiss All
        </button>
      </div>
      {notifications.length === 0 ? (
        <p className="p-9 text-center text-xs italic text-[var(--muse-muted)]">No active signals.</p>
      ) : (
        <ul className="max-h-[min(60vh,480px)] space-y-2 overflow-y-auto p-3">
          {notifications.map((notification) => (
            <li
              key={notification.id}
              className={`flex items-start gap-3 rounded-2xl border p-4 ${
                notification.read
                  ? "border-[var(--muse-border)] bg-transparent"
                  : "border-canvas-primary/20 bg-canvas-primary/[0.06]"
              }`}
            >
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-canvas-primary/10 text-canvas-primary">
                <Icons.Sparkles size={15} />
              </span>
              <button
                type="button"
                onClick={() => onMarkRead(notification.id)}
                className="min-w-0 flex-1 text-left"
              >
                <span className="flex items-center gap-2 text-xs font-bold text-[var(--muse-text)]">
                  {notification.title}
                  {!notification.read && <span className="h-1.5 w-1.5 rounded-full bg-canvas-primary" />}
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-[var(--muse-muted)]">{notification.message}</span>
                <time className="mt-2 block text-[9px] uppercase tracking-widest text-[var(--muse-muted)]" dateTime={new Date(notification.timestamp).toISOString()}>
                  {new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(notification.timestamp)}
                </time>
              </button>
              <button
                type="button"
                aria-label={`Dismiss ${notification.title}`}
                onClick={() => onDismiss(notification.id)}
                className="rounded-full p-1 text-[var(--muse-muted)] hover:bg-[var(--muse-surface-soft)] hover:text-[var(--muse-text)]"
              >
                <Icons.X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
