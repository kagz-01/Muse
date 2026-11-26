import { useEffect, useRef, useState } from "react";
import * as Icons from "lucide-react";

type Theme = "indigo" | "emerald" | "rose" | "amber" | "cyan" | "slate";
type RoomSummary = {
  id: string;
  name: string;
  count: number;
  description?: string | null;
  emoji?: string | null;
  category?: string | null;
  size?: string;
  mood?: string | null;
  themeColor?: string;
  customThemeHex?: string | null;
  coverImage?: string | null;
  isPublic?: boolean;
  tags?: string[];
  notificationsEnabled?: boolean;
  semanticTags?: string[];
  resonanceMetrics?: Record<string, unknown>;
  customStyling?: Record<string, unknown> | null;
  isVault?: boolean;
};

interface RoomDraft {
  name: string;
  description: string;
  emoji: string;
  category: string;
  size: string;
  mood: string;
  tags: string[];
  themeColor: Theme;
  isPublic: boolean;
  isVault: boolean;
}

const palettes: { name: Theme; hex: string }[] = [
  { name: "indigo", hex: "#6366f1" },
  { name: "emerald", hex: "#10b981" },
  { name: "rose", hex: "#f43f5e" },
  { name: "amber", hex: "#f59e0b" },
  { name: "cyan", hex: "#06b6d4" },
  { name: "slate", hex: "#64748b" },
];

const categories = ["workspace", "journal", "archive", "brainstorm", "inspiration"];
const moods = [
  "focus",
  "zen",
  "chaos",
  "energetic",
  "melancholy",
  "dreamy",
  "noir",
  "warm",
  "electric",
  "minimal",
  "cosmic",
  "storm",
];

function isTheme(value: unknown): value is Theme {
  return palettes.some((palette) => palette.name === value);
}

function readRoomList(): unknown[] {
  const raw = globalThis.localStorage.getItem("muse_rooms_v2");
  if (!raw) return [];
  const rooms: unknown = JSON.parse(raw);
  if (!Array.isArray(rooms)) {
    throw new Error("Saved room data has an invalid format.");
  }
  return rooms;
}

export default function CreateRoomModal({
  isDemo,
  onClose,
  onCreated,
}: {
  isDemo: boolean;
  onClose: () => void;
  onCreated: (room: RoomSummary) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [emoji, setEmoji] = useState("");
  const [category, setCategory] = useState("workspace");
  const [size, setSize] = useState("medium");
  const [mood, setMood] = useState("focus");
  const [tags, setTags] = useState("");
  const [themeColor, setThemeColor] = useState<Theme>("indigo");
  const [isPublic, setIsPublic] = useState(false);
  const [isVault, setIsVault] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [resumeDraft, setResumeDraft] = useState<RoomDraft | null>(null);
  const [error, setError] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    try {
      const rawDraft = globalThis.localStorage.getItem("muse_room_draft");
      if (rawDraft) {
        const draft: unknown = JSON.parse(rawDraft);
        if (typeof draft === "object" && draft !== null) {
          setResumeDraft(draft as RoomDraft);
        }
      }
    } catch (draftError) {
      console.error("Unable to read the saved room draft.", draftError);
      setError("The saved room draft could not be loaded.");
    }
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const draft: RoomDraft = {
    name,
    description,
    emoji,
    category,
    size,
    mood,
    tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean),
    themeColor,
    isPublic,
    isVault,
  };

  const saveDraft = () => {
    try {
      globalThis.localStorage.setItem("muse_room_draft", JSON.stringify(draft));
      setResumeDraft(draft);
      setError("");
    } catch (draftError) {
      console.error("Unable to save the room draft.", draftError);
      setError("Unable to save this room draft in this browser.");
    }
  };

  const applyDraft = () => {
    if (!resumeDraft) return;
    setName(resumeDraft.name ?? "");
    setDescription(resumeDraft.description ?? "");
    setEmoji(resumeDraft.emoji ?? "");
    setCategory(resumeDraft.category ?? "workspace");
    setSize(resumeDraft.size ?? "medium");
    setMood(resumeDraft.mood ?? "focus");
    setTags(Array.isArray(resumeDraft.tags) ? resumeDraft.tags.join(", ") : "");
    setThemeColor(isTheme(resumeDraft.themeColor) ? resumeDraft.themeColor : "indigo");
    setIsPublic(resumeDraft.isPublic === true);
    setIsVault(resumeDraft.isVault === true);
    setResumeDraft(null);
  };

  const create = async () => {
    const roomName = name.trim();
    if (!roomName) {
      setError("Give your room a name.");
      return;
    }
    setIsCreating(true);
    setError("");
    const roomInput = {
      name: roomName,
      description: description.trim(),
      emoji: emoji.trim() || "🏛️",
      category,
      size,
      mood,
      tags: draft.tags,
      themeColor,
      isPublic,
      isVault,
      notificationsEnabled,
    };
    try {
      let room: RoomSummary;
      if (isDemo) {
        const id = `demo-room-${globalThis.crypto?.randomUUID?.() ?? Date.now()}`;
        const storedRoom = {
          id,
          ...roomInput,
          title: roomName,
          count: 0,
          updatedAt: new Date().toISOString(),
          semanticTags: [],
          resonanceMetrics: { views: 0, wovenCount: 0 },
        };
        globalThis.localStorage.setItem(
          "muse_rooms_v2",
          JSON.stringify([...readRoomList(), storedRoom]),
        );
        room = storedRoom;
      } else {
        const response = await fetch("/api/rooms", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(roomInput),
        });
        if (!response.ok) {
          throw new Error(await response.text() || `Room creation failed (${response.status}).`);
        }
        const result = await response.json() as { room?: RoomSummary };
        if (!result.room || typeof result.room.id !== "string") {
          throw new Error("Room creation returned an invalid response.");
        }
        room = result.room;
      }
      globalThis.localStorage.removeItem("muse_room_draft");
      onCreated(room);
    } catch (createError) {
      console.error("Unable to establish room identity.", createError);
      setError(
        createError instanceof Error
          ? createError.message
          : "Failed to establish room identity.",
      );
    } finally {
      setIsCreating(false);
    }
  };

  const inputClass =
    "w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none transition-colors placeholder:text-gray-500 focus:border-canvas-primary/50";

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Create a room"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[2rem] border border-white/10 bg-[#111318] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/10 bg-[#111318]/95 p-6 backdrop-blur">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-indigo-300">
              Expressive Room
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-white">
              Choose your intent
            </h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close room creation">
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
                  {resumeDraft.name
                    ? `"${resumeDraft.name}"`
                    : "A room you started is waiting"}
                </p>
              </div>
              <button
                type="button"
                onClick={applyDraft}
                className="rounded-lg bg-amber-500/20 px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-amber-200"
              >
                Resume
              </button>
              <button
                type="button"
                aria-label="Discard saved room draft"
                onClick={() => {
                  globalThis.localStorage.removeItem("muse_room_draft");
                  setResumeDraft(null);
                }}
              >
                <Icons.X size={14} className="text-amber-300/70" />
              </button>
            </div>
          )}

          <div className="grid gap-5 sm:grid-cols-2">
            <label className="space-y-2 text-xs font-bold uppercase tracking-widest text-gray-400">
              Room Identity *
              <input
                ref={nameRef}
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
                maxLength={255}
                placeholder="e.g. Digital Ephemera"
                className={inputClass}
              />
            </label>
            <label className="space-y-2 text-xs font-bold uppercase tracking-widest text-gray-400">
              Emoji
              <input
                value={emoji}
                onChange={(event) => setEmoji(event.currentTarget.value)}
                placeholder="🏛️"
                className={inputClass}
              />
            </label>
          </div>
          <label className="block space-y-2 text-xs font-bold uppercase tracking-widest text-gray-400">
            Description
            <textarea
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.currentTarget.value)}
              placeholder="What ideas belong in this room?"
              className={inputClass}
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="space-y-2 text-xs font-bold uppercase tracking-widest text-gray-400">
              Category
              <select value={category} onChange={(event) => setCategory(event.currentTarget.value)} className={inputClass}>
                {categories.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>
            <label className="space-y-2 text-xs font-bold uppercase tracking-widest text-gray-400">
              Size
              <select value={size} onChange={(event) => setSize(event.currentTarget.value)} className={inputClass}>
                {["small", "medium", "large"].map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>
            <label className="space-y-2 text-xs font-bold uppercase tracking-widest text-gray-400">
              Mood
              <select value={mood} onChange={(event) => setMood(event.currentTarget.value)} className={inputClass}>
                {moods.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>
          </div>
          <label className="block space-y-2 text-xs font-bold uppercase tracking-widest text-gray-400">
            Tags
            <input
              value={tags}
              onChange={(event) => setTags(event.currentTarget.value)}
              placeholder="Separate tags with commas"
              className={inputClass}
            />
          </label>
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-widest text-gray-400">
              Room Theme
            </p>
            <div className="flex flex-wrap gap-3">
              {palettes.map((palette) => (
                <button
                  key={palette.name}
                  type="button"
                  aria-label={`${palette.name} room theme`}
                  aria-pressed={themeColor === palette.name}
                  onClick={() => setThemeColor(palette.name)}
                  className={`flex h-10 w-10 items-center justify-center rounded-full transition-transform hover:scale-110 ${
                    themeColor === palette.name
                      ? "ring-2 ring-white ring-offset-2 ring-offset-[#111318]"
                      : ""
                  }`}
                  style={{ backgroundColor: palette.hex }}
                >
                  {themeColor === palette.name && <Icons.Check size={16} className="text-white" />}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { label: "Private — Solo Mode", value: "private" },
              { label: "Vault — Protected Mode", value: "vault" },
              { label: "Community Hub", value: "public" },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={option.value === "public" ? isPublic : option.value === "vault" ? isVault : !isPublic && !isVault}
                onClick={() => {
                  setIsPublic(option.value === "public");
                  setIsVault(option.value === "vault");
                }}
                className={`rounded-2xl border p-4 text-left text-[10px] font-bold uppercase tracking-widest transition-all ${
                  (option.value === "public" && isPublic) ||
                    (option.value === "vault" && isVault) ||
                    (option.value === "private" && !isPublic && !isVault)
                    ? "border-indigo-400/40 bg-indigo-500/10 text-white"
                    : "border-white/10 bg-white/5 text-gray-400"
                }`}
              >
                {option.value === "public" ? <Icons.Globe size={15} /> : option.value === "vault" ? <Icons.Shield size={15} /> : <Icons.Lock size={15} />}
                <span className="mt-2 block">{option.label}</span>
              </button>
            ))}
          </div>
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-4">
            <input
              type="checkbox"
              checked={notificationsEnabled}
              onChange={(event) => setNotificationsEnabled(event.currentTarget.checked)}
              className="mt-1 accent-indigo-500"
            />
            <span>
              <span className="block text-xs font-bold uppercase tracking-widest text-white">
                Room Notifications
              </span>
              <span className="mt-1 block text-xs text-gray-400">
                Get alerts when this room gets new activity
              </span>
            </span>
          </label>
          {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
          <div className="flex flex-col-reverse gap-3 sm:flex-row">
            <button type="button" onClick={saveDraft} className="flex-1 rounded-2xl border border-white/10 py-4 text-sm font-bold uppercase tracking-widest text-gray-400 hover:bg-white/5">
              Save Draft
            </button>
            <button
              type="button"
              onClick={() => void create()}
              disabled={isCreating || !name.trim()}
              className="flex-[2] rounded-2xl bg-canvas-primary py-4 text-sm font-bold uppercase tracking-widest text-white shadow-xl transition-all hover:-translate-y-0.5 disabled:opacity-50"
            >
              {isCreating ? "Establishing…" : "Create Room"}
              {!isCreating && <Icons.ArrowRight size={16} className="ml-2 inline" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
