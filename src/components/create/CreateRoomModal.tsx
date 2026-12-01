import { useEffect, useRef, useState } from "react";
import * as Icons from "lucide-react";
import { readDemoArray } from "../../utils/demo-storage";
import { fetchWithOfflineQueue } from "../../utils/sync-queue";
import { uploadMediaFile } from "../../utils/media-upload";
import EmojiInput from "./EmojiInput";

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
  coverImage: string;
  useCustomColor: boolean;
  customHue: number;
  customSaturation: number;
  customLightness: number;
}

const palettes: { name: Theme; hex: string; label: string }[] = [
  { name: "indigo", hex: "#6366f1", label: "Indigo" },
  { name: "emerald", hex: "#10b981", label: "Emerald" },
  { name: "rose", hex: "#f43f5e", label: "Rose" },
  { name: "amber", hex: "#f59e0b", label: "Amber" },
  { name: "cyan", hex: "#06b6d4", label: "Cyan" },
  { name: "slate", hex: "#64748b", label: "Slate" },
];

const categories = [
  { value: "workspace", label: "🏢 Workspace" },
  { value: "journal", label: "📔 Journal" },
  { value: "archive", label: "🗂️ Archive" },
  { value: "brainstorm", label: "⚡ Brainstorm" },
  { value: "inspiration", label: "✨ Inspiration" },
];

const moods = [
  { id: "focus", label: "Focus", emoji: "🎯", description: "Deep work, no distractions" },
  { id: "zen", label: "Zen", emoji: "🧘", description: "Calm, meditative breathing" },
  { id: "chaos", label: "Chaos", emoji: "🌀", description: "Glitchy, raw creative energy" },
  { id: "energetic", label: "Energetic", emoji: "⚡", description: "Fast-paced, vibrant pulse" },
  { id: "melancholy", label: "Melancholy", emoji: "🌧️", description: "Thoughtful, introspective depth" },
  { id: "dreamy", label: "Dreamy", emoji: "☁️", description: "Soft, floating, ethereal" },
  { id: "noir", label: "Noir", emoji: "🖤", description: "Dark cinematic mystery" },
  { id: "warm", label: "Warm", emoji: "🕯️", description: "Cozy, candlelit comfort" },
  { id: "electric", label: "Electric", emoji: "💜", description: "Neon-lit cyberpunk haze" },
  { id: "minimal", label: "Minimal", emoji: "◻️", description: "Clean, stripped-back clarity" },
  { id: "cosmic", label: "Cosmic", emoji: "🌌", description: "Deep space, infinite scale" },
  { id: "storm", label: "Storm", emoji: "🌩️", description: "Intense, volatile urgency" },
];

function isTheme(value: unknown): value is Theme {
  return palettes.some((palette) => palette.name === value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readRoomDraft(value: unknown): RoomDraft | null {
  if (!isRecord(value)) return null;
  const storedTags = value.tags;
  return {
    name: typeof value.name === "string" ? value.name : "",
    description: typeof value.description === "string" ? value.description : "",
    emoji: typeof value.emoji === "string" ? value.emoji : "",
    category: typeof value.category === "string" ? value.category : "workspace",
    size: typeof value.size === "string" ? value.size : "medium",
    mood: typeof value.mood === "string" ? value.mood : "focus",
    tags: Array.isArray(storedTags)
      ? storedTags.filter((tag): tag is string => typeof tag === "string")
      : typeof storedTags === "string"
      ? storedTags.split(",").map((tag) => tag.trim()).filter(Boolean)
      : [],
    themeColor: isTheme(value.themeColor) ? value.themeColor : "indigo",
    isPublic: value.isPublic === true,
    isVault: value.isVault === true,
    coverImage: typeof value.coverImage === "string" ? value.coverImage : "",
    useCustomColor: value.useCustomColor === true,
    customHue: typeof value.customHue === "number" &&
        Number.isFinite(value.customHue)
      ? Math.max(0, Math.min(360, value.customHue))
      : 270,
    customSaturation: typeof value.customSaturation === "number" &&
        Number.isFinite(value.customSaturation)
      ? Math.max(0, Math.min(100, value.customSaturation))
      : 100,
    customLightness: typeof value.customLightness === "number" &&
        Number.isFinite(value.customLightness)
      ? Math.max(0, Math.min(100, value.customLightness))
      : 60,
  };
}

function hslToHex(hue: number, saturation: number, lightness: number): string {
  const s = saturation / 100;
  const l = lightness / 100;
  const a = s * Math.min(l, 1 - l);
  const channel = (offset: number) => {
    const k = (offset + hue / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color).toString(16).padStart(2, "0");
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

function readRoomList(): unknown[] {
  return readDemoArray("muse_rooms_v2");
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
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [themeColor, setThemeColor] = useState<Theme>("indigo");
  const [coverImage, setCoverImage] = useState("");
  const [useCustomColor, setUseCustomColor] = useState(false);
  const [customHue, setCustomHue] = useState(270);
  const [customSaturation, setCustomSaturation] = useState(100);
  const [customLightness, setCustomLightness] = useState(60);
  const [isPublic, setIsPublic] = useState(false);
  const [isVault, setIsVault] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [resumeDraft, setResumeDraft] = useState<RoomDraft | null>(null);
  const [error, setError] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const persistDraftRef = useRef<() => void>(() => {});

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        persistDraftRef.current();
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    try {
      const rawDraft = globalThis.localStorage.getItem("muse_room_draft");
      if (rawDraft) {
        const draft = readRoomDraft(JSON.parse(rawDraft));
        if (draft) setResumeDraft(draft);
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
    tags,
    themeColor,
    isPublic,
    isVault,
    coverImage: coverImage.startsWith("http") ? coverImage : "",
    useCustomColor,
    customHue,
    customSaturation,
    customLightness,
  };

  const currentColor = useCustomColor
    ? hslToHex(customHue, customSaturation, customLightness)
    : palettes.find((palette) => palette.name === themeColor)?.hex ?? "#6366f1";
  const draftRef = useRef(draft);
  draftRef.current = draft;

  persistDraftRef.current = () => {
    const currentDraft = draftRef.current;
    if (!currentDraft.name && !currentDraft.description &&
      !currentDraft.emoji && currentDraft.tags.length === 0) return;
    try {
      globalThis.localStorage.setItem(
        "muse_room_draft",
        JSON.stringify(currentDraft),
      );
    } catch (draftError) {
      console.error("Unable to save the room draft.", draftError);
      setError("Unable to save this room draft in this browser.");
    }
  };

  useEffect(() => {
    if (!name && !description && !emoji && tags.length === 0) return;
    const timer = globalThis.setTimeout(() => {
      try {
        globalThis.localStorage.setItem("muse_room_draft", JSON.stringify(draft));
      } catch (draftError) {
        console.error("Unable to save the room draft.", draftError);
        setError("Unable to save this room draft in this browser.");
      }
    }, 400);
    return () => globalThis.clearTimeout(timer);
  }, [
    name,
    description,
    emoji,
    category,
    size,
    mood,
    tags,
    themeColor,
    isPublic,
    isVault,
    coverImage,
    useCustomColor,
    customHue,
    customSaturation,
    customLightness,
  ]);

  const applyDraft = () => {
    if (!resumeDraft) return;
    setName(resumeDraft.name ?? "");
    setDescription(resumeDraft.description ?? "");
    setEmoji(resumeDraft.emoji ?? "");
    setCategory(resumeDraft.category ?? "workspace");
    setSize(resumeDraft.size ?? "medium");
    setMood(resumeDraft.mood ?? "focus");
    setTags(resumeDraft.tags);
    setThemeColor(isTheme(resumeDraft.themeColor) ? resumeDraft.themeColor : "indigo");
    setIsPublic(resumeDraft.isPublic === true);
    setIsVault(resumeDraft.isVault === true);
    setCoverImage(resumeDraft.coverImage);
    setUseCustomColor(resumeDraft.useCustomColor);
    setCustomHue(resumeDraft.customHue);
    setCustomSaturation(resumeDraft.customSaturation);
    setCustomLightness(resumeDraft.customLightness);
    setResumeDraft(null);
  };

  const handleImagePick = async (file: File | undefined) => {
    if (!file) return;
    if (!isDemo) {
      try {
        const uploaded = await uploadMediaFile(file, "room-cover");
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

  const addTag = () => {
    const tag = tagInput.trim();
    if (!tag) return;
    setTags((current) => [...current, tag]);
    setTagInput("");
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
      tags,
      themeColor,
      customThemeHex: useCustomColor ? currentColor : null,
      coverImage,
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
        const response = await fetchWithOfflineQueue("/api/rooms", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(roomInput),
        }, "room");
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
        if (event.target === event.currentTarget) {
          persistDraftRef.current();
          onClose();
        }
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
          <button
            type="button"
            onClick={() => {
              persistDraftRef.current();
              onClose();
            }}
            aria-label="Close room creation"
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

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label htmlFor="room-cover" className="text-xs font-bold uppercase tracking-widest text-gray-400">
                Cover Image
              </label>
              <span className="text-[10px] font-bold uppercase tracking-widest text-gray-500">
                Local or Web URL
              </span>
            </div>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="group relative flex h-36 w-full items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-white/10 bg-white/[0.02] transition-colors hover:border-white/25"
            >
              {coverImage
                ? <img src={coverImage} alt="Room cover preview" className="absolute inset-0 h-full w-full object-cover" />
                : (
                  <span className="flex flex-col items-center gap-2 text-xs font-bold uppercase tracking-widest text-gray-500 transition-colors group-hover:text-gray-300">
                    <Icons.UploadCloud size={24} />
                    Upload Local Image
                  </span>
                )}
              {coverImage && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/60 text-xs font-bold uppercase tracking-widest text-white opacity-0 transition-opacity group-hover:opacity-100">
                  Upload New
                </span>
              )}
            </button>
            <input
              ref={fileRef}
              id="room-cover"
              type="file"
              accept="image/*"
              onChange={(event) => handleImagePick(event.currentTarget.files?.[0])}
              className="sr-only"
            />
            <input
              type="url"
              value={coverImage.startsWith("http") ? coverImage : ""}
              onChange={(event) => setCoverImage(event.currentTarget.value)}
              placeholder="Or paste an image URL from the web..."
              className={inputClass}
            />
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <label className="space-y-2 text-xs font-bold uppercase tracking-widest text-gray-400">
              Room Identity *
              <EmojiInput
                onError={(pickerError) => setError(pickerError.message)}
                value={name}
                onChange={(value) => {
                  setName(value);
                  setError("");
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void create();
                }}
                maxLength={255}
                placeholder="e.g. Digital Ephemera"
                className={inputClass}
              />
            </label>
            <label className="space-y-2 text-xs font-bold uppercase tracking-widest text-gray-400">
              Emoji
              <EmojiInput
                onError={(pickerError) => setError(pickerError.message)}
                value={emoji}
                onChange={setEmoji}
                placeholder="🏛️"
                className={inputClass}
              />
            </label>
          </div>
          <label className="block space-y-2 text-xs font-bold uppercase tracking-widest text-gray-400">
            Description
            <EmojiInput
              onError={(pickerError) => setError(pickerError.message)}
              value={description}
              onChange={setDescription}
              placeholder="What ideas belong in this room?"
              multiline
              rows={3}
              className={`${inputClass} resize-none`}
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-xs font-bold uppercase tracking-widest text-gray-400">
              Category
              <select value={category} onChange={(event) => setCategory(event.currentTarget.value)} className={inputClass}>
                {categories.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            <label className="space-y-2 text-xs font-bold uppercase tracking-widest text-gray-400">
              Size
              <select value={size} onChange={(event) => setSize(event.currentTarget.value)} className={inputClass}>
                <option value="small">Small — Dense Grid</option>
                <option value="medium">Medium — Carousel</option>
                <option value="large">Large — Gallery</option>
              </select>
            </label>
          </div>

          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-widest text-gray-400">
              Room Mood
            </p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {moods.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={mood === option.id}
                  onClick={() => setMood(option.id)}
                  className={`rounded-xl border p-3 text-left transition-all hover:scale-[1.03] ${
                    mood === option.id
                      ? "border-white/30 bg-white/10 shadow-lg shadow-white/5"
                      : "border-white/10 bg-white/5 hover:border-white/20"
                  }`}
                >
                  <span className="mb-1 block text-lg">{option.emoji}</span>
                  <span className={`block text-[11px] font-bold ${mood === option.id ? "text-white" : "text-gray-300"}`}>
                    {option.label}
                  </span>
                  <span className="mt-0.5 block text-[9px] leading-tight text-gray-500">
                    {option.description}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="room-tags" className="mb-2 block text-xs font-bold uppercase tracking-widest text-gray-400">
              Tags
            </label>
            <div className="mb-3 flex flex-wrap gap-2">
              {tags.map((tag, index) => (
                <button
                  key={`${tag}-${index}`}
                  type="button"
                  onClick={() => setTags((current) => current.filter((_, currentIndex) => currentIndex !== index))}
                  className="flex items-center gap-1 rounded-full bg-canvas-primary/20 px-3 py-1 text-xs font-bold uppercase tracking-widest text-canvas-primary transition-colors hover:bg-canvas-primary/30"
                  aria-label={`Remove ${tag} tag`}
                >
                  {tag} <Icons.X size={12} />
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <EmojiInput
                onError={(pickerError) => setError(pickerError.message)}
                id="room-tags"
                value={tagInput}
                onChange={setTagInput}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addTag();
                  }
                }}
                placeholder="Add tag (press Enter)"
                className={inputClass}
              />
              <button
                type="button"
                onClick={addTag}
                className="rounded-2xl bg-white/10 px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-white/15"
              >
                Add
              </button>
            </div>
          </div>

          <div>
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-widest text-gray-400">
                Room Theme
              </p>
              <div className="inline-flex rounded-full bg-white/5 p-1">
                <button
                  type="button"
                  aria-pressed={!useCustomColor}
                  onClick={() => setUseCustomColor(false)}
                  className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${!useCustomColor ? "bg-white/10 text-white" : "text-gray-400 hover:text-white"}`}
                >
                  Default
                </button>
                <button
                  type="button"
                  aria-pressed={useCustomColor}
                  onClick={() => setUseCustomColor(true)}
                  className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${useCustomColor ? "bg-white/10 text-white" : "text-gray-400 hover:text-white"}`}
                >
                  Customize
                </button>
              </div>
            </div>
            {!useCustomColor
              ? (
                <div className="flex flex-wrap gap-3">
                  {palettes.map((palette) => (
                    <button
                      key={palette.name}
                      type="button"
                      aria-label={`${palette.label} room theme`}
                      aria-pressed={themeColor === palette.name}
                      onClick={() => setThemeColor(palette.name)}
                      className={`flex h-10 w-10 items-center justify-center rounded-full shadow-lg transition-transform hover:scale-110 ${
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
              )
              : (
                <div className="space-y-5 rounded-2xl border border-white/10 bg-white/5 p-5">
                  <label className="block">
                    <span className="mb-2 block text-[10px] font-bold uppercase tracking-widest text-gray-400">
                      Hue
                    </span>
                    <input
                      type="range"
                      min="0"
                      max="360"
                      value={customHue}
                      onChange={(event) => setCustomHue(Number(event.currentTarget.value))}
                      className="w-full accent-canvas-primary"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-2 block text-[10px] font-bold uppercase tracking-widest text-gray-400">
                      Saturation — {customSaturation}%
                    </span>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={customSaturation}
                      onChange={(event) => setCustomSaturation(Number(event.currentTarget.value))}
                      className="w-full accent-canvas-primary"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-2 block text-[10px] font-bold uppercase tracking-widest text-gray-400">
                      Lightness — {customLightness}%
                    </span>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={customLightness}
                      onChange={(event) => setCustomLightness(Number(event.currentTarget.value))}
                      className="w-full accent-canvas-primary"
                    />
                  </label>
                  <div className="flex items-center gap-3">
                    <div className="h-16 w-16 rounded-xl border border-white/20 shadow-lg" style={{ backgroundColor: currentColor }} />
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Preview</p>
                      <p className="mt-1 font-mono text-sm text-gray-300">{currentColor}</p>
                    </div>
                  </div>
                </div>
              )}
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
            <button
              type="button"
              onClick={() => {
                globalThis.localStorage.removeItem("muse_room_draft");
                onClose();
              }}
              className="flex-1 rounded-2xl border border-white/10 py-4 text-sm font-bold uppercase tracking-widest text-gray-400 hover:bg-white/5"
            >
              Cancel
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
