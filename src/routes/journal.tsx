import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Archive, BookOpen, Heart, Plus, Search, Star } from "lucide-react";
import type { MuseJournalEntry } from "../server/journal";
import { readDemoArray, toDemoJournalEntry } from "../utils/demo-storage";

export const Route = createFileRoute("/journal")({ component: JournalPage });

const moods = ["reflective", "grounded", "charged", "anxious", "custom"];

function demoEntryRecord(entry: MuseJournalEntry) {
  return {
    id: entry.id,
    body: entry.rawThought,
    mood: entry.mood ?? "reflective",
    tags: entry.tags,
    linkedItemIds: [],
    isFavorited: entry.isFavorited,
    isPinned: entry.isPinned,
    isArchived: entry.isArchived,
    isPublic: entry.isPublic,
    createdAt: entry.createdAt instanceof Date
      ? entry.createdAt.getTime()
      : Date.parse(String(entry.createdAt ?? "")),
    updatedAt: entry.updatedAt instanceof Date
      ? entry.updatedAt.getTime()
      : Date.parse(String(entry.updatedAt ?? "")),
  };
}

function JournalPage() {
  const [entries, setEntries] = useState<MuseJournalEntry[]>([]);
  const [thought, setThought] = useState("");
  const [mood, setMood] = useState("reflective");
  const [search, setSearch] = useState("");
  const [moodFilter, setMoodFilter] = useState("all");
  const [visibilityFilter, setVisibilityFilter] = useState("all");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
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
        const session = await sessionResponse.json() as { isDemo?: boolean };
        if (session.isDemo) {
          const local = readDemoArray("muse_journal_v2")
            .map((entry) => toDemoJournalEntry(entry, "demo-user"))
            .filter((entry): entry is MuseJournalEntry => entry !== null)
            .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")));
          if (active) {
            setIsDemo(true);
            setEntries(local.filter((entry) => !entry.isArchived));
          }
          return;
        }
        const response = await fetch("/api/journal", { credentials: "same-origin" });
        if (!response.ok) throw new Error(await response.text() || "Unable to load journal entries.");
        const data = await response.json() as unknown[];
        const mapped = data.map((entry) => toDemoJournalEntry(entry, ""));
        if (mapped.some((entry) => entry === null)) throw new Error("The journal list contains an invalid entry.");
        if (active) {
          setEntries(mapped.filter((entry): entry is MuseJournalEntry =>
            entry !== null && !entry.isArchived
          ));
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : String(loadError));
      }
    })();
    return () => { active = false; };
  }, []);

  const filteredEntries = useMemo(() => {
    const query = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (favoritesOnly && !entry.isFavorited) return false;
      if (moodFilter !== "all" && entry.mood !== moodFilter) return false;
      if (visibilityFilter === "public" && !entry.isPublic) return false;
      if (visibilityFilter === "private" && entry.isPublic) return false;
      if (query && !entry.rawThought.toLowerCase().includes(query) &&
        !entry.tags.some((tag) => tag.toLowerCase().includes(query))) return false;
      return true;
    });
  }, [entries, favoritesOnly, moodFilter, search, visibilityFilter]);

  const createEntry = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const rawThought = thought.trim();
    if (!rawThought) return;
    setError("");
    try {
      if (isDemo) {
        const timestamp = new Date();
        const id = `demo-journal-${globalThis.crypto?.randomUUID?.() ?? Date.now()}`;
        const record = {
          id,
          body: rawThought,
          mood,
          tags: [],
          linkedItemIds: [],
          isFavorited: false,
          isPinned: false,
          isArchived: false,
          isPublic: false,
          createdAt: timestamp.getTime(),
          updatedAt: timestamp.getTime(),
        };
        globalThis.localStorage.setItem(
          "muse_journal_v2",
          JSON.stringify([record, ...readDemoArray("muse_journal_v2")]),
        );
        const mapped = toDemoJournalEntry(record, "demo-user");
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
        const result = await response.json() as { entry: unknown };
        const mapped = toDemoJournalEntry(result.entry, "");
        if (!mapped) throw new Error("The saved journal entry is invalid.");
        setEntries((current) => [mapped, ...current]);
      }
      setThought("");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : String(saveError));
    }
  };

  const updateEntry = async (
    entry: MuseJournalEntry,
    patch: Partial<MuseJournalEntry>,
  ) => {
    const next = { ...entry, ...patch };
    if (isDemo) {
      const records = readDemoArray("muse_journal_v2");
      const updated = records.map((record) =>
        typeof record === "object" && record !== null &&
          "id" in record && record.id === entry.id
          ? { ...record, ...demoEntryRecord(next) }
          : record
      );
      globalThis.localStorage.setItem("muse_journal_v2", JSON.stringify(updated));
      setEntries((current) => current.map((item) =>
        item.id === entry.id ? next : item
      ).filter((item) => !item.isArchived));
      return;
    }
    const response = await fetch(`/api/journal/${encodeURIComponent(entry.id)}`, {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        isFavorited: next.isFavorited,
        isPinned: next.isPinned,
        isArchived: next.isArchived,
      }),
    });
    if (!response.ok) throw new Error(await response.text() || "Unable to update journal entry.");
    setEntries((current) => current.map((item) =>
      item.id === entry.id ? next : item
    ).filter((item) => !item.isArchived));
  };

  return (
    <main className="min-h-screen bg-[#0a0a0a] px-5 pb-32 pt-10 text-white md:px-10">
      <div className="mx-auto max-w-6xl">
        <a href="/dashboard" className="text-xs uppercase tracking-widest text-gray-500">← Muse</a>
        <section className="mt-8 overflow-hidden rounded-[3rem] border border-white/5 bg-[#0d0d0d] p-8 shadow-2xl md:p-12">
          <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.3em] text-violet-400">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-400" />
            Contemplation Layer
          </div>
          <h1 className="mt-7 text-5xl font-bold tracking-tight md:text-7xl">
            Quiet Your <span className="font-serif italic text-gray-500">Mental Noise.</span>
          </h1>
          <p className="mt-8 max-w-2xl border-l-4 border-violet-500/20 pl-6 font-serif text-lg italic leading-relaxed text-gray-500 md:text-xl">
            Your Journal is the sanctuary for raw thought. This is where patterns
            from your collection are tested against your intuition before they
            become creation.
          </p>
          <form onSubmit={createEntry} className="mt-10">
            <textarea value={thought} onChange={(event) => setThought(event.currentTarget.value)} required rows={5} placeholder="Begin with the signal..." className="w-full resize-none bg-transparent font-serif text-xl leading-relaxed text-white outline-none placeholder:text-gray-700" />
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-white/5 pt-5">
              <select value={mood} onChange={(event) => setMood(event.currentTarget.value)} className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs uppercase tracking-widest text-gray-300">
                {moods.map((value) => <option key={value} value={value} className="bg-[#111]">{value}</option>)}
              </select>
              <button type="submit" className="flex items-center gap-2 rounded-full bg-white px-10 py-5 text-[11px] font-bold uppercase tracking-[0.2em] text-black transition-all hover:-translate-y-1 hover:shadow-[0_0_40px_rgba(255,255,255,0.2)]"><Plus size={18} />New Journal Entry</button>
            </div>
          </form>
        </section>

        <div className="mt-8 grid gap-3 rounded-3xl border border-white/5 bg-white/[0.02] p-4 md:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
          <label className="flex items-center gap-3 rounded-2xl border border-white/5 px-4">
            <Search size={15} className="text-gray-500" />
            <input value={search} onChange={(event) => setSearch(event.currentTarget.value)} placeholder="Search reflections..." className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-gray-600" />
          </label>
          <select value={moodFilter} onChange={(event) => setMoodFilter(event.currentTarget.value)} className="rounded-2xl border border-white/5 bg-transparent px-4 text-xs uppercase text-gray-400"><option value="all" className="bg-[#111]">All moods</option>{moods.map((value) => <option key={value} value={value} className="bg-[#111]">{value}</option>)}</select>
          <select value={visibilityFilter} onChange={(event) => setVisibilityFilter(event.currentTarget.value)} className="rounded-2xl border border-white/5 bg-transparent px-4 text-xs uppercase text-gray-400"><option value="all" className="bg-[#111]">All visibility</option><option value="private" className="bg-[#111]">Private</option><option value="public" className="bg-[#111]">Public</option></select>
          <button type="button" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly((value) => !value)} className={`flex h-12 items-center gap-2 rounded-2xl border px-4 text-xs uppercase ${favoritesOnly ? "border-amber-400/30 bg-amber-400/10 text-amber-300" : "border-white/5 text-gray-400"}`}><Heart size={14} />Favorites</button>
        </div>

        {error && <p role="alert" className="mt-6 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {filteredEntries.map((entry) => (
            <article key={entry.id} className="group rounded-[2rem] border border-white/5 bg-[#0d0d0d] p-6 transition hover:border-violet-500/30">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-widest text-violet-400">{entry.mood ?? "reflective"} · {entry.isPublic ? "Public" : "Private"}</span>
                <div className="flex gap-2">
                  <button type="button" aria-label={entry.isFavorited ? "Remove favorite" : "Favorite"} onClick={() => void updateEntry(entry, { isFavorited: !entry.isFavorited }).catch((updateError) => setError(updateError instanceof Error ? updateError.message : String(updateError)))} className={entry.isFavorited ? "text-amber-300" : "text-gray-600"}><Heart size={16} fill={entry.isFavorited ? "currentColor" : "none"} /></button>
                  <button type="button" aria-label={entry.isPinned ? "Unpin" : "Pin"} onClick={() => void updateEntry(entry, { isPinned: !entry.isPinned }).catch((updateError) => setError(updateError instanceof Error ? updateError.message : String(updateError)))} className={entry.isPinned ? "text-cyan-300" : "text-gray-600"}><Star size={16} fill={entry.isPinned ? "currentColor" : "none"} /></button>
                  <button type="button" aria-label="Archive" onClick={() => void updateEntry(entry, { isArchived: true }).catch((updateError) => setError(updateError instanceof Error ? updateError.message : String(updateError)))} className="text-gray-600 hover:text-gray-300"><Archive size={16} /></button>
                </div>
              </div>
              <a href={`/journal/${encodeURIComponent(entry.id)}`} className="block">
                <p className="mt-5 line-clamp-5 font-serif text-lg leading-relaxed text-gray-200">{entry.rawThought}</p>
                <div className="mt-6 flex items-center justify-between text-[10px] uppercase tracking-widest text-gray-600"><span>{entry.tags.join(" · ") || "No tags"}</span><span className="flex items-center gap-2">Open <BookOpen size={13} /></span></div>
              </a>
            </article>
          ))}
          {!error && filteredEntries.length === 0 && (
            <div className="col-span-full rounded-[2rem] border border-dashed border-white/10 px-6 py-16 text-center">
              <p className="font-serif text-lg italic text-gray-400">The page is quiet. Capture a thought or adjust the filters.</p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
