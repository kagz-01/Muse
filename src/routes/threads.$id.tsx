import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Archive, Heart, Lock, Save, Star, Trash2 } from "lucide-react";
import type { MuseThread } from "../server/threads";
import { readDemoArray, toDemoThread } from "../utils/demo-storage";

export const Route = createFileRoute("/threads/$id")({ component: ThreadDetail });

const moods = ["focus", "zen", "chaos", "energetic", "melancholy", "dreamy", "noir", "warm", "electric", "minimal", "cosmic", "storm"];

function ThreadDetail() {
  const { id } = Route.useParams();
  const [thread, setThread] = useState<MuseThread | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [thesis, setThesis] = useState("");
  const [mood, setMood] = useState("focus");
  const [isPublic, setIsPublic] = useState(false);
  const [isVault, setIsVault] = useState(false);
  const [isFavorited, setIsFavorited] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [isDemo, setIsDemo] = useState(false);
  const [activeTab, setActiveTab] = useState<"synthesis" | "artifacts">("synthesis");
  const [saved, setSaved] = useState(true);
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
        const session = await sessionResponse.json() as { isDemo?: boolean };
        let loaded: MuseThread | null = null;
        if (session.isDemo) {
          loaded = readDemoArray("muse_threads_v2")
            .map(toDemoThread)
            .find((item) => item?.id === id) ?? null;
          if (active) setIsDemo(true);
        } else {
          const response = await fetch(`/api/threads/${encodeURIComponent(id)}`, { credentials: "same-origin" });
          if (!response.ok) throw new Error(await response.text() || "Unable to load thread.");
          loaded = toDemoThread(await response.json());
        }
        if (!active) return;
        if (!loaded) {
          setError("Thread not found.");
          return;
        }
        setThread(loaded);
        setTitle(loaded.title);
        setDescription(loaded.description);
        setThesis(loaded.thesis ?? "");
        setMood(loaded.mood);
        setIsPublic(loaded.isPublic);
        setIsVault(loaded.isVault);
        setIsFavorited(loaded.isFavorited);
        setIsPinned(loaded.isPinned);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : String(loadError));
      }
    })();
    return () => { active = false; };
  }, [id]);

  const save = async (notify = true) => {
    if (!thread) return;
    setSaved(false);
    const next: MuseThread = {
      ...thread,
      title,
      description,
      thesis: thesis || null,
      mood,
      isPublic,
      isVault,
      isFavorited,
      isPinned,
      updatedAt: new Date(),
    };
    try {
      if (isDemo) {
        const records = readDemoArray("muse_threads_v2");
        const updated = records.map((record) =>
          typeof record === "object" && record !== null &&
            "id" in record && record.id === id
            ? { ...record, title, description, thesis: thesis || null, mood, isPublic, isVault, isFavorited, isPinned }
            : record
        );
        globalThis.localStorage.setItem("muse_threads_v2", JSON.stringify(updated));
      } else {
        const response = await fetch(`/api/threads/${encodeURIComponent(id)}`, {
          method: "PUT",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title, description, thesis: thesis || null, mood, isPublic, isVault, isFavorited, isPinned }),
        });
        if (!response.ok) throw new Error(await response.text() || "Unable to save thread.");
      }
      setThread(next);
      setSaved(true);
      if (notify) setError("");
    } catch (saveError) {
      setSaved(false);
      setError(saveError instanceof Error ? saveError.message : String(saveError));
    }
  };

  useEffect(() => {
    if (!thread) return;
    setSaved(false);
    const timer = globalThis.setTimeout(() => void save(false), 900);
    return () => globalThis.clearTimeout(timer);
  }, [title, description, thesis, mood, isPublic, isVault, isFavorited, isPinned]);

  const toggleArchive = async () => {
    if (!thread) return;
    try {
      if (isDemo) {
        const records = readDemoArray("muse_threads_v2").map((record) =>
          typeof record === "object" && record !== null &&
            "id" in record && record.id === id
            ? { ...record, isArchived: true }
            : record
        );
        globalThis.localStorage.setItem("muse_threads_v2", JSON.stringify(records));
      } else {
        const response = await fetch(`/api/threads/${encodeURIComponent(id)}`, {
          method: "PUT",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isArchived: true }),
        });
        if (!response.ok) throw new Error(await response.text() || "Unable to archive thread.");
      }
      globalThis.location.href = "/threads";
    } catch (archiveError) {
      setError(archiveError instanceof Error ? archiveError.message : String(archiveError));
    }
  };

  const remove = async () => {
    if (!confirm("Delete this thread?")) return;
    try {
      if (isDemo) {
        const remaining = readDemoArray("muse_threads_v2").filter((item) =>
          !(typeof item === "object" && item !== null && "id" in item && item.id === id)
        );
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
    <main className="relative min-h-screen overflow-hidden bg-[#0a0a0a] px-5 pb-32 pt-8 text-white md:px-10">
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-br from-indigo-500/10 via-transparent to-violet-500/10 blur-3xl" />
      <div className="relative mx-auto max-w-5xl">
        <div className="flex items-center justify-between">
          <a href="/threads" className="rounded-full border border-white/10 bg-black/40 px-4 py-2 text-xs uppercase tracking-widest text-gray-400">← Threads</a>
          <span className={`text-[10px] font-bold uppercase tracking-widest ${saved ? "text-emerald-400" : "text-gray-500"}`}>{saved ? "Saved" : "Saving..."}</span>
        </div>
        {error && <p role="alert" className="mt-6 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
        {!thread && !error ? <p className="mt-10 text-gray-500">Loading thread...</p> : null}
        {thread && (
          <>
            <header className="mt-8 rounded-[3rem] border border-white/10 bg-white/[0.02] p-7 md:p-10">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button type="button" aria-pressed={isFavorited} onClick={() => setIsFavorited((value) => !value)} className={`rounded-full border p-3 ${isFavorited ? "border-amber-400/30 bg-amber-400/10 text-amber-300" : "border-white/10 text-gray-500"}`}><Heart size={16} fill={isFavorited ? "currentColor" : "none"} /></button>
                  <button type="button" aria-pressed={isPinned} onClick={() => setIsPinned((value) => !value)} className={`rounded-full border p-3 ${isPinned ? "border-cyan-400/30 bg-cyan-400/10 text-cyan-300" : "border-white/10 text-gray-500"}`}><Star size={16} fill={isPinned ? "currentColor" : "none"} /></button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <select value={mood} onChange={(event) => setMood(event.currentTarget.value)} className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs uppercase text-gray-300">{moods.map((value) => <option key={value} value={value} className="bg-[#111]">{value}</option>)}</select>
                  <button type="button" aria-pressed={isPublic} onClick={() => setIsPublic((value) => !value)} className={`rounded-full border px-4 py-2 text-xs uppercase ${isPublic ? "border-emerald-400/30 text-emerald-300" : "border-white/10 text-gray-400"}`}>{isPublic ? "Public" : "Private"}</button>
                  <button type="button" aria-pressed={isVault} onClick={() => setIsVault((value) => !value)} className={`flex items-center gap-2 rounded-full border px-4 py-2 text-xs uppercase ${isVault ? "border-amber-400/30 text-amber-300" : "border-white/10 text-gray-400"}`}><Lock size={12} />Vault</button>
                </div>
              </div>
              <input value={title} onChange={(event) => setTitle(event.currentTarget.value)} aria-label="Thread title" className="mt-8 w-full bg-transparent text-4xl font-bold tracking-tight outline-none md:text-6xl" />
              <textarea value={thesis} onChange={(event) => setThesis(event.currentTarget.value)} aria-label="Thread thesis" rows={2} placeholder="Add a thesis..." className="mt-6 w-full resize-none bg-transparent font-serif text-xl italic leading-relaxed text-gray-300 outline-none" />
              <textarea value={description} onChange={(event) => setDescription(event.currentTarget.value)} aria-label="Thread description" rows={4} placeholder="Describe the synthesis..." className="mt-4 w-full resize-none bg-transparent text-base leading-relaxed text-gray-400 outline-none" />
            </header>

            <div className="mt-6 flex gap-2 border-b border-white/5">
              <button type="button" onClick={() => setActiveTab("synthesis")} className={`border-b-2 px-5 py-4 text-[10px] font-bold uppercase tracking-widest ${activeTab === "synthesis" ? "border-canvas-primary text-white" : "border-transparent text-gray-500"}`}>Synthesis</button>
              <button type="button" onClick={() => setActiveTab("artifacts")} className={`border-b-2 px-5 py-4 text-[10px] font-bold uppercase tracking-widest ${activeTab === "artifacts" ? "border-canvas-primary text-white" : "border-transparent text-gray-500"}`}>Artifacts ({thread.itemIds.length})</button>
            </div>
            {activeTab === "synthesis"
              ? <section className="mt-6 rounded-[2.5rem] border border-white/5 bg-[#0d0d0d] p-8"><p className="text-[10px] font-bold uppercase tracking-widest text-canvas-primary">Synthesis Score · {thread.synthesisScore}%</p><p className="mt-6 font-serif text-2xl italic leading-relaxed text-gray-300">{thread.synthesis && typeof thread.synthesis === "object" ? JSON.stringify(thread.synthesis) : thesis || "A new synthesis is waiting for its first resolved pattern."}</p></section>
              : <section className="mt-6 grid gap-3">{thread.itemIds.length ? thread.itemIds.map((itemId) => <div key={itemId} className="rounded-2xl border border-white/5 bg-[#0d0d0d] px-5 py-4 text-sm text-gray-400">{itemId}</div>) : <p className="rounded-2xl border border-dashed border-white/10 px-6 py-10 text-center text-gray-500">No artifacts are linked to this thread.</p>}</section>}

            <div className="mt-8 flex flex-wrap justify-between gap-3">
              <button type="button" onClick={() => void save(true)} className="flex items-center gap-2 rounded-full bg-white px-5 py-3 text-xs font-bold uppercase text-black"><Save size={14} />Save now</button>
              <div className="flex gap-2">
                <button type="button" onClick={() => void toggleArchive()} className="flex items-center gap-2 rounded-full border border-white/10 px-5 py-3 text-xs uppercase text-gray-400"><Archive size={14} />Archive</button>
                <button type="button" onClick={() => void remove()} className="flex items-center gap-2 rounded-full border border-red-400/30 px-5 py-3 text-xs uppercase text-red-300"><Trash2 size={14} />Delete</button>
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
