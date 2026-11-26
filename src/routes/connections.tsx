import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { LoaderCircle, Plus, Users } from "lucide-react";

type CommunityCircle = {
  id: string;
  name: string;
  description: string;
  theme: string;
  memberCount: number;
  recentActivity: string;
  isJoined: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseCircle(value: unknown): CommunityCircle | null {
  if (!isRecord(value) || typeof value.id !== "string" ||
    typeof value.name !== "string") return null;
  return {
    id: value.id,
    name: value.name,
    description: typeof value.description === "string" ? value.description : "",
    theme: typeof value.theme === "string" ? value.theme : "Emergent",
    memberCount: typeof value.memberCount === "number" &&
        Number.isFinite(value.memberCount)
      ? value.memberCount
      : 0,
    recentActivity: typeof value.recentActivity === "string"
      ? value.recentActivity
      : "",
    isJoined: value.isJoined === true,
  };
}

export const Route = createFileRoute("/connections")({
  component: ConnectionsPage,
});

function ConnectionsPage() {
  const [circles, setCircles] = useState<CommunityCircle[]>([]);
  const [isDemo, setIsDemo] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState({ name: "", description: "", theme: "" });

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const [sessionResponse, circlesResponse] = await Promise.all([
          fetch("/api/auth/session", {
            credentials: "same-origin",
            signal: controller.signal,
          }),
          fetch("/api/community/circles", {
            credentials: "same-origin",
            signal: controller.signal,
          }),
        ]);
        if (sessionResponse.status === 401 || circlesResponse.status === 401) {
          globalThis.location.replace("/auth?mode=login");
          return;
        }
        if (!sessionResponse.ok) {
          throw new Error(await sessionResponse.text() || "Unable to load session.");
        }
        if (!circlesResponse.ok) {
          throw new Error(await circlesResponse.text() || "Unable to load circles.");
        }
        const [sessionValue, circlesValue]: [unknown, unknown] = await Promise.all([
          sessionResponse.json(),
          circlesResponse.json(),
        ]);
        if (!isRecord(sessionValue) || !isRecord(circlesValue) ||
          !Array.isArray(circlesValue.circles)) {
          throw new Error("The community response is invalid.");
        }
        const parsedCircles = circlesValue.circles.map(parseCircle);
        if (parsedCircles.some((circle) => circle === null)) {
          throw new Error("The circle list contains an invalid entry.");
        }
        if (!controller.signal.aborted) {
          setIsDemo(sessionValue.isDemo === true);
          setCircles(parsedCircles.filter(
            (circle): circle is CommunityCircle => circle !== null,
          ));
        }
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : String(loadError));
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    })();
    return () => controller.abort();
  }, []);

  const createCircle = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setIsCreating(true);
    try {
      const response = await fetch("/api/community/circles", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name.trim(),
          description: draft.description.trim(),
          theme: draft.theme.trim() || "Emergent",
        }),
      });
      if (response.status === 401) {
        globalThis.location.replace("/auth?mode=login");
        return;
      }
      if (!response.ok) {
        const result: unknown = await response.json().catch(() => null);
        throw new Error(isRecord(result) && typeof result.error === "string"
          ? result.error
          : "Unable to create circle.");
      }
      const result: unknown = await response.json();
      if (!isRecord(result) || typeof result.circleId !== "string") {
        throw new Error("The circle creation response is invalid.");
      }
      const circleId = result.circleId;
      setCircles((current) => [{
        id: circleId,
        name: draft.name.trim(),
        description: draft.description.trim(),
        theme: draft.theme.trim() || "Emergent",
        memberCount: 1,
        recentActivity: "Circle founded.",
        isJoined: true,
      }, ...current]);
      setDraft({ name: "", description: "", theme: "" });
      setCreateOpen(false);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : String(createError));
    } finally {
      setIsCreating(false);
    }
  };

  const joinCircle = async (circleId: string) => {
    setError("");
    try {
      const response = await fetch("/api/circles/join", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ circleId }),
      });
      if (response.status === 401) {
        globalThis.location.replace("/auth?mode=login");
        return;
      }
      if (!response.ok) {
        const result: unknown = await response.json().catch(() => null);
        throw new Error(isRecord(result) && typeof result.error === "string"
          ? result.error
          : "Unable to join circle.");
      }
      const result: unknown = await response.json();
      if (!isRecord(result) || typeof result.memberCount !== "number") {
        throw new Error("The membership response is invalid.");
      }
      const memberCount = result.memberCount;
      setCircles((current) => current.map((circle) =>
        circle.id === circleId
          ? { ...circle, isJoined: true, memberCount }
          : circle
      ));
    } catch (joinError) {
      setError(joinError instanceof Error ? joinError.message : String(joinError));
    }
  };

  return (
    <main className="min-h-screen bg-[var(--muse-bg)] px-5 py-10 pb-28 text-[var(--muse-text)] md:px-10">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-widest text-canvas-primary">Community</p>
            <h1 className="mt-3 text-5xl font-semibold">Connections</h1>
            <p className="mt-4 max-w-2xl font-serif text-lg italic text-[var(--muse-muted)]">
              Find a circle for the ideas you want to grow together.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen((open) => !open)}
            disabled={isLoading || isDemo}
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[var(--muse-text)] px-5 py-3 text-xs font-bold uppercase text-[var(--muse-bg)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus size={15} /> Create circle
          </button>
        </div>

        {isDemo && (
          <p className="mt-4 text-xs text-[var(--muse-muted)]">
            Circle creation and membership are available after registration.
          </p>
        )}
        {error && <p role="alert" className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{error}</p>}

        {createOpen && (
          <form onSubmit={createCircle} className="mt-8 grid gap-4 rounded-3xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6">
            <h2 className="text-xl font-semibold">Start a circle</h2>
            <label className="grid gap-2 text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]">
              Name
              <input required maxLength={120} value={draft.name} onChange={(event) => setDraft((current) => ({ ...current, name: event.currentTarget.value }))} className="rounded-xl border border-[var(--muse-border)] bg-[var(--muse-bg)] px-4 py-3 text-sm font-normal normal-case tracking-normal text-[var(--muse-text)]" />
            </label>
            <label className="grid gap-2 text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]">
              Purpose
              <textarea required maxLength={2000} value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.currentTarget.value }))} rows={3} className="rounded-xl border border-[var(--muse-border)] bg-[var(--muse-bg)] px-4 py-3 text-sm font-normal normal-case tracking-normal text-[var(--muse-text)]" />
            </label>
            <label className="grid gap-2 text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]">
              Theme
              <input value={draft.theme} onChange={(event) => setDraft((current) => ({ ...current, theme: event.currentTarget.value }))} placeholder="Emergent" maxLength={120} className="rounded-xl border border-[var(--muse-border)] bg-[var(--muse-bg)] px-4 py-3 text-sm font-normal normal-case tracking-normal text-[var(--muse-text)]" />
            </label>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setCreateOpen(false)} className="rounded-xl border border-[var(--muse-border)] px-4 py-3 text-xs font-bold uppercase tracking-widest">Cancel</button>
              <button type="submit" disabled={isCreating} className="inline-flex items-center gap-2 rounded-xl bg-[var(--muse-text)] px-4 py-3 text-xs font-bold uppercase tracking-widest text-[var(--muse-bg)] disabled:opacity-60">
                {isCreating && <LoaderCircle size={14} className="animate-spin" />}
                Create circle
              </button>
            </div>
          </form>
        )}

        {isLoading ? (
          <div className="mt-10 flex min-h-48 items-center justify-center text-sm text-[var(--muse-muted)]">
            <LoaderCircle size={18} className="mr-2 animate-spin" /> Loading circles...
          </div>
        ) : circles.length > 0 ? (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {circles.map((circle) => (
              <article key={circle.id} className="flex flex-col rounded-3xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6">
                <div className="flex items-center justify-between gap-3">
                  <span className="rounded-full bg-[var(--muse-surface-soft)] px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-canvas-primary">{circle.theme}</span>
                  <span className="inline-flex items-center gap-1 text-xs text-[var(--muse-muted)]"><Users size={13} /> {circle.memberCount}</span>
                </div>
                <h2 className="mt-5 text-xl font-semibold">{circle.name}</h2>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-[var(--muse-muted)]">{circle.description || "A Muse community circle."}</p>
                {circle.recentActivity && <p className="mt-4 border-t border-[var(--muse-border)] pt-4 text-xs text-[var(--muse-muted)]">{circle.recentActivity}</p>}
                <button
                  type="button"
                  onClick={() => void joinCircle(circle.id)}
                  disabled={circle.isJoined || isDemo}
                  className="mt-5 rounded-xl border border-[var(--muse-border)] px-4 py-3 text-xs font-bold uppercase tracking-widest transition hover:border-canvas-primary/40 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {circle.isJoined ? "Joined" : isDemo ? "Register to join" : "Join circle"}
                </button>
              </article>
            ))}
          </div>
        ) : !error ? (
          <p className="mt-8 rounded-3xl border border-dashed border-[var(--muse-border)] p-8 text-[var(--muse-muted)]">
            No circles are available yet.
          </p>
        ) : null}
      </div>
    </main>
  );
}
