import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";

interface StreakSnapshot {
  streak: {
    current_streak: number;
    longest_streak: number;
    total_journal_days: number;
    last_entry_date: string | null;
    streak_level: string;
    freeze_count: number;
  };
  feed: Array<{ type: string; created_at: string; content: string }>;
  sparks: Array<{ summary: string; destination: string; created_at: string }>;
  streak_preferences: string[];
}

export const Route = createFileRoute("/streaks")({
  component: StreaksPage,
});

function StreaksPage() {
  const [snapshot, setSnapshot] = useState<StreakSnapshot | null>(null);
  const [contributionType, setContributionType] = useState("");
  const [content, setContent] = useState("");
  const [destination, setDestination] = useState("network");
  const [isLoading, setIsLoading] = useState(true);
  const [isCapturing, setIsCapturing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadSnapshot = async (signal?: AbortSignal) => {
    const response = await fetch("/api/user/streaks", {
      credentials: "same-origin",
      signal,
    });
    if (response.status === 401) {
      globalThis.location.replace("/");
      throw new Error("Your session has expired.");
    }
    if (!response.ok) {
      throw new Error(await response.text() || "Unable to load streak data.");
    }
    const result = await response.json() as StreakSnapshot;
    setSnapshot(result);
    setContributionType((current) =>
      result.streak_preferences.includes(current)
        ? current
        : result.streak_preferences[0] ?? ""
    );
  };

  useEffect(() => {
    const controller = new AbortController();
    void loadSnapshot(controller.signal)
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load streak data.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, []);

  const captureMomentum = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!snapshot || !contributionType || !content.trim()) return;

    setIsCapturing(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/user/streaks", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "capture_momentum",
          type: contributionType,
          content: content.trim(),
          destination,
          enabledStreakTypes: snapshot.streak_preferences,
          skipAI: true,
        }),
      });
      if (!response.ok) {
        throw new Error(await response.text() || "Unable to capture momentum.");
      }
      const result = await response.json() as {
        skipped?: boolean;
        summary?: string;
      };
      if (result.skipped) {
        throw new Error("This contribution type is not enabled for your streak.");
      }
      await loadSnapshot();
      setContent("");
      setNotice(result.summary || "Momentum captured.");
    } catch (captureError) {
      setError(
        captureError instanceof Error
          ? captureError.message
          : "Unable to capture momentum.",
      );
    } finally {
      setIsCapturing(false);
    }
  };

  return (
    <main className="min-h-screen bg-[var(--muse-bg)] px-5 py-8 text-[var(--muse-text)] md:px-10 md:py-12">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center justify-between border-b border-[var(--muse-border)] pb-6">
          <a href="/dashboard" className="text-xl font-bold tracking-tight">
            MUSE
          </a>
          <nav aria-label="Main navigation">
            <a
              href="/dashboard"
              className="text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)] hover:text-[var(--muse-text)]"
            >
              Dashboard
            </a>
          </nav>
        </header>

        <section className="py-10">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-canvas-primary">
            Momentum
          </p>
          <h1 className="text-4xl font-semibold tracking-tight md:text-6xl">
            Keep your signal alive.
          </h1>
          <p className="mt-4 max-w-2xl font-serif text-lg italic text-[var(--muse-muted)]">
            Mark meaningful work, build a daily rhythm, and see what you have
            contributed.
          </p>
        </section>

        {error && (
          <p
            role="alert"
            className="mb-6 rounded-2xl border border-red-400/30 bg-red-950/30 px-4 py-3 text-sm text-red-200"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="mb-6 rounded-2xl border border-emerald-400/30 bg-emerald-950/20 px-4 py-3 text-sm text-emerald-200"
          >
            {notice}
          </p>
        )}

        {isLoading ? (
          <p className="rounded-3xl border border-[var(--muse-border)] p-8 text-[var(--muse-muted)]">
            Loading streak…
          </p>
        ) : snapshot ? (
          <>
            <section
              aria-label="Streak summary"
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <StreakStat label="Current streak" value={snapshot.streak.current_streak} />
              <StreakStat label="Longest streak" value={snapshot.streak.longest_streak} />
              <StreakStat label="Journal days" value={snapshot.streak.total_journal_days} />
              <StreakStat label="Freeze days" value={snapshot.streak.freeze_count} />
            </section>

            <section className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <form
                onSubmit={captureMomentum}
                className="h-fit rounded-3xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6"
              >
                <h2 className="text-xl font-semibold">Capture momentum</h2>
                <p className="mt-2 text-sm text-[var(--muse-muted)]">
                  Choose a streakable action and describe what you completed.
                </p>

                <label
                  htmlFor="contribution-type"
                  className="mt-6 block text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]"
                >
                  Contribution
                </label>
                <select
                  id="contribution-type"
                  value={contributionType}
                  onChange={(event) => setContributionType(event.currentTarget.value)}
                  disabled={snapshot.streak_preferences.length === 0 || isCapturing}
                  className="mt-2 w-full rounded-xl border border-[var(--muse-border)] bg-[var(--muse-bg)] px-4 py-3 text-sm outline-none focus:border-canvas-primary disabled:opacity-60"
                >
                  {snapshot.streak_preferences.length === 0 ? (
                    <option value="">No streakable actions enabled</option>
                  ) : (
                    snapshot.streak_preferences.map((type) => (
                      <option key={type} value={type}>
                        {type[0]?.toUpperCase()}{type.slice(1)}
                      </option>
                    ))
                  )}
                </select>

                <label
                  htmlFor="momentum-content"
                  className="mt-5 block text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]"
                >
                  What did you do?
                </label>
                <textarea
                  id="momentum-content"
                  required
                  maxLength={4000}
                  rows={4}
                  value={content}
                  onChange={(event) => setContent(event.currentTarget.value)}
                  disabled={isCapturing}
                  placeholder="Describe the work or insight you want to remember."
                  className="mt-2 w-full resize-y rounded-xl border border-[var(--muse-border)] bg-[var(--muse-bg)] px-4 py-3 text-sm outline-none focus:border-canvas-primary disabled:opacity-60"
                />

                <label
                  htmlFor="momentum-destination"
                  className="mt-5 block text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]"
                >
                  Save to
                </label>
                <select
                  id="momentum-destination"
                  value={destination}
                  onChange={(event) => setDestination(event.currentTarget.value)}
                  disabled={isCapturing}
                  className="mt-2 w-full rounded-xl border border-[var(--muse-border)] bg-[var(--muse-bg)] px-4 py-3 text-sm outline-none focus:border-canvas-primary disabled:opacity-60"
                >
                  <option value="network">Network spark</option>
                  <option value="journal">Private journal spark</option>
                </select>

                <button
                  type="submit"
                  disabled={isCapturing || !content.trim() ||
                    snapshot.streak_preferences.length === 0}
                  className="mt-6 w-full rounded-full bg-[var(--muse-text)] px-5 py-3 text-xs font-bold uppercase tracking-widest text-[var(--muse-bg)] disabled:opacity-50"
                >
                  {isCapturing ? "Saving…" : "Capture momentum"}
                </button>
              </form>

              <div className="space-y-8">
                <section aria-labelledby="streak-feed-heading">
                  <h2 id="streak-feed-heading" className="text-xl font-semibold">
                    Today’s activity
                  </h2>
                  {snapshot.feed.length === 0 ? (
                    <p className="mt-4 rounded-2xl border border-dashed border-[var(--muse-border)] p-6 text-sm text-[var(--muse-muted)]">
                      No activity yet today. Capture a contribution to start
                      your momentum.
                    </p>
                  ) : (
                    <ul className="mt-4 space-y-3">
                      {snapshot.feed.map((item, index) => (
                        <li
                          key={`${item.created_at}-${index}`}
                          className="rounded-2xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-4"
                        >
                          <p className="text-[10px] font-bold uppercase tracking-widest text-canvas-primary">
                            {item.type}
                          </p>
                          <p className="mt-2 text-sm">{item.content}</p>
                          <time className="mt-2 block text-xs text-[var(--muse-muted)]">
                            {new Date(item.created_at).toLocaleString()}
                          </time>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section aria-labelledby="streak-sparks-heading">
                  <h2 id="streak-sparks-heading" className="text-xl font-semibold">
                    Recent sparks
                  </h2>
                  {snapshot.sparks.length === 0 ? (
                    <p className="mt-4 rounded-2xl border border-dashed border-[var(--muse-border)] p-6 text-sm text-[var(--muse-muted)]">
                      Your captured summaries will appear here.
                    </p>
                  ) : (
                    <ul className="mt-4 space-y-3">
                      {snapshot.sparks.map((spark, index) => (
                        <li
                          key={`${spark.created_at}-${index}`}
                          className="rounded-2xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-4"
                        >
                          <p className="text-sm">{spark.summary}</p>
                          <p className="mt-2 text-xs text-[var(--muse-muted)]">
                            {spark.destination}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </section>
          </>
        ) : (
          <p className="rounded-3xl border border-[var(--muse-border)] p-8 text-[var(--muse-muted)]">
            Streak data is unavailable.
          </p>
        )}
      </div>
    </main>
  );
}

function StreakStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-3xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-5">
      <p className="text-xs uppercase tracking-widest text-[var(--muse-muted)]">
        {label}
      </p>
      <p className="mt-3 text-4xl font-semibold">{value}</p>
    </div>
  );
}
