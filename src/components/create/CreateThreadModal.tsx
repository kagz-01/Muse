import { useEffect, useRef, useState } from "react";
import * as Icons from "lucide-react";
import { readDemoArray } from "../../utils/demo-storage";
import { fetchWithOfflineQueue } from "../../utils/sync-queue";
import { uploadMediaFile } from "../../utils/media-upload";
import EmojiInput from "./EmojiInput";

type RoomOption = { id: string; name: string };

const moods = [
  { id: "focus", label: "Focus", emoji: "🧠", color: "#6366f1" },
  { id: "chaos", label: "Chaos", emoji: "🌪️", color: "#f43f5e" },
  { id: "minimal", label: "Minimal", emoji: "⬜", color: "#9ca3af" },
  { id: "cosmic", label: "Cosmic", emoji: "🌌", color: "#8b5cf6" },
  { id: "noir", label: "Noir", emoji: "🕵️", color: "#475569" },
];

interface ThreadDraft {
  title: string;
  description: string;
  thesis: string;
  mood: string;
  format: string;
  depth: string;
  theme: string;
  isPublic: boolean;
  isVault: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isThreadDraft(value: unknown): value is ThreadDraft {
  return isRecord(value) &&
    typeof value.title === "string" &&
    typeof value.description === "string" &&
    typeof value.thesis === "string" &&
    typeof value.mood === "string" &&
    typeof value.format === "string" &&
    typeof value.depth === "string" &&
    typeof value.theme === "string" &&
    typeof value.isPublic === "boolean" &&
    typeof value.isVault === "boolean";
}

function readThreads(): unknown[] {
  return readDemoArray("muse_threads_v2");
}

export default function CreateThreadModal({
  isDemo,
  rooms,
  onClose,
  onCreated,
}: {
  isDemo: boolean;
  rooms: RoomOption[];
  onClose: () => void;
  onCreated: (threadId: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [thesis, setThesis] = useState("");
  const [mood, setMood] = useState("focus");
  const [format, setFormat] = useState("Essay");
  const [depth, setDepth] = useState("50");
  const [theme, setTheme] = useState("");
  const [coverImage, setCoverImage] = useState("");
  const [roomId, setRoomId] = useState(isDemo ? "" : rooms[0]?.id ?? "");
  const [isPublic, setIsPublic] = useState(false);
  const [isVault, setIsVault] = useState(false);
  const [resumeDraft, setResumeDraft] = useState<ThreadDraft | null>(null);
  const [error, setError] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const draftRef = useRef<ThreadDraft | null>(null);
  const persistDraftRef = useRef<() => void>(() => {});
  const selectedMood = moods.find((option) => option.id === mood);
  const moodColor = selectedMood?.color ?? "#a855f7";

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        persistDraftRef.current();
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    try {
      const rawDraft = globalThis.localStorage.getItem("muse_thread_draft");
      if (rawDraft) {
        const draft: unknown = JSON.parse(rawDraft);
        if (isThreadDraft(draft)) setResumeDraft(draft);
      }
    } catch (draftError) {
      console.error("Unable to read the saved thread draft.", draftError);
      setError("The saved thread draft could not be loaded.");
    }
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const draft: ThreadDraft = {
    title,
    description,
    thesis,
    mood,
    format,
    depth,
    theme,
    isPublic,
    isVault,
  };

  draftRef.current = draft;
  persistDraftRef.current = () => {
    const currentDraft = draftRef.current;
    if (!currentDraft ||
      (!currentDraft.title && !currentDraft.description &&
        !currentDraft.thesis && !currentDraft.theme)) return;
    try {
      globalThis.localStorage.setItem(
        "muse_thread_draft",
        JSON.stringify(currentDraft),
      );
    } catch (draftError) {
      console.error("Unable to save the thread draft.", draftError);
      setError("Unable to save this thread draft in this browser.");
    }
  };

  useEffect(() => {
    if (!title && !description && !thesis && !theme) return;
    const timer = globalThis.setTimeout(() => {
      try {
        globalThis.localStorage.setItem("muse_thread_draft", JSON.stringify(draft));
      } catch (draftError) {
        console.error("Unable to save the thread draft.", draftError);
        setError("Unable to save this thread draft in this browser.");
      }
    }, 400);
    return () => globalThis.clearTimeout(timer);
  }, [title, description, thesis, mood, format, depth, theme, isPublic, isVault]);

  const applyDraft = () => {
    if (!resumeDraft) return;
    setTitle(resumeDraft.title ?? "");
    setDescription(resumeDraft.description ?? "");
    setThesis(resumeDraft.thesis ?? "");
    setMood(resumeDraft.mood ?? "focus");
    setFormat(resumeDraft.format ?? "Essay");
    setDepth(resumeDraft.depth ?? "50");
    setTheme(resumeDraft.theme ?? "");
    setIsPublic(resumeDraft.isPublic === true);
    setIsVault(resumeDraft.isVault === true);
    setResumeDraft(null);
  };

  const readCover = async (file: File) => {
    if (!isDemo) {
      try {
        const uploaded = await uploadMediaFile(file, "thread-cover");
        setCoverImage(uploaded.url);
        setError("");
      } catch (uploadError) {
        setError(
          uploadError instanceof Error
            ? uploadError.message
            : "Unable to upload the selected cover image.",
        );
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setCoverImage(reader.result);
    };
    reader.onerror = () => setError("Unable to read the selected cover image.");
    reader.readAsDataURL(file);
  };

  const create = async () => {
    const threadTitle = title.trim();
    if (!threadTitle) {
      setError("Give your thread a title.");
      return;
    }
    if (!isDemo && !roomId) {
      setError("Create or select a room before starting a thread.");
      return;
    }
    setIsCreating(true);
    setError("");
    const payload = {
      title: threadTitle,
      description: description.trim(),
      thesis: thesis.trim(),
      mood,
      format,
      depth,
      theme: theme.trim(),
      coverImage,
      isPublic,
      isVault,
      itemIds: [],
      sourceRoomIds: [],
      roomId: roomId || null,
    };
    try {
      let id: string;
      if (isDemo) {
        id = `demo-thread-${globalThis.crypto?.randomUUID?.() ?? Date.now()}`;
        const createdAt = new Date().toISOString();
        const newThread = {
          ...payload,
          id,
          updatedAt: createdAt,
          synthesisScore: 60,
          resonanceMetrics: { views: 0, connections: 0 },
          dialogueLayers: [],
          isFavorited: false,
          isPinned: false,
          isArchived: false,
        };
        globalThis.localStorage.setItem(
          "muse_threads_v2",
          JSON.stringify([newThread, ...readThreads()]),
        );
      } else {
        const response = await fetchWithOfflineQueue("/api/threads", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }, "thread");
        if (!response.ok) {
          throw new Error(await response.text() || `Thread creation failed (${response.status}).`);
        }
        const result: unknown = await response.json();
        if (!isRecord(result) || !isRecord(result.thread) ||
          typeof result.thread.id !== "string") {
          throw new Error("Thread creation returned an invalid response.");
        }
        id = result.thread.id;
      }
      globalThis.localStorage.removeItem("muse_thread_draft");
      onCreated(id);
    } catch (createError) {
      console.error("Unable to create thread.", createError);
      setError(
        createError instanceof Error
          ? createError.message
          : "Unable to create thread.",
      );
    } finally {
      setIsCreating(false);
    }
  };

  const inputClass =
    "w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none transition-colors placeholder:text-gray-500 focus:border-canvas-primary/50";

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Start a thread"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          persistDraftRef.current();
          onClose();
        }
      }}
    >
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[2rem] border border-white/10 bg-[#111318] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/10 bg-[#111318]/95 p-6 backdrop-blur">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-violet-300">
              Thematic Thread
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-white">
              Start a Thread
            </h2>
            <p className="mt-1 font-serif text-sm italic text-gray-400">
              Define the thematic idea you want to explore.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              persistDraftRef.current();
              onClose();
            }}
            aria-label="Close thread creation"
          >
            <Icons.X size={20} className="text-gray-400 hover:text-white" />
          </button>
        </div>
        <div className="space-y-6 p-6 md:p-8">
          {resumeDraft && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-500/20 bg-amber-500/10 p-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-amber-300">
                  Unsaved Draft Found
                </p>
                <p className="mt-1 text-xs text-amber-200/70">
                  {resumeDraft.title
                    ? `"${resumeDraft.title}"`
                    : "A thread you started is waiting"}
                </p>
              </div>
              <button type="button" onClick={applyDraft} className="rounded-lg bg-amber-500/20 px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-amber-200">
                Resume
              </button>
              <button
                type="button"
                aria-label="Discard saved thread draft"
                onClick={() => {
                  globalThis.localStorage.removeItem("muse_thread_draft");
                  setResumeDraft(null);
                }}
              >
                <Icons.X size={14} className="text-amber-300/70" />
              </button>
            </div>
          )}

          <label className="block space-y-2 text-xs font-bold uppercase tracking-widest text-gray-400">
            Thread Title *
            <EmojiInput
              onError={(pickerError) => setError(pickerError.message)}
              autoFocus
              value={title}
              onChange={(value) => {
                setTitle(value);
                setError("");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") void create();
              }}
              placeholder="e.g. The Aesthetic of Restraint"
              maxLength={255}
              className={inputClass}
            />
          </label>
          <label className="block space-y-2 text-xs font-bold uppercase tracking-widest text-gray-400">
            Core Thesis
            <EmojiInput
              value={thesis}
              onChange={setThesis}
              placeholder="What core question or idea does this thread explore?"
              multiline
              rows={2}
              className={`${inputClass} resize-none font-serif italic`}
            />
          </label>
          <label className="block space-y-2 text-xs font-bold uppercase tracking-widest text-gray-400">
            Brief Description
            <EmojiInput
              value={description}
              onChange={setDescription}
              placeholder="A short summary of what you're gathering here…"
              multiline
              rows={2}
              className={`${inputClass} resize-none`}
            />
          </label>
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="thread-cover" className="text-xs font-bold uppercase tracking-widest text-gray-400">
                Cover Image
              </label>
              <span className="text-[10px] font-bold uppercase tracking-widest text-gray-500">
                Local or Web URL
              </span>
            </div>
            <div className="mt-2 flex gap-2">
              <input
                id="thread-cover"
                type="file"
                accept="image/*"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  if (file) readCover(file);
                }}
                className="block w-full text-xs text-gray-400 file:mr-3 file:rounded-xl file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-xs file:font-bold file:text-white"
              />
            </div>
            <input
              type="url"
              value={coverImage.startsWith("http") ? coverImage : ""}
              onChange={(event) => setCoverImage(event.currentTarget.value)}
              placeholder="Or paste an image URL from the web..."
              className={`${inputClass} mt-3`}
            />
            {coverImage && (
              <img src={coverImage} alt="Thread cover preview" className="mt-3 h-32 w-full rounded-2xl object-cover" />
            )}
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label htmlFor="thread-format" className="text-xs font-bold uppercase tracking-widest text-gray-400">
                Synthesis Format
              </label>
              <EmojiInput
                id="thread-format"
                value={format}
                onChange={setFormat}
                className={`${inputClass} mt-2`}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                {["Essay", "Manifesto", "Blueprint", "Debate"].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setFormat(preset)}
                    className="rounded bg-white/5 px-2 py-1 text-[10px] font-bold uppercase tracking-widest text-gray-400 hover:bg-white/10 hover:text-white"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="thread-depth" className="flex justify-between text-xs font-bold uppercase tracking-widest text-gray-400">
                <span>Cognitive Depth</span>
                <span className="text-canvas-primary">{depth}%</span>
              </label>
              <input
                id="thread-depth"
                type="range"
                min="0"
                max="100"
                value={depth}
                onChange={(event) => setDepth(event.currentTarget.value)}
                className="mt-5 w-full accent-canvas-primary"
              />
              <div className="mt-2 flex justify-between text-[9px] font-bold uppercase tracking-widest text-gray-500">
                <span>Surface</span><span>Deep</span><span>Comprehensive</span>
              </div>
            </div>
          </div>
          <label className="block space-y-2 text-xs font-bold uppercase tracking-widest text-gray-400">
            Aesthetic Theme
            <EmojiInput
              id="thread-theme"
              value={theme}
              onChange={setTheme}
              placeholder="e.g. Cyberpunk, Minimalist, Brutalist"
              className={`${inputClass} font-mono`}
            />
          </label>
          <div>
            <label htmlFor="thread-mood" className="text-xs font-bold uppercase tracking-widest text-gray-400">
              Generative Mood
            </label>
            <EmojiInput
              id="thread-mood"
              value={mood}
              onChange={setMood}
              className={`${inputClass} mt-2`}
            />
            <div className="mt-3 grid grid-cols-5 gap-2">
              {moods.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={mood.toLowerCase() === option.id}
                  onClick={() => setMood(option.id)}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-2 transition-all ${
                    mood.toLowerCase() === option.id
                      ? "border-canvas-primary/40 bg-canvas-primary/10"
                      : "border-white/5 bg-white/[0.02] hover:border-white/20"
                  }`}
                >
                  <span className="text-lg">{option.emoji}</span>
                  <span className="w-full truncate text-center text-[9px] font-bold capitalize text-gray-400">
                    {option.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="thread-room" className="text-xs font-bold uppercase tracking-widest text-gray-400">
              Anchor Room{isDemo ? " (Optional)" : ""}
            </label>
            {rooms.length
              ? (
                <select
                  id="thread-room"
                  value={roomId}
                  onChange={(event) => setRoomId(event.currentTarget.value)}
                  className={`${inputClass} mt-2`}
                >
                  {isDemo && <option value="">No anchor room</option>}
                  {rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
                </select>
              )
              : isDemo
              ? (
                <p className="mt-2 text-sm text-gray-400">
                  You can start a thread without an anchor room in demo mode.
                </p>
              )
              : (
                <p className="mt-2 text-sm text-gray-400">
                  Create a room before starting a thread.{" "}
                  <a href="/rooms" className="underline underline-offset-4">Go to rooms</a>
                </p>
              )}
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {[
              { id: "private", label: "Private — Solo Mode", description: "Only you can access this thread" },
              { id: "vault", label: "Vault — Protected Mode", description: "Hidden behind the master vault" },
              { id: "public", label: "Community Hub", description: "Visible to others" },
            ].map((option) => {
              const selected = option.id === "private"
                ? !isPublic && !isVault
                : option.id === "vault"
                ? isVault
                : isPublic;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setIsPublic(option.id === "public");
                    setIsVault(option.id === "vault");
                  }}
                  className={`rounded-2xl border p-3 text-left transition-all ${
                    selected
                      ? "border-indigo-400/40 bg-indigo-500/10 text-white"
                      : "border-white/10 bg-white/5 text-gray-400"
                  }`}
                >
                  <span className="block text-[10px] font-bold uppercase tracking-widest">
                    {option.label}
                  </span>
                  <span className="mt-2 block text-[9px] font-normal text-gray-400">
                    {option.description}
                  </span>
                </button>
              );
            })}
          </div>
          {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
          <div className="flex flex-col-reverse gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => {
                globalThis.localStorage.removeItem("muse_thread_draft");
                onClose();
              }}
              className="flex-1 rounded-2xl border border-white/10 py-4 text-sm font-bold uppercase tracking-widest text-gray-400 hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void create()}
              disabled={isCreating || !title.trim() || (!isDemo && !roomId)}
              className="flex-[2] rounded-2xl py-4 text-sm font-bold uppercase tracking-widest text-white shadow-xl transition-all hover:-translate-y-0.5 disabled:opacity-50"
              style={{ backgroundColor: moodColor, boxShadow: `0 0 30px ${moodColor}55` }}
            >
              {isCreating ? "Starting…" : "Start Thread"}
              {!isCreating && <Icons.ArrowRight size={16} className="ml-2 inline" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
