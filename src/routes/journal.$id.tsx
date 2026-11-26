import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { MuseJournalEntry } from "../server/journal";
import { readDemoArray, toDemoJournalEntry } from "../utils/demo-storage";

export const Route = createFileRoute("/journal/$id")({ component: JournalDetail });

function JournalDetail() {
  const { id } = Route.useParams();
  const [entry, setEntry] = useState<MuseJournalEntry | null>(null);
  const [error, setError] = useState("");
  const [isDemo, setIsDemo] = useState(false);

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
          const local = readDemoArray("muse_journal_v2")
            .map((item) => toDemoJournalEntry(item, "demo-user"))
            .find((item) => item?.id === id) ?? null;
          if (active) {
            setIsDemo(true);
            setEntry(local);
            if (!local) setError("Journal entry not found in this browser.");
          }
          return;
        }
        const response = await fetch(`/api/journal/${encodeURIComponent(id)}`, { credentials: "same-origin" });
        if (!response.ok) throw new Error(await response.text() || "Unable to load journal entry.");
        const remote = toDemoJournalEntry(await response.json(), "");
        if (!remote) throw new Error("The journal entry response is invalid.");
        if (active) setEntry(remote);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : String(loadError));
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  const remove = async () => {
    if (!confirm("Delete this journal entry?")) return;
    try {
      if (isDemo) {
        const remaining = readDemoArray("muse_journal_v2").filter((item) => item.id !== id);
        globalThis.localStorage.setItem("muse_journal_v2", JSON.stringify(remaining));
      } else {
        const response = await fetch(`/api/journal/${encodeURIComponent(id)}`, {
          method: "DELETE",
          credentials: "same-origin",
        });
        if (!response.ok) throw new Error(await response.text() || "Unable to delete journal entry.");
      }
      globalThis.location.href = "/journal";
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : String(deleteError));
    }
  };

  return (
    <main className="min-h-screen bg-[var(--muse-bg)] px-5 py-10 text-[var(--muse-text)]">
      <div className="mx-auto max-w-3xl">
        <a href="/journal" className="text-xs uppercase tracking-widest text-[var(--muse-muted)]">← Journal</a>
        {error && <p role="alert" className="mt-6 text-red-300">{error}</p>}
        {!entry && !error ? <p className="mt-10">Loading…</p> : null}
        {entry && (
          <>
            <p className="mt-10 text-xs uppercase tracking-widest text-canvas-primary">{entry.mood}</p>
            <p className="mt-5 whitespace-pre-wrap font-serif text-3xl leading-relaxed">{entry.rawThought}</p>
            <button onClick={remove} className="mt-10 rounded-full border border-red-400/30 px-5 py-3 text-xs font-bold uppercase text-red-300">Delete entry</button>
          </>
        )}
      </div>
    </main>
  );
}
