import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Archive, Heart, Save, Star, Trash2 } from "lucide-react";
import type { MuseJournalEntry } from "../server/journal";
import { readDemoArray, toDemoJournalEntry } from "../utils/demo-storage";

export const Route = createFileRoute("/journal/$id")({ component: JournalDetail });

const moods = ["reflective", "grounded", "charged", "anxious", "custom"];

function JournalDetail() {
  const { id } = Route.useParams();
  const [entry, setEntry] = useState<MuseJournalEntry | null>(null);
  const [body, setBody] = useState("");
  const [mood, setMood] = useState("reflective");
  const [tags, setTags] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [isFavorited, setIsFavorited] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [isDemo, setIsDemo] = useState(false);
  const [saved, setSaved] = useState(true);
  const [error, setError] = useState("");
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
            .map((item) => toDemoJournalEntry(item, "demo-user"))
            .find((item) => item?.id === id) ?? null;
          if (!active) return;
          setIsDemo(true);
          if (!local) {
            setError("Journal entry not found in this browser.");
            return;
          }
          setEntry(local);
          setBody(local.rawThought);
          setMood(local.mood ?? "reflective");
          setTags(local.tags.join(", "));
          setIsPublic(local.isPublic);
          setIsFavorited(local.isFavorited);
          setIsPinned(local.isPinned);
          return;
        }
        const response = await fetch(`/api/journal/${encodeURIComponent(id)}`, { credentials: "same-origin" });
        if (!response.ok) throw new Error(await response.text() || "Unable to load journal entry.");
        const remote = toDemoJournalEntry(await response.json(), "");
        if (!remote) throw new Error("The journal entry response is invalid.");
        if (!active) return;
        setEntry(remote);
        setBody(remote.rawThought);
        setMood(remote.mood ?? "reflective");
        setTags(remote.tags.join(", "));
        setIsPublic(remote.isPublic);
        setIsFavorited(remote.isFavorited);
        setIsPinned(remote.isPinned);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : String(loadError));
      }
    })();
    return () => { active = false; };
  }, [id]);

  useEffect(() => {
    if (!entry) return;
    setSaved(false);
    if (saveTimer.current) globalThis.clearTimeout(saveTimer.current);
    saveTimer.current = globalThis.setTimeout(() => {
      void save(false);
    }, 800);
    return () => {
      if (saveTimer.current) globalThis.clearTimeout(saveTimer.current);
    };
  }, [body, mood, tags, isPublic, isFavorited, isPinned]);

  const save = async (notify = true) => {
    if (!entry) return;
    const parsedTags = tags.split(",").map((tag) => tag.trim().replace(/^#/, "")).filter(Boolean);
    const next: MuseJournalEntry = {
      ...entry,
      rawThought: body,
      mood,
      tags: parsedTags,
      isPublic,
      isFavorited,
      isPinned,
      updatedAt: new Date(),
    };
    try {
      if (isDemo) {
        const records = readDemoArray("muse_journal_v2");
        const updated = records.map((record) =>
          typeof record === "object" && record !== null &&
            "id" in record && record.id === id
            ? {
              ...record,
              id,
              body,
              rawThought: body,
              mood,
              tags: parsedTags,
              isPublic,
              isFavorited,
              isPinned,
              updatedAt: next.updatedAt instanceof Date
                ? next.updatedAt.getTime()
                : Date.now(),
            }
            : record
        );
        globalThis.localStorage.setItem("muse_journal_v2", JSON.stringify(updated));
      } else {
        const response = await fetch(`/api/journal/${encodeURIComponent(id)}`, {
          method: "PUT",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rawThought: body,
            mood,
            tags: parsedTags,
            isPublic,
            isFavorited,
            isPinned,
          }),
        });
        if (!response.ok) throw new Error(await response.text() || "Unable to save journal entry.");
      }
      setEntry(next);
      setSaved(true);
      if (notify) setError("");
    } catch (saveError) {
      setSaved(false);
      setError(saveError instanceof Error ? saveError.message : String(saveError));
    }
  };

  const toggleArchived = async () => {
    if (!entry) return;
    try {
      if (isDemo) {
        const records = readDemoArray("muse_journal_v2").map((record) =>
          typeof record === "object" && record !== null &&
            "id" in record && record.id === id
            ? { ...record, isArchived: true }
            : record
        );
        globalThis.localStorage.setItem("muse_journal_v2", JSON.stringify(records));
      } else {
        const response = await fetch(`/api/journal/${encodeURIComponent(id)}`, {
          method: "PUT",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isArchived: true }),
        });
        if (!response.ok) throw new Error(await response.text() || "Unable to archive journal entry.");
      }
      globalThis.location.href = "/journal";
    } catch (archiveError) {
      setError(archiveError instanceof Error ? archiveError.message : String(archiveError));
    }
  };

  const remove = async () => {
    if (!confirm("Delete this journal entry?")) return;
    try {
      if (isDemo) {
        const remaining = readDemoArray("muse_journal_v2").filter((item) =>
          !(typeof item === "object" && item !== null && "id" in item && item.id === id)
        );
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
    <main className="min-h-screen bg-[#0a0a0a] px-5 pb-32 pt-10 text-white md:px-10">
      <div className="mx-auto max-w-4xl">
        <div className="flex items-center justify-between">
          <a href="/journal" className="text-xs uppercase tracking-widest text-gray-500">← Journal</a>
          <span className={`text-[10px] font-bold uppercase tracking-widest ${saved ? "text-emerald-400" : "text-gray-500"}`}>
            {saved ? "Saved" : "Saving..."}
          </span>
        </div>
        {error && <p role="alert" className="mt-6 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
        {!entry && !error ? <p className="mt-10 text-gray-500">Loading reflection...</p> : null}
        {entry && (
          <article className="mt-8 rounded-[3rem] border border-white/5 bg-[#0d0d0d] p-6 shadow-2xl md:p-12">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button type="button" aria-pressed={isFavorited} onClick={() => setIsFavorited((value) => !value)} className={`rounded-full border p-3 ${isFavorited ? "border-amber-400/30 bg-amber-400/10 text-amber-300" : "border-white/10 text-gray-500"}`}><Heart size={16} fill={isFavorited ? "currentColor" : "none"} /></button>
                <button type="button" aria-pressed={isPinned} onClick={() => setIsPinned((value) => !value)} className={`rounded-full border p-3 ${isPinned ? "border-cyan-400/30 bg-cyan-400/10 text-cyan-300" : "border-white/10 text-gray-500"}`}><Star size={16} fill={isPinned ? "currentColor" : "none"} /></button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select value={mood} onChange={(event) => setMood(event.currentTarget.value)} className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs uppercase text-gray-300">{moods.map((value) => <option key={value} value={value} className="bg-[#111]">{value}</option>)}</select>
                <button type="button" aria-pressed={isPublic} onClick={() => setIsPublic((value) => !value)} className={`rounded-full border px-4 py-2 text-xs uppercase ${isPublic ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" : "border-white/10 text-gray-400"}`}>{isPublic ? "Public" : "Private"}</button>
              </div>
            </div>
            <textarea value={body} onChange={(event) => setBody(event.currentTarget.value)} aria-label="Journal reflection" rows={16} className="mt-10 w-full resize-y bg-transparent font-serif text-2xl leading-relaxed text-gray-100 outline-none placeholder:text-gray-700 md:text-3xl" />
            <label className="mt-6 block text-[10px] font-bold uppercase tracking-widest text-gray-600">Tags
              <input value={tags} onChange={(event) => setTags(event.currentTarget.value)} placeholder="identity, systems, silence" className="mt-3 w-full rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm normal-case tracking-normal text-gray-300 outline-none focus:border-violet-500/40" />
            </label>
            <div className="mt-10 flex flex-wrap justify-between gap-3 border-t border-white/5 pt-6">
              <button type="button" onClick={() => void save(true)} className="flex items-center gap-2 rounded-full bg-white px-5 py-3 text-xs font-bold uppercase text-black"><Save size={14} />Save now</button>
              <div className="flex gap-2">
                <button type="button" onClick={() => void toggleArchived()} className="flex items-center gap-2 rounded-full border border-white/10 px-5 py-3 text-xs uppercase text-gray-400 hover:text-white"><Archive size={14} />Archive</button>
                <button type="button" onClick={() => void remove()} className="flex items-center gap-2 rounded-full border border-red-400/30 px-5 py-3 text-xs uppercase text-red-300"><Trash2 size={14} />Delete</button>
              </div>
            </div>
          </article>
        )}
      </div>
    </main>
  );
}
