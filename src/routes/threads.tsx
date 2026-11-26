import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Archive, Heart, Lock, Plus, Search, Star } from "lucide-react";
import type { MuseThread } from "../server/threads";
import { readDemoArray, toDemoThread } from "../utils/demo-storage";

export const Route = createFileRoute("/threads")({ component: ThreadsPage });

const moods = ["focus", "zen", "chaos", "energetic", "melancholy", "dreamy", "noir", "warm", "electric", "minimal", "cosmic", "storm"];

function ThreadsPage() {
  const [threads, setThreads] = useState<MuseThread[]>([]);
  const [search, setSearch] = useState("");
  const [mood, setMood] = useState("all");
  const [visibility, setVisibility] = useState("all");
  const [isDemo, setIsDemo] = useState(false);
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
        const session = await sessionResponse.json() as { isDemo?: boolean };
        const apiThreads = await threadsResponse.json() as unknown[];
        if (!Array.isArray(apiThreads)) throw new Error("The thread list is invalid.");
        const mapped = apiThreads.map(toDemoThread);
        if (mapped.some((thread) => thread === null)) throw new Error("The thread list contains an invalid entry.");
        let local: MuseThread[] = [];
        if (session.isDemo) {
          local = readDemoArray("muse_threads_v2")
            .map(toDemoThread)
            .filter((thread): thread is MuseThread => thread !== null);
        }
        const merged = [
          ...local,
          ...mapped.filter((thread): thread is MuseThread =>
            thread !== null && !local.some((item) => item.id === thread.id)
          ),
        ].filter((thread) => !thread.isArchived);
        if (active) {
          setIsDemo(Boolean(session.isDemo));
          setThreads(merged);
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : String(loadError));
      }
    })();
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return threads.filter((thread) => {
      if (mood !== "all" && thread.mood !== mood) return false;
      if (visibility === "public" && !thread.isPublic) return false;
      if (visibility === "private" && thread.isPublic) return false;
      if (visibility === "vault" && !thread.isVault) return false;
      if (query && !`${thread.title} ${thread.description} ${thread.thesis ?? ""}`.toLowerCase().includes(query)) return false;
      return true;
    });
  }, [mood, search, threads, visibility]);

  const stats = useMemo(() => ({
    active: threads.length,
    rooms: new Set(threads.map((thread) => thread.roomId).filter(Boolean)).size,
    signals: threads.reduce((sum, thread) => sum + thread.itemIds.length, 0),
  }), [threads]);

  const updateThread = async (thread: MuseThread, patch: Partial<MuseThread>) => {
    const next = { ...thread, ...patch };
    try {
      if (isDemo) {
        const records = readDemoArray("muse_threads_v2");
        const updated = records.map((record) =>
          typeof record === "object" && record !== null &&
            "id" in record && record.id === thread.id
            ? { ...record, ...patch }
            : record
        );
        globalThis.localStorage.setItem("muse_threads_v2", JSON.stringify(updated));
      } else {
        const response = await fetch(`/api/threads/${encodeURIComponent(thread.id)}`, {
          method: "PUT",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        if (!response.ok) throw new Error(await response.text() || "Unable to update thread.");
      }
      setThreads((current) => current.map((item) =>
        item.id === thread.id ? next : item
      ).filter((item) => !item.isArchived));
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : String(updateError));
    }
  };

  return (
    <main className="min-h-screen bg-[#0a0a0a] px-5 pb-32 pt-10 text-white md:px-10">
      <div className="mx-auto max-w-6xl">
        <a href="/dashboard" className="text-xs uppercase tracking-widest text-gray-500">← Muse</a>
        <section className="mt-8 overflow-hidden rounded-[3rem] border border-white/10 bg-white/[0.02] p-8 shadow-2xl md:p-12">
          <div className="relative z-10 flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-3xl">
              <p className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.3em] text-canvas-primary"><span className="h-2 w-2 animate-pulse rounded-full bg-canvas-primary" />Synthesis Layer</p>
              <h1 className="mt-7 text-5xl font-bold leading-[1.05] tracking-tight md:text-7xl">Thread Engine</h1>
              <p className="mt-6 max-w-3xl border-l-2 border-white/10 pl-8 font-serif text-lg italic leading-relaxed text-gray-400 md:text-xl">
                Where diverse signals from your rooms converge into living
                documents of Collective Synthesis.
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-3">
              <a href="/create" className="flex items-center justify-center gap-3 rounded-2xl bg-white px-8 py-5 text-[11px] font-bold uppercase tracking-[0.2em] text-black shadow-xl transition hover:-translate-y-1"><Plus size={18} />New Synthesis</a>
              <button type="button" onClick={() => globalThis.location.assign("/connections")} className="rounded-2xl border border-white/20 px-8 py-4 text-[10px] font-bold uppercase tracking-[0.2em] text-white transition hover:bg-white/10">Parallel Synthesis</button>
            </div>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            {[["Active Syntheses", stats.active], ["Connected Rooms", stats.rooms], ["Linked Signals", stats.signals]].map(([label, value]) => (
              <div key={String(label)} className="rounded-2xl border border-white/10 bg-white/5 p-5"><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-500">{label}</p><p className="mt-3 text-4xl font-bold tracking-tight">{value}</p></div>
            ))}
          </div>
        </section>

        <div className="mt-8 grid gap-3 rounded-3xl border border-white/5 bg-white/[0.02] p-4 md:grid-cols-[minmax(0,1fr)_auto_auto]">
          <label className="flex items-center gap-3 rounded-2xl border border-white/5 px-4"><Search size={15} className="text-gray-500" /><input value={search} onChange={(event) => setSearch(event.currentTarget.value)} placeholder="Search threads..." className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-gray-600" /></label>
          <select value={mood} onChange={(event) => setMood(event.currentTarget.value)} className="rounded-2xl border border-white/5 bg-transparent px-4 text-xs uppercase text-gray-400"><option value="all" className="bg-[#111]">All moods</option>{moods.map((value) => <option key={value} value={value} className="bg-[#111]">{value}</option>)}</select>
          <select value={visibility} onChange={(event) => setVisibility(event.currentTarget.value)} className="rounded-2xl border border-white/5 bg-transparent px-4 text-xs uppercase text-gray-400"><option value="all" className="bg-[#111]">All visibility</option><option value="private" className="bg-[#111]">Private</option><option value="public" className="bg-[#111]">Public</option><option value="vault" className="bg-[#111]">Vault</option></select>
        </div>

        {error && <p role="alert" className="mt-6 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {filtered.map((thread) => (
            <article key={thread.id} className="group rounded-[2rem] border border-white/5 bg-[#0d0d0d] p-6 transition hover:border-canvas-primary/30">
              <div className="flex items-start justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2 text-[9px] font-bold uppercase tracking-widest text-gray-500">
                  <span className="text-canvas-primary">{thread.mood}</span>
                  {thread.format && <span>{thread.format}</span>}
                  {thread.isVault && <span className="flex items-center gap-1 text-amber-300"><Lock size={10} />Vault</span>}
                  {!thread.isPublic && !thread.isVault && <span>Private</span>}
                  {thread.isPublic && <span className="text-emerald-300">Public</span>}
                </div>
                <div className="flex gap-2">
                  <button type="button" aria-label={thread.isFavorited ? "Remove favorite" : "Favorite"} onClick={() => void updateThread(thread, { isFavorited: !thread.isFavorited })} className={thread.isFavorited ? "text-amber-300" : "text-gray-600"}><Heart size={16} fill={thread.isFavorited ? "currentColor" : "none"} /></button>
                  <button type="button" aria-label={thread.isPinned ? "Unpin" : "Pin"} onClick={() => void updateThread(thread, { isPinned: !thread.isPinned })} className={thread.isPinned ? "text-cyan-300" : "text-gray-600"}><Star size={16} fill={thread.isPinned ? "currentColor" : "none"} /></button>
                  <button type="button" aria-label="Archive" onClick={() => void updateThread(thread, { isArchived: true })} className="text-gray-600 hover:text-gray-300"><Archive size={16} /></button>
                </div>
              </div>
              <a href={`/threads/${encodeURIComponent(thread.id)}`} className="block">
                <h2 className="mt-5 text-2xl font-bold tracking-tight group-hover:text-canvas-primary">{thread.title}</h2>
                {thread.thesis && <p className="mt-3 font-serif text-lg italic text-gray-400">{thread.thesis}</p>}
                <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-gray-500">{thread.description}</p>
                <div className="mt-6 flex items-center justify-between border-t border-white/5 pt-5 text-[9px] font-bold uppercase tracking-widest text-gray-600"><span>{thread.itemIds.length} signals</span><span>{thread.synthesisScore}% resonance</span></div>
              </a>
            </article>
          ))}
          {!error && filtered.length === 0 && <div className="col-span-full rounded-[2rem] border border-dashed border-white/10 px-6 py-16 text-center font-serif text-lg italic text-gray-400">No threads match this signal. Start one from the Create Hub.</div>}
        </div>
      </div>
    </main>
  );
}
