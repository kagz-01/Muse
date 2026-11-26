import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { MuseThread } from "../server/threads";
import { readDemoArray, toDemoThread } from "../utils/demo-storage";

export const Route = createFileRoute("/threads/$id")({ component: ThreadDetail });

function ThreadDetail() {
  const { id } = Route.useParams();
  const [thread, setThread] = useState<MuseThread | null>(null);
  const [isDemo, setIsDemo] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const sessionResponse = await fetch("/api/auth/session", { credentials: "same-origin" });
        if (sessionResponse.status === 401) {
          globalThis.location.replace("/");
          return;
        }
        if (!sessionResponse.ok) throw new Error("Unable to load the session.");
        const session: unknown = await sessionResponse.json();
        const demo = typeof session === "object" && session !== null &&
          "isDemo" in session && session.isDemo === true;
        if (demo) {
          const local = readDemoArray("muse_threads_v2")
            .map(toDemoThread)
            .find((item) => item?.id === id) ?? null;
          if (active) {
            setIsDemo(true);
            setThread(local);
            if (!local) setError("Thread not found in this browser.");
          }
          return;
        }
        const response = await fetch(`/api/threads/${encodeURIComponent(id)}`, { credentials: "same-origin" });
        if (!response.ok) throw new Error(await response.text() || "Unable to load thread.");
        const remote = toDemoThread(await response.json());
        if (!remote) throw new Error("The thread response is invalid.");
        if (active) setThread(remote);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : String(loadError));
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  const remove = async () => {
    if (!confirm("Delete this thread?")) return;
    try {
      if (isDemo) {
        const remaining = readDemoArray("muse_threads_v2").filter((item) => item.id !== id);
        globalThis.localStorage.setItem("muse_threads_v2", JSON.stringify(remaining));
      } else {
        const response = await fetch(`/api/threads/${encodeURIComponent(id)}`, {
          method: "DELETE",
          credentials: "same-origin",
        });
        if (!response.ok) throw new Error(await response.text() || "Unable to delete thread.");
      }
      globalThis.location.href = "/threads";
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : String(deleteError));
    }
  };

  return (
    <main className="min-h-screen bg-[var(--muse-bg)] px-5 py-10 text-[var(--muse-text)]">
      <div className="mx-auto max-w-4xl">
        <a href="/threads" className="text-xs uppercase text-[var(--muse-muted)]">← Threads</a>
        {error && <p role="alert" className="mt-8 text-red-300">{error}</p>}
        {thread ? (
          <>
            <p className="mt-10 text-xs uppercase tracking-widest text-canvas-primary">{thread.mood}</p>
            <h1 className="mt-3 text-5xl font-semibold">{thread.title}</h1>
            {thread.thesis && <p className="mt-6 font-serif text-2xl italic">{thread.thesis}</p>}
            <p className="mt-5 text-lg text-[var(--muse-muted)]">{thread.description}</p>
            <div className="mt-8 flex flex-wrap gap-3 text-xs uppercase tracking-widest text-[var(--muse-muted)]">
              {thread.format && <span>{thread.format}</span>}
              {thread.theme && <span>· {thread.theme}</span>}
              {thread.depth && <span>· Depth {thread.depth}%</span>}
            </div>
            <button onClick={remove} className="mt-10 rounded-full border border-red-400/30 px-5 py-3 text-xs font-bold uppercase text-red-300">Delete thread</button>
          </>
        ) : !error ? <p className="mt-10">Loading…</p> : null}
      </div>
    </main>
  );
}
