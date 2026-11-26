import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import type { MuseJournalEntry } from "../server/journal";
import { readDemoArray, toDemoJournalEntry } from "../utils/demo-storage";

export const Route = createFileRoute("/journal")({ component: JournalPage });

function JournalPage() {
  const [entries, setEntries] = useState<MuseJournalEntry[]>([]);
  const [thought, setThought] = useState("");
  const [mood, setMood] = useState("reflective");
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
            .map((entry) => toDemoJournalEntry(entry, "demo-user"))
            .filter((entry): entry is MuseJournalEntry => entry !== null)
            .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")));
          if (active) {
            setIsDemo(true);
            setEntries(local);
          }
          return;
        }
        const response = await fetch("/api/journal", { credentials: "same-origin" });
        if (!response.ok) throw new Error(await response.text() || "Unable to load journal entries.");
        const data: unknown = await response.json();
        if (!Array.isArray(data)) throw new Error("The journal list is invalid.");
        const mappedEntries = data.map((entry) => toDemoJournalEntry(entry, ""));
        if (mappedEntries.some((entry) => entry === null)) {
          throw new Error("The journal list contains an invalid entry.");
        }
        const remote = mappedEntries
          .filter((entry): entry is MuseJournalEntry => entry !== null);
        if (active) setEntries(remote);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : String(loadError));
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const rawThought = thought.trim();
    if (!rawThought) return;
    setError("");
    try {
      if (isDemo) {
        const timestamp = new Date().toISOString();
        const entry = {
          id: `demo-journal-${globalThis.crypto?.randomUUID?.() ?? Date.now()}`,
          body: rawThought,
          rawThought,
          mood,
          tags: [],
          threadId: null,
          isFavorited: false,
          isPinned: false,
          isArchived: false,
          isPublic: false,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
        globalThis.localStorage.setItem(
          "muse_journal_v2",
          JSON.stringify([entry, ...readDemoArray("muse_journal_v2")]),
        );
        const mapped = toDemoJournalEntry(entry, "demo-user");
        if (!mapped) throw new Error("The saved journal entry is invalid.");
        setEntries((current) => [mapped, ...current]);
      } else {
        const response = await fetch("/api/journal", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rawThought, mood }),
        });
        if (!response.ok) throw new Error(await response.text() || "Unable to save journal entry.");
        const result: unknown = await response.json();
        if (typeof result !== "object" || result === null || !("entry" in result)) {
          throw new Error("The saved journal response is invalid.");
        }
        const mapped = toDemoJournalEntry(result.entry, "");
        if (!mapped) throw new Error("The saved journal entry is invalid.");
        setEntries((current) => [mapped, ...current]);
      }
      setThought("");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : String(saveError));
    }
  };

  return (
    <main className="min-h-screen bg-[var(--muse-bg)] px-5 py-10 text-[var(--muse-text)] md:px-10">
      <div className="mx-auto max-w-5xl">
        <a href="/dashboard" className="text-xs uppercase tracking-widest text-[var(--muse-muted)]">← Muse</a>
        <h1 className="mt-8 text-5xl font-semibold">Journal</h1>
        <form onSubmit={submit} className="mt-8 rounded-3xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6">
          <textarea value={thought} onChange={(event) => setThought(event.currentTarget.value)} required rows={5} placeholder="Capture a signal…" className="w-full resize-none bg-transparent text-lg outline-none" />
          <div className="mt-4 flex items-center justify-between">
            <select value={mood} onChange={(event) => setMood(event.currentTarget.value)} className="rounded-full border border-[var(--muse-border)] bg-transparent px-4 py-2 text-sm">
              <option value="reflective">Reflective</option>
              <option value="focused">Focused</option>
              <option value="hopeful">Hopeful</option>
              <option value="charged">Charged</option>
            </select>
            <button className="flex items-center gap-2 rounded-full bg-[var(--muse-text)] px-5 py-3 text-xs font-bold uppercase text-[var(--muse-bg)]"><Plus size={15} />Save</button>
          </div>
        </form>
        {error && <p role="alert" className="mt-4 text-red-300">{error}</p>}
        <div className="mt-8 grid gap-4">
          {entries.map((entry) => (
            <article key={entry.id} className="rounded-3xl border border-[var(--muse-border)] p-6">
              <div className="flex justify-between">
                <span className="text-xs uppercase tracking-widest text-canvas-primary">{entry.mood}</span>
                <a href={`/journal/${encodeURIComponent(entry.id)}`} className="text-xs text-[var(--muse-muted)]">Open</a>
              </div>
              <p className="mt-4 font-serif text-lg">{entry.rawThought}</p>
            </article>
          ))}
          {!error && entries.length === 0 && <p className="text-[var(--muse-muted)]">No reflections yet.</p>}
        </div>
      </div>
    </main>
  );
}
