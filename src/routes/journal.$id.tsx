import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Archive,
  ArrowLeft,
  ArrowUp,
  BrainCircuit,
  Cpu,
  Download,
  Globe,
  Hash,
  Heart,
  Lock,
  Pin,
  Radar,
  Save,
  Sparkles,
  Star,
  Trash2,
  User,
  X,
} from "lucide-react";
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
  const [currentInput, setCurrentInput] = useState("");
  const [isAiTyping, setIsAiTyping] = useState(false);
  const [aiResponses, setAiResponses] = useState<Record<number, string>>({});
  const [showTagInput, setShowTagInput] = useState(false);
  const [newTagText, setNewTagText] = useState("");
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

  const commitThought = async () => {
    const thought = currentInput.trim();
    if (!thought || isAiTyping) return;
    const nextBody = body.trim() ? `${body.trim()}\n\n${thought}` : thought;
    setBody(nextBody);
    setCurrentInput("");
    setIsAiTyping(true);
    const blockIndex = nextBody.split("\n\n").filter((block) => block.trim()).length - 1;
    try {
      const response = await fetch("/api/ai/socratic", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userName: "Traveler",
          recentText: thought,
          contextItems: [],
        }),
      });
      if (!response.ok) throw new Error("Socratic request failed.");
      const payload = await response.json() as { question?: string };
      setAiResponses((current) => ({
        ...current,
        [blockIndex]: payload.question?.trim() ||
          "What is the underlying fear or desire driving this thought?",
      }));
    } catch (analysisError) {
      console.error("Unable to generate a Socratic question.", analysisError);
      setAiResponses((current) => ({
        ...current,
        [blockIndex]: "What is the underlying fear or desire driving this thought?",
      }));
    } finally {
      setIsAiTyping(false);
    }
  };

  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden bg-[#0a0a0a] text-white">
      {error && (
        <p role="alert" className="fixed left-1/2 top-20 z-[80] -translate-x-1/2 rounded-xl border border-red-500/20 bg-black/90 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      )}
      {!entry && !error && <p className="m-auto text-gray-500">Loading reflection...</p>}
      {entry && (
        <>
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/5 bg-[#0a0a0a]/80 px-6 py-4 shadow-2xl backdrop-blur-2xl md:px-10">
            <div className="flex items-center gap-4">
              <a href="/journal" aria-label="Back to Journal" className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 text-gray-400 hover:bg-white/5 hover:text-white">
                <ArrowLeft size={18} />
              </a>
              <div className="flex flex-col">
                <span className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-gray-500"><Cpu size={10} /> Active Session</span>
                <span className="font-serif text-sm italic text-white/80">
                  {entry.createdAt ? new Date(entry.createdAt).toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" }) : "Current Session"}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button type="button" aria-pressed={isPublic} onClick={() => setIsPublic((value) => !value)} className={`flex h-10 w-10 items-center justify-center rounded-full border ${isPublic ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-500" : "border-white/10 text-gray-600 hover:text-white"}`}>
                {isPublic ? <Globe size={16} /> : <Lock size={16} />}
              </button>
              <button type="button" onClick={() => void save(true)} aria-label="Save journal entry" className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 text-gray-600 hover:text-white"><Save size={16} /></button>
              <button type="button" onClick={() => globalThis.print()} aria-label="Download journal entry" className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 text-gray-600 hover:text-white"><Download size={16} /></button>
              <span className={`text-[9px] font-bold uppercase tracking-widest ${saved ? "text-emerald-500/80" : "text-amber-500/80"}`}>
                {saved ? "Synced" : "Syncing"}
              </span>
            </div>
          </header>

          <main className="relative z-10 mx-auto flex w-full max-w-[1400px] flex-1">
            <div className="relative flex min-h-[calc(100vh-80px)] flex-1 flex-col border-r border-white/5">
              <div className="flex-1 space-y-12 overflow-y-auto px-6 py-10 pb-48 md:px-12">
                <div className="flex gap-4">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-indigo-500/20 bg-indigo-500/10"><Cpu size={14} className="text-indigo-400" /></div>
                  <div className="flex flex-col gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-400">Synthesis Engine</span>
                    <p className="font-serif text-lg italic leading-relaxed text-gray-300">The session is open. What's on your mind today? Let's break it down.</p>
                  </div>
                </div>
                {body.split("\n\n").filter((block) => block.trim()).map((block, index) => (
                  <div key={`${index}-${block.slice(0, 20)}`} className="space-y-8">
                    <div className="flex flex-row-reverse gap-4">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-emerald-500/20 bg-emerald-500/10"><User size={14} className="text-emerald-400" /></div>
                      <div className="flex max-w-[85%] flex-col items-end gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">You</span>
                        <div className="rounded-2xl rounded-tr-sm border border-white/5 bg-white/[0.03] px-6 py-4 shadow-xl">
                          <p className="whitespace-pre-wrap font-serif text-lg leading-[1.8] text-white">{block}</p>
                        </div>
                      </div>
                    </div>
                    {aiResponses[index] && (
                      <div className="flex gap-4">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-indigo-500/20 bg-indigo-500/10"><Cpu size={14} className="text-indigo-400" /></div>
                        <div className="flex flex-col gap-2">
                          <span className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-indigo-400">Synthesis Engine <Sparkles size={10} /></span>
                          <div className="relative max-w-[85%] overflow-hidden rounded-2xl rounded-tl-sm border border-indigo-500/10 bg-indigo-500/[0.02] px-6 py-4 shadow-xl">
                            <div className="absolute bottom-0 left-0 top-0 w-1 bg-gradient-to-b from-indigo-500/50 to-transparent" />
                            <p className="font-serif text-lg italic leading-[1.8] text-indigo-100">"{aiResponses[index]}"</p>
                            <div className="mt-4 flex gap-2">
                              <span className="rounded border border-white/5 bg-white/5 px-2 py-1 text-[9px] uppercase tracking-widest text-gray-400">Answer inline</span>
                              <span className="rounded border border-white/5 bg-white/5 px-2 py-1 text-[9px] uppercase tracking-widest text-gray-400">Extract tags</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                {isAiTyping && (
                  <div className="flex gap-4">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-indigo-500/20 bg-indigo-500/10"><Cpu size={14} className="animate-pulse text-indigo-400" /></div>
                    <div className="flex gap-1.5 rounded-2xl border border-indigo-500/10 bg-indigo-500/[0.02] px-4 py-3">
                      {[0, 150, 300].map((delay) => <span key={delay} className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-500/50" style={{ animationDelay: `${delay}ms` }} />)}
                    </div>
                  </div>
                )}
              </div>
              <div className="pointer-events-none absolute bottom-0 left-0 w-full bg-gradient-to-t from-[#0a0a0a] via-[#0a0a0a] to-transparent px-6 pb-6 pt-20 md:px-12">
                <div className="pointer-events-auto flex flex-col rounded-[2rem] border border-white/10 bg-[#111] p-4 shadow-[0_0_50px_rgba(0,0,0,0.5)] focus-within:border-emerald-500/30">
                  {showTagInput && (
                    <div className="mb-3">
                      <input value={newTagText} onChange={(event) => setNewTagText(event.currentTarget.value)} onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          const tag = newTagText.trim().replace(/^#/, "");
                          if (tag) setTags((current) => current ? `${current}, ${tag}` : tag);
                          setNewTagText("");
                          setShowTagInput(false);
                        }
                      }} placeholder="Add a tag and press Enter" className="w-full rounded-2xl border border-white/10 bg-[#0b0b0b] px-3 py-2 text-sm text-white outline-none" />
                    </div>
                  )}
                  <textarea value={currentInput} onChange={(event) => setCurrentInput(event.currentTarget.value)} onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void commitThought(); }
                  }} placeholder="Type your thought. Press Enter to commit, Shift+Enter for new line..." className="max-h-[200px] min-h-[60px] w-full resize-none bg-transparent px-2 font-serif text-lg leading-relaxed text-white outline-none placeholder:text-gray-600" />
                  <div className="mt-2 flex items-center justify-between border-t border-white/5 px-2 pt-2">
                    <button type="button" onClick={() => setShowTagInput((value) => !value)} className="text-gray-500 hover:text-white"><Hash size={16} /></button>
                    <button type="button" onClick={() => void commitThought()} disabled={!currentInput.trim() || isAiTyping} className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 disabled:opacity-30"><ArrowUp size={16} /></button>
                  </div>
                </div>
              </div>
            </div>

            <aside className="hidden w-[350px] shrink-0 space-y-8 border-l border-white/5 bg-[#0a0a0a]/50 p-6 lg:block">
              <div>
                <h3 className="mb-6 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.3em] text-canvas-primary"><BrainCircuit size={14} /> Floating Context</h3>
                <div className="flex flex-col items-center justify-center py-12 text-center opacity-50">
                  <Radar size={32} className="mb-4 animate-[spin_10s_linear_infinite] text-gray-600" />
                  <p className="font-serif text-xs italic text-gray-500">Awaiting semantic resonance...<br />Start typing to surface connections.</p>
                </div>
              </div>
              <div className="border-t border-white/5 pt-8">
                <h3 className="mb-6 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.3em] text-gray-500"><Activity size={14} /> Session Telemetry</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-white/5 bg-white/[0.02] p-4"><p className="mb-1 text-[9px] font-bold uppercase text-gray-500">Words</p><p className="font-mono text-xl">{body.trim().split(/\s+/).filter(Boolean).length}</p></div>
                  <div className="rounded-2xl border border-white/5 bg-white/[0.02] p-4"><p className="mb-1 text-[9px] font-bold uppercase text-gray-500">Blocks</p><p className="font-mono text-xl">{body.split("\n\n").filter((block) => block.trim()).length}</p></div>
                </div>
              </div>
              <div className="border-t border-white/5 pt-8">
                <h3 className="mb-4 text-[10px] font-bold uppercase tracking-[0.3em] text-gray-500">Mood</h3>
                <select value={mood} onChange={(event) => setMood(event.currentTarget.value)} className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-3 text-xs uppercase text-gray-300">{moods.map((option) => <option key={option} value={option} className="bg-[#111]">{option}</option>)}</select>
              </div>
              <div className="border-t border-white/5 pt-8">
                <h3 className="mb-4 text-[10px] font-bold uppercase tracking-[0.3em] text-gray-500">Tags</h3>
                <input value={tags} onChange={(event) => setTags(event.currentTarget.value)} placeholder="identity, systems" className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-3 text-xs text-gray-300 outline-none" />
              </div>
              <div className="flex gap-2 border-t border-white/5 pt-8">
                <button type="button" aria-pressed={isFavorited} onClick={() => setIsFavorited((value) => !value)} className={`flex h-10 w-10 items-center justify-center rounded-full border ${isFavorited ? "border-amber-400/30 text-amber-300" : "border-white/10 text-gray-500"}`}><Star size={16} fill={isFavorited ? "currentColor" : "none"} /></button>
                <button type="button" aria-pressed={isPinned} onClick={() => setIsPinned((value) => !value)} className={`flex h-10 w-10 items-center justify-center rounded-full border ${isPinned ? "border-cyan-400/30 text-cyan-300" : "border-white/10 text-gray-500"}`}><Pin size={16} fill={isPinned ? "currentColor" : "none"} /></button>
                <button type="button" onClick={() => void toggleArchived()} className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 text-gray-500"><Archive size={16} /></button>
                <button type="button" onClick={() => void remove()} className="flex h-10 w-10 items-center justify-center rounded-full border border-red-400/30 text-red-300"><Trash2 size={16} /></button>
              </div>
            </aside>
          </main>
        </>
      )}
    </main>
  );
}
