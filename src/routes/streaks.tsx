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
    permissions: StreakPermissions;
  };
  feed: Array<{ type: string; created_at: string; content: string }>;
  sparks: Array<{ summary: string; destination: string; created_at: string }>;
  streak_preferences: string[];
}

interface StreakPermissions {
  show_active: boolean;
  show_mood: boolean;
  show_room_titles: boolean;
  show_journal_previews: boolean;
}

const PERMISSION_OPTIONS: Array<{
  key: keyof StreakPermissions;
  label: string;
  description: string;
}> = [
  {
    key: "show_active",
    label: "Show active status",
    description: "Let partners see when you have contributed today.",
  },
  {
    key: "show_mood",
    label: "Show mood aura",
    description: "Share a signal representing your current mood.",
  },
  {
    key: "show_room_titles",
    label: "Show room titles",
    description: "Display the names of rooms you create.",
  },
  {
    key: "show_journal_previews",
    label: "Show journal previews",
    description: "Allow short snippets from your journal to be shared.",
  },
];

const STREAKABLE_OPTIONS = [
  { key: "artifact", label: "Artifacts" },
  { key: "room", label: "Rooms" },
  { key: "thread", label: "Threads" },
  { key: "synthesis", label: "Syntheses" },
  { key: "idea", label: "Ideas" },
  { key: "journal", label: "Journal" },
];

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
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isUsingFreeze, setIsUsingFreeze] = useState(false);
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

  const updatePermissions = async (key: keyof StreakPermissions) => {
    if (!snapshot) return;
    const permissions = {
      ...snapshot.streak.permissions,
      [key]: !snapshot.streak.permissions[key],
    };
    setIsSavingSettings(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/user/streaks", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_permissions", permissions }),
      });
      if (!response.ok) {
        throw new Error(await response.text() || "Unable to update permissions.");
      }
      const result = await response.json() as { permissions: StreakPermissions };
      setSnapshot((current) => current
        ? {
          ...current,
          streak: { ...current.streak, permissions: result.permissions },
        }
        : current);
      setNotice("Privacy permissions saved.");
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to update permissions.",
      );
    } finally {
      setIsSavingSettings(false);
    }
  };

  const toggleStreakType = async (type: string) => {
    if (!snapshot) return;
    const enabledStreakTypes = snapshot.streak_preferences.includes(type)
      ? snapshot.streak_preferences.filter((current) => current !== type)
      : [...snapshot.streak_preferences, type];
    setIsSavingSettings(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/user/streaks", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_streak_preferences",
          enabledStreakTypes,
        }),
      });
      if (!response.ok) {
        throw new Error(await response.text() || "Unable to save streak actions.");
      }
      const result = await response.json() as {
        enabledStreakTypes: string[];
      };
      setSnapshot((current) => current
        ? { ...current, streak_preferences: result.enabledStreakTypes }
        : current);
      setContributionType((current) =>
        result.enabledStreakTypes.includes(current)
          ? current
          : result.enabledStreakTypes[0] ?? ""
      );
      setNotice("Streak actions saved.");
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save streak actions.",
      );
    } finally {
      setIsSavingSettings(false);
    }
  };

  const useFreeze = async () => {
    if (!snapshot || snapshot.streak.freeze_count <= 0) return;
    setIsUsingFreeze(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/user/streaks", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "use_freeze" }),
      });
      if (!response.ok) {
        throw new Error(await response.text() || "Unable to use a streak freeze.");
      }
      const result = await response.json() as { freezeCount: number };
      setSnapshot((current) => current
        ? {
          ...current,
          streak: { ...current.streak, freeze_count: result.freezeCount },
        }
        : current);
      setNotice("Streak freeze applied.");
    } catch (freezeError) {
      setError(
        freezeError instanceof Error
          ? freezeError.message
          : "Unable to use a streak freeze.",
      );
    } finally {
      setIsUsingFreeze(false);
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
                <button
                  type="button"
                  onClick={() => void useFreeze()}
                  disabled={isUsingFreeze || snapshot.streak.freeze_count <= 0}
                  className="mt-3 w-full rounded-full border border-[var(--muse-border)] px-5 py-3 text-xs font-bold uppercase tracking-widest text-[var(--muse-text)] disabled:opacity-50"
                >
                  {isUsingFreeze
                    ? "Applying freeze…"
                    : `Use a freeze (${snapshot.streak.freeze_count} left)`}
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

            <section
              aria-labelledby="streak-settings-heading"
              className="mt-10 rounded-3xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6"
            >
              <h2 id="streak-settings-heading" className="text-xl font-semibold">
                Manage your momentum
              </h2>
              <p className="mt-2 text-sm text-[var(--muse-muted)]">
                Choose what counts toward your streak and what partners can see.
              </p>

              <div className="mt-8 grid gap-8 lg:grid-cols-2">
                <section aria-labelledby="streak-actions-heading">
                  <h3
                    id="streak-actions-heading"
                    className="text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]"
                  >
                    Streakable actions
                  </h3>
                  <ul className="mt-3 divide-y divide-[var(--muse-border)]">
                    {STREAKABLE_OPTIONS.map((option) => {
                      const enabled = snapshot.streak_preferences.includes(
                        option.key,
                      );
                      return (
                        <li
                          key={option.key}
                          className="flex items-center justify-between gap-4 py-3"
                        >
                          <span className="text-sm">{option.label}</span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            aria-label={`${option.label} count toward my streak`}
                            disabled={isSavingSettings}
                            onClick={() => void toggleStreakType(option.key)}
                            className={`h-7 w-12 rounded-full p-1 transition-colors disabled:opacity-60 ${
                              enabled ? "bg-emerald-500" : "bg-gray-700"
                            }`}
                          >
                            <span
                              className={`block h-5 w-5 rounded-full bg-white transition-transform ${
                                enabled ? "translate-x-5" : "translate-x-0"
                              }`}
                            />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>

                <section aria-labelledby="streak-permissions-heading">
                  <h3
                    id="streak-permissions-heading"
                    className="text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]"
                  >
                    Privacy permissions
                  </h3>
                  <ul className="mt-3 divide-y divide-[var(--muse-border)]">
                    {PERMISSION_OPTIONS.map((option) => {
                      const enabled = snapshot.streak.permissions[option.key];
                      return (
                        <li
                          key={option.key}
                          className="flex items-center justify-between gap-4 py-3"
                        >
                          <div>
                            <p className="text-sm font-medium">{option.label}</p>
                            <p className="mt-1 text-xs text-[var(--muse-muted)]">
                              {option.description}
                            </p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            aria-label={option.label}
                            disabled={isSavingSettings}
                            onClick={() => void updatePermissions(option.key)}
                            className={`h-7 w-12 shrink-0 rounded-full p-1 transition-colors disabled:opacity-60 ${
                              enabled ? "bg-emerald-500" : "bg-gray-700"
                            }`}
                          >
                            <span
                              className={`block h-5 w-5 rounded-full bg-white transition-transform ${
                                enabled ? "translate-x-5" : "translate-x-0"
                              }`}
                            />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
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
