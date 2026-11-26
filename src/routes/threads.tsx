import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { MuseThread } from "../server/threads";
import { readDemoArray, toDemoThread } from "../utils/demo-storage";

export const Route = createFileRoute("/threads")({ component: ThreadsPage });

function ThreadsPage() {
  const [threads, setThreads] = useState<MuseThread[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [sessionResponse, threadsResponse] = await Promise.all([
          fetch("/api/auth/session", { credentials: "same-origin" }),
          fetch("/api/threads", { credentials: "same-origin" }),
        ]);
        if (sessionResponse.status === 401 || threadsResponse.status === 401) {
          globalThis.location.replace("/");
          return;
        }
        if (!sessionResponse.ok) throw new Error("Unable to load the session.");
        if (!threadsResponse.ok) throw new Error(await threadsResponse.text());
        const session: unknown = await sessionResponse.json();
        const apiThreads: unknown = await threadsResponse.json();
        if (!Array.isArray(apiThreads)) throw new Error("The thread list is invalid.");
        const mappedRemoteThreads = apiThreads.map(toDemoThread);
        if (mappedRemoteThreads.some((thread) => thread === null)) {
          throw new Error("The thread list contains an invalid entry.");
        }
        const remoteThreads = mappedRemoteThreads
          .filter((thread): thread is MuseThread => thread !== null);
        let localThreads: MuseThread[] = [];
        if (typeof session === "object" && session !== null &&
          "isDemo" in session && session.isDemo === true) {
          localThreads = readDemoArray("muse_threads_v2")
            .map(toDemoThread)
            .filter((thread): thread is MuseThread => thread !== null);
        }
        const merged = [
          ...localThreads,
          ...remoteThreads.filter((thread) =>
            !localThreads.some((local) => local.id === thread.id)
          ),
        ];
        if (active) setThreads(merged);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : String(loadError));
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen bg-[var(--muse-bg)] px-5 py-10 text-[var(--muse-text)] md:px-10">
      <div className="mx-auto max-w-5xl">
        <a href="/dashboard" className="text-xs uppercase tracking-widest text-[var(--muse-muted)]">← Muse</a>
        <div className="mt-8 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-widest text-canvas-primary">Synthesis</p>
            <h1 className="mt-3 text-5xl font-semibold">Threads</h1>
          </div>
          <a href="/create" className="rounded-full bg-[var(--muse-text)] px-5 py-3 text-xs font-bold uppercase text-[var(--muse-bg)]">Start a thread</a>
        </div>
        {error && <p role="alert" className="mt-6 text-red-300">{error}</p>}
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {threads.map((thread) => (
            <a key={thread.id} href={`/threads/${encodeURIComponent(thread.id)}`} className="rounded-3xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6 transition-colors hover:border-canvas-primary/40">
              <p className="text-xs uppercase tracking-widest text-canvas-primary">{thread.mood}</p>
              <h2 className="mt-3 text-2xl font-semibold">{thread.title}</h2>
              <p className="mt-3 line-clamp-3 text-sm text-[var(--muse-muted)]">{thread.description || thread.thesis}</p>
            </a>
          ))}
          {!error && threads.length === 0 && (
            <p className="rounded-3xl border border-dashed border-[var(--muse-border)] p-8 text-[var(--muse-muted)]">No threads yet. Start one from the Create Hub.</p>
          )}
        </div>
      </div>
    </main>
  );
}
