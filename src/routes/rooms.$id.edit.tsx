import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  Check,
  Globe,
  ImagePlus,
  Link2,
  Lock,
  Save,
  Shield,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import type { MuseRoom } from "../server/rooms";
import EmojiInput from "../components/create/EmojiInput";
import { readDemoArray } from "../utils/demo-storage";
import { fetchWithOfflineQueue } from "../utils/sync-queue";
import { uploadMediaFile } from "../utils/media-upload";

type Theme = "indigo" | "emerald" | "rose" | "amber" | "cyan" | "slate";
const GALLERY_READY_KEY = "muse_rooms_gallery_initialized_v1";
type RoomForm = Pick<
  MuseRoom,
  | "name"
  | "description"
  | "emoji"
  | "category"
  | "size"
  | "mood"
  | "themeColor"
  | "customThemeHex"
  | "coverImage"
  | "isPublic"
  | "tags"
  | "notificationsEnabled"
  | "isVault"
>;

const palettes: Array<{ name: Theme; hex: string; label: string }> = [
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function readRoom(value: unknown): MuseRoom | null {
  if (!isRecord(value) || typeof value.id !== "string") return null;
  const name = typeof value.name === "string"
    ? value.name
    : typeof value.title === "string"
    ? value.title
    : null;
  if (name === null) return null;
  const resonanceMetrics = isRecord(value.resonanceMetrics)
    ? value.resonanceMetrics
    : isRecord(value.resonance_metrics)
    ? value.resonance_metrics
    : {};
  const customStyling = isRecord(value.customStyling)
    ? value.customStyling
    : isRecord(value.custom_styling)
    ? value.custom_styling
    : null;

  return {
    id: value.id,
    name,
    description: typeof value.description === "string" ? value.description : null,
    emoji: typeof value.emoji === "string" ? value.emoji : null,
    category: typeof value.category === "string" ? value.category : null,
    size: typeof value.size === "string" ? value.size : "medium",
    mood: typeof value.mood === "string" ? value.mood : null,
    themeColor: typeof value.themeColor === "string"
      ? value.themeColor
      : typeof value.theme_color === "string"
      ? value.theme_color
      : "indigo",
    customThemeHex: typeof value.customThemeHex === "string"
      ? value.customThemeHex
      : typeof value.custom_theme_hex === "string"
      ? value.custom_theme_hex
      : null,
    coverImage: typeof value.coverImage === "string"
      ? value.coverImage
      : typeof value.cover_image === "string"
      ? value.cover_image
      : null,
    isPublic: value.isPublic === true || value.is_public === true,
    tags: stringArray(value.tags),
    notificationsEnabled: value.notificationsEnabled !== false &&
      value.notifications_enabled !== false,
    updatedAt: typeof value.updatedAt === "string" ||
        value.updatedAt instanceof Date
      ? value.updatedAt
      : typeof value.updated_at === "string" ||
          value.updated_at instanceof Date
      ? value.updated_at
      : null,
    semanticTags: stringArray(value.semanticTags ?? value.semantic_tags),
    resonanceMetrics,
    customStyling,
    isVault: value.isVault === true || value.is_vault === true,
    count: typeof value.count === "number"
      ? value.count
      : typeof value.item_count === "number"
      ? value.item_count
      : 0,
  };
}

function toForm(room: MuseRoom): RoomForm {
  return {
    name: room.name,
    description: room.description,
    emoji: room.emoji,
    category: room.category,
    size: room.size,
    mood: room.mood,
    themeColor: room.themeColor,
    customThemeHex: room.customThemeHex,
    coverImage: room.coverImage,
    isPublic: room.isPublic,
    tags: room.tags,
    notificationsEnabled: room.notificationsEnabled,
    isVault: room.isVault,
  };
}

function hexToHsl(hex: string) {
  const normalized = /^#[\da-f]{6}$/i.test(hex) ? hex : "#a855f7";
  const r = Number.parseInt(normalized.slice(1, 3), 16) / 255;
  const g = Number.parseInt(normalized.slice(3, 5), 16) / 255;
  const b = Number.parseInt(normalized.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  let hue = 0;
  let saturation = 0;

  if (max !== min) {
    const delta = max - min;
    saturation = lightness > 0.5
      ? delta / (2 - max - min)
      : delta / (max + min);
    switch (max) {
      case r:
        hue = (g - b) / delta + (g < b ? 6 : 0);
        break;
      case g:
        hue = (b - r) / delta + 2;
        break;
      default:
        hue = (r - g) / delta + 4;
    }
    hue /= 6;
  }
  return {
    hue: Math.round(hue * 360),
    saturation: Math.round(saturation * 100),
    lightness: Math.round(lightness * 100),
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

export const Route = createFileRoute("/rooms/$id/edit")({
  component: RoomEditPage,
});

function RoomEditPage() {
  const { id } = Route.useParams();
  const [room, setRoom] = useState<MuseRoom | null>(null);
  const [form, setForm] = useState<RoomForm | null>(null);
  const [tagInput, setTagInput] = useState("");
  const [isDemo, setIsDemo] = useState(false);
  const [useCustomColor, setUseCustomColor] = useState(false);
  const [customHue, setCustomHue] = useState(270);
  const [customSaturation, setCustomSaturation] = useState(100);
  const [customLightness, setCustomLightness] = useState(60);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const sessionResponse = await fetch("/api/auth/session", {
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (sessionResponse.status === 401) {
          globalThis.location.replace("/");
          return;
        }
        if (!sessionResponse.ok) {
          throw new Error(await sessionResponse.text() || "Unable to verify your session.");
        }
        const session: unknown = await sessionResponse.json();
        if (!isRecord(session)) throw new Error("The session response is invalid.");
        const demo = session.isDemo === true;
        setIsDemo(demo);

        if (demo) {
          const localRoom = readDemoArray("muse_rooms_v2").find((entry) =>
            entry.id === id
          );
          if (localRoom) {
            const parsed = readRoom(localRoom);
            if (!parsed) throw new Error("The saved room has an invalid format.");
            if (controller.signal.aborted) return;
            setRoom(parsed);
            setForm(toForm(parsed));
            const color = parsed.customThemeHex
              ? hexToHsl(parsed.customThemeHex)
              : { hue: 270, saturation: 100, lightness: 60 };
            setUseCustomColor(Boolean(parsed.customThemeHex));
            setCustomHue(color.hue);
            setCustomSaturation(color.saturation);
            setCustomLightness(color.lightness);
            return;
          }
        }

        const response = await fetchWithOfflineQueue(
          `/api/rooms/${encodeURIComponent(id)}`,
          {
          credentials: "same-origin",
          signal: controller.signal,
          },
          "room",
        );
        if (!response.ok) {
          throw new Error(await response.text() || "Room not found.");
        }
        const loaded = readRoom(await response.json());
        if (!loaded) throw new Error("The room service returned an invalid room.");
        if (controller.signal.aborted) return;
        setRoom(loaded);
        setForm(toForm(loaded));
        const color = loaded.customThemeHex
          ? hexToHsl(loaded.customThemeHex)
          : { hue: 270, saturation: 100, lightness: 60 };
        setUseCustomColor(Boolean(loaded.customThemeHex));
        setCustomHue(color.hue);
        setCustomSaturation(color.saturation);
        setCustomLightness(color.lightness);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : "Unable to load room.");
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    })();
    return () => controller.abort();
  }, [id]);

  const currentColor = useCustomColor && form
    ? hslToHex(customHue, customSaturation, customLightness)
    : palettes.find((palette) => palette.name === form?.themeColor)?.hex ??
      "#6366f1";

  const handleCoverPick = async (file: File | undefined) => {
    if (!file || !form) return;
    if (!isDemo) {
      try {
        const uploaded = await uploadMediaFile(file, "room-cover");
        setForm((current) =>
          current ? { ...current, coverImage: uploaded.url } : current
        );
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
    reader.onerror = () => setError("Unable to read the selected cover image.");
    reader.onload = () => {
      const dataUrl = reader.result;
      if (typeof dataUrl === "string") {
        setForm((current) =>
          current ? { ...current, coverImage: dataUrl } : current
        );
      }
    };
    reader.readAsDataURL(file);
  };

  const saveRoom = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!room || !form) return;
    if (!form.name.trim()) {
      setError("Room name cannot be empty.");
      return;
    }
    setIsSaving(true);
    setError("");
    setNotice("");
    const updates = {
      ...form,
      name: form.name.trim(),
      description: form.description?.trim() || null,
      emoji: form.emoji?.trim() || null,
      customThemeHex: useCustomColor ? currentColor : null,
    };

    try {
      let updated: MuseRoom | null = null;
      if (isDemo) {
        const records = readDemoArray("muse_rooms_v2");
        let found = false;
        const nextRecords = records.map((record) => {
          if (record.id !== id) return record;
          found = true;
          return { ...record, ...updates, updatedAt: new Date().toISOString() };
        });
        if (!found) {
          nextRecords.push({
            ...room,
            ...updates,
            updatedAt: new Date().toISOString(),
          });
        }
        globalThis.localStorage.setItem("muse_rooms_v2", JSON.stringify(nextRecords));
        globalThis.localStorage.setItem(GALLERY_READY_KEY, "true");
        updated = readRoom(nextRecords.find((record) => record.id === id));
      } else {
        const response = await fetchWithOfflineQueue(
          `/api/rooms/${encodeURIComponent(id)}`,
          {
          method: "PUT",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updates),
          },
          "room",
        );
        if (!response.ok) {
          throw new Error(await response.text() || "Unable to save room.");
        }
        const result: unknown = await response.json();
        updated = isRecord(result) ? readRoom(result.room) : null;
      }
      if (!updated) throw new Error("The room service returned an invalid room.");
      setRoom(updated);
      setForm(toForm(updated));
      setUseCustomColor(Boolean(updated.customThemeHex));
      setNotice("Room settings saved.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save room.");
    } finally {
      setIsSaving(false);
    }
  };

  const deleteRoom = async () => {
    if (!room) return;
    setIsDeleting(true);
    setError("");
    try {
      if (isDemo) {
        const records = readDemoArray("muse_rooms_v2");
        const nextRecords = records.filter((record) => record.id !== id);
        globalThis.localStorage.setItem("muse_rooms_v2", JSON.stringify(nextRecords));
        globalThis.localStorage.setItem(GALLERY_READY_KEY, "true");
      } else {
        const response = await fetchWithOfflineQueue(
          `/api/rooms/${encodeURIComponent(id)}`,
          {
            method: "DELETE",
            credentials: "same-origin",
          },
          "room",
        );
        if (!response.ok) {
          throw new Error(await response.text() || "Unable to delete room.");
        }
      }
      globalThis.location.assign("/rooms");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Unable to delete room.");
      setIsDeleting(false);
    }
  };

  const addTag = () => {
    const tag = tagInput.trim();
    if (!tag || !form) return;
    setForm({ ...form, tags: [...form.tags, tag] });
    setTagInput("");
  };

  return (
    <main className="min-h-screen bg-[var(--muse-bg)] px-5 py-8 text-[var(--muse-text)] md:px-10 md:py-12">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8 flex flex-wrap items-center gap-5">
          <a
            href={`/rooms/${encodeURIComponent(id)}`}
            className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)] hover:text-[var(--muse-text)]"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Back to room
          </a>
          <a
            href="/rooms"
            className="text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)] hover:text-[var(--muse-text)]"
          >
            All rooms
          </a>
        </div>

        {error && (
          <p role="alert" className="mb-6 rounded-2xl border border-red-400/30 bg-red-950/30 px-4 py-3 text-sm text-red-200">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="mb-6 rounded-2xl border border-emerald-400/30 bg-emerald-950/20 px-4 py-3 text-sm text-emerald-200">
            {notice}
          </p>
        )}

        {isLoading ? (
          <p className="rounded-3xl border border-[var(--muse-border)] p-8 text-[var(--muse-muted)]">Loading room…</p>
        ) : !room || !form ? (
          <p className="rounded-3xl border border-[var(--muse-border)] p-8 text-[var(--muse-muted)]">Room not found.</p>
        ) : (
          <form onSubmit={saveRoom} className="space-y-8">
            <section className="rounded-[2rem] border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6 md:p-8">
              <div className="mb-6 flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.25em] text-canvas-primary">Room settings</p>
                  <h1 className="mt-2 text-3xl font-semibold tracking-tight md:text-5xl">Edit {room.name}</h1>
                  <p className="mt-3 font-serif italic text-[var(--muse-muted)]">Refine your expressive collection space.</p>
                </div>
                <div className="hidden h-14 w-14 shrink-0 rounded-2xl md:block" style={{ backgroundColor: currentColor }} aria-hidden="true" />
              </div>

              <div className="space-y-5">
                <div>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <label htmlFor="room-cover-file" className="text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]">Cover image</label>
                    <span className="text-[10px] uppercase tracking-widest text-[var(--muse-muted)]">Local or web URL</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="group relative flex h-36 w-full items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-[var(--muse-border)] bg-black/10"
                  >
                    {form.coverImage ? (
                      <>
                        <img src={form.coverImage} alt="Room cover preview" className="absolute inset-0 h-full w-full object-cover" />
                        <span className="absolute inset-0 flex items-center justify-center gap-2 bg-black/50 text-xs font-bold uppercase tracking-widest opacity-0 transition group-hover:opacity-100">
                          <UploadCloud size={14} /> Replace cover
                        </span>
                      </>
                    ) : (
                      <span className="flex flex-col items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]">
                        <ImagePlus size={22} /> Upload local image
                      </span>
                    )}
                  </button>
                  <input
                    ref={fileRef}
                    id="room-cover-file"
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0];
                      event.currentTarget.value = "";
                      void handleCoverPick(file);
                    }}
                  />
                  <label htmlFor="room-cover-url" className="sr-only">Cover image URL</label>
                  <div className="mt-3 flex items-center gap-2">
                    <Link2 size={15} className="shrink-0 text-[var(--muse-muted)]" aria-hidden="true" />
                    <input
                      id="room-cover-url"
                      type="url"
                      value={form.coverImage?.startsWith("http") ? form.coverImage : ""}
                      onChange={(event) => setForm({ ...form, coverImage: event.currentTarget.value })}
                      placeholder="Or paste an image URL from the web…"
                      className="w-full rounded-xl border border-[var(--muse-border)] bg-black/20 px-4 py-3 text-sm outline-none focus:border-canvas-primary"
                    />
                    {form.coverImage && (
                      <button type="button" aria-label="Remove cover image" onClick={() => setForm({ ...form, coverImage: null })} className="rounded-full border border-[var(--muse-border)] p-2 text-[var(--muse-muted)] hover:text-[var(--muse-text)]">
                        <X size={15} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid gap-5 md:grid-cols-2">
                  <label className="block text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]">
                    Room name
                    <EmojiInput
                      value={form.name}
                      onChange={(name) => setForm({ ...form, name })}
                      maxLength={255}
                      className="mt-2 w-full rounded-2xl border border-[var(--muse-border)] bg-black/20 px-4 py-3 text-sm normal-case tracking-normal text-[var(--muse-text)] outline-none focus:border-canvas-primary"
                      onError={(pickerError) => setError(pickerError.message)}
                    />
                  </label>
                  <label className="block text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]">
                    Room icon
                    <EmojiInput
                      value={form.emoji ?? ""}
                      onChange={(emoji) => setForm({ ...form, emoji })}
                      placeholder="Choose an emoji"
                      className="mt-2 w-full rounded-2xl border border-[var(--muse-border)] bg-black/20 px-4 py-3 text-center text-base normal-case tracking-normal text-[var(--muse-text)] outline-none focus:border-canvas-primary"
                      onError={(pickerError) => setError(pickerError.message)}
                    />
                  </label>
                </div>

                <label className="block text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]">
                  Description
                  <EmojiInput
                    value={form.description ?? ""}
                    onChange={(description) => setForm({ ...form, description })}
                    multiline
                    rows={3}
                    className="mt-2 w-full resize-none rounded-2xl border border-[var(--muse-border)] bg-black/20 px-4 py-3 text-sm font-serif italic normal-case leading-relaxed tracking-normal text-[var(--muse-text)] outline-none focus:border-canvas-primary"
                    onError={(pickerError) => setError(pickerError.message)}
                  />
                </label>
              </div>
            </section>

            <section className="rounded-[2rem] border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6 md:p-8">
              <h2 className="mb-5 text-lg font-semibold">Atmosphere</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]">
                  Category
                  <select value={form.category ?? "workspace"} onChange={(event) => setForm({ ...form, category: event.currentTarget.value })} className="mt-2 w-full rounded-2xl border border-[var(--muse-border)] bg-[var(--muse-bg)] px-4 py-3 text-sm normal-case tracking-normal text-[var(--muse-text)]">
                    {categories.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
                  </select>
                </label>
                <label className="text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]">
                  Size
                  <select value={form.size} onChange={(event) => setForm({ ...form, size: event.currentTarget.value })} className="mt-2 w-full rounded-2xl border border-[var(--muse-border)] bg-[var(--muse-bg)] px-4 py-3 text-sm normal-case tracking-normal text-[var(--muse-text)]">
                    <option value="small">Small — Dense Grid</option>
                    <option value="medium">Medium — Carousel</option>
                    <option value="large">Large — Gallery</option>
                  </select>
                </label>
              </div>

              <fieldset className="mt-6">
                <legend className="mb-3 text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]">Room mood</legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                  {moods.map((mood) => (
                    <button
                      key={mood.id}
                      type="button"
                      aria-pressed={form.mood === mood.id}
                      onClick={() => setForm({ ...form, mood: mood.id })}
                      className={`rounded-xl border p-3 text-left transition ${form.mood === mood.id ? "border-canvas-primary bg-canvas-primary/10" : "border-[var(--muse-border)] bg-black/10 hover:bg-white/5"}`}
                    >
                      <span className="block text-lg">{mood.emoji}</span>
                      <span className="mt-1 block text-xs font-bold">{mood.label}</span>
                      <span className="mt-1 block text-[10px] leading-snug text-[var(--muse-muted)]">{mood.description}</span>
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="mt-6">
                <label htmlFor="room-tag-input" className="text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]">Tags</label>
                <div className="mt-3 flex flex-wrap gap-2">
                  {form.tags.map((tag, index) => (
                    <button key={`${tag}-${index}`} type="button" onClick={() => setForm({ ...form, tags: form.tags.filter((_, tagIndex) => tagIndex !== index) })} className="inline-flex items-center gap-1 rounded-full bg-canvas-primary/15 px-3 py-1.5 text-xs font-bold text-canvas-primary">
                      {tag} <X size={12} aria-hidden="true" />
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex gap-2">
                  <EmojiInput
                    id="room-tag-input"
                    value={tagInput}
                    onChange={setTagInput}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        addTag();
                      }
                    }}
                    placeholder="Add a tag"
                    className="w-full rounded-xl border border-[var(--muse-border)] bg-black/20 px-4 py-3 text-sm outline-none focus:border-canvas-primary"
                    onError={(pickerError) => setError(pickerError.message)}
                  />
                  <button type="button" onClick={addTag} className="shrink-0 rounded-xl bg-[var(--muse-surface-soft)] px-4 py-3 text-sm font-bold">Add</button>
                </div>
              </div>

              <label className="mt-6 flex cursor-pointer items-center gap-3 rounded-2xl border border-[var(--muse-border)] bg-black/10 p-4">
                <input type="checkbox" checked={form.notificationsEnabled} onChange={(event) => setForm({ ...form, notificationsEnabled: event.currentTarget.checked })} className="h-5 w-5 accent-canvas-primary" />
                <span>
                  <span className="block text-sm font-bold">Notifications</span>
                  <span className="mt-1 block text-xs text-[var(--muse-muted)]">Get alerts when this room gets new activity.</span>
                </span>
              </label>
            </section>

            <section className="rounded-[2rem] border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6 md:p-8">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">Room theme</h2>
                <div className="inline-flex rounded-full border border-[var(--muse-border)] bg-black/10 p-1">
                  <button type="button" aria-pressed={!useCustomColor} onClick={() => setUseCustomColor(false)} className={`rounded-full px-3 py-1.5 text-xs font-bold ${!useCustomColor ? "bg-white/10" : "text-[var(--muse-muted)]"}`}>Default</button>
                  <button type="button" aria-pressed={useCustomColor} onClick={() => setUseCustomColor(true)} className={`rounded-full px-3 py-1.5 text-xs font-bold ${useCustomColor ? "bg-white/10" : "text-[var(--muse-muted)]"}`}>Customize</button>
                </div>
              </div>
              {!useCustomColor ? (
                <div className="flex flex-wrap gap-3">
                  {palettes.map((palette) => (
                    <button
                      key={palette.name}
                      type="button"
                      aria-label={palette.label}
                      aria-pressed={form.themeColor === palette.name}
                      onClick={() => setForm({ ...form, themeColor: palette.name })}
                      className={`flex h-10 w-10 items-center justify-center rounded-full transition ${form.themeColor === palette.name ? "ring-2 ring-white ring-offset-2 ring-offset-[var(--muse-bg)]" : "hover:scale-110"}`}
                      style={{ backgroundColor: palette.hex }}
                    >
                      {form.themeColor === palette.name && <Check size={16} aria-hidden="true" />}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="space-y-5 rounded-2xl border border-[var(--muse-border)] bg-black/10 p-5">
                  <label className="block text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]">
                    Hue: {customHue}°
                    <input type="range" min="0" max="360" value={customHue} onChange={(event) => setCustomHue(Number(event.currentTarget.value))} className="mt-3 w-full accent-canvas-primary" />
                  </label>
                  <label className="block text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]">
                    Saturation: {customSaturation}%
                    <input type="range" min="0" max="100" value={customSaturation} onChange={(event) => setCustomSaturation(Number(event.currentTarget.value))} className="mt-3 w-full accent-canvas-primary" />
                  </label>
                  <label className="block text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]">
                    Lightness: {customLightness}%
                    <input type="range" min="0" max="100" value={customLightness} onChange={(event) => setCustomLightness(Number(event.currentTarget.value))} className="mt-3 w-full accent-canvas-primary" />
                  </label>
                </div>
              )}
              <div className="mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-3" role="group" aria-label="Room visibility">
                <button type="button" aria-pressed={!form.isPublic && !form.isVault} onClick={() => setForm({ ...form, isPublic: false, isVault: false })} className={`flex items-center gap-3 rounded-2xl border p-4 text-left ${!form.isPublic && !form.isVault ? "border-white/30 bg-white/10" : "border-[var(--muse-border)]"}`}>
                  <Lock size={17} aria-hidden="true" />
                  <span><span className="block text-xs font-bold uppercase tracking-wider">Private</span><span className="mt-1 block text-[10px] text-[var(--muse-muted)]">Only you can access this room.</span></span>
                </button>
                <button type="button" aria-pressed={form.isVault} onClick={() => setForm({ ...form, isPublic: false, isVault: true })} className={`flex items-center gap-3 rounded-2xl border p-4 text-left ${form.isVault ? "border-amber-400/50 bg-amber-500/10 text-amber-300" : "border-[var(--muse-border)]"}`}>
                  <Shield size={17} aria-hidden="true" />
                  <span><span className="block text-xs font-bold uppercase tracking-wider">Vault</span><span className="mt-1 block text-[10px] text-[var(--muse-muted)]">Hidden behind the vault gate.</span></span>
                </button>
                <button type="button" aria-pressed={form.isPublic} onClick={() => setForm({ ...form, isPublic: true, isVault: false })} className={`flex items-center gap-3 rounded-2xl border p-4 text-left ${form.isPublic ? "border-canvas-primary/50 bg-canvas-primary/10 text-canvas-primary" : "border-[var(--muse-border)]"}`}>
                  <Globe size={17} aria-hidden="true" />
                  <span><span className="block text-xs font-bold uppercase tracking-wider">Community</span><span className="mt-1 block text-[10px] text-[var(--muse-muted)]">Visible to others.</span></span>
                </button>
              </div>
            </section>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button type="submit" disabled={isSaving || isDeleting || !form.name.trim()} className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[var(--muse-text)] px-5 py-4 text-xs font-bold uppercase tracking-widest text-[var(--muse-bg)] disabled:opacity-50">
                <Save size={15} aria-hidden="true" />
                {isSaving ? "Saving…" : "Save changes"}
              </button>
              <a href={`/rooms/${encodeURIComponent(id)}`} className="flex items-center justify-center rounded-full border border-[var(--muse-border)] px-5 py-4 text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)] hover:text-[var(--muse-text)]">Cancel</a>
            </div>

            <section className="rounded-2xl border border-red-400/20 bg-red-950/10 p-5">
              <h2 className="font-semibold text-red-200">Delete this room</h2>
              <p className="mt-1 text-sm text-[var(--muse-muted)]">This room and its configuration will be permanently removed. Its artifacts are not deleted.</p>
              {confirmDelete ? (
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <p className="mr-auto text-sm font-semibold text-red-200">This action cannot be undone.</p>
                  <button type="button" disabled={isDeleting} onClick={() => setConfirmDelete(false)} className="rounded-xl border border-[var(--muse-border)] px-4 py-2 text-xs font-bold uppercase tracking-widest">Cancel</button>
                  <button type="button" disabled={isDeleting} onClick={() => void deleteRoom()} className="rounded-xl bg-red-500 px-4 py-2 text-xs font-bold uppercase tracking-widest text-white disabled:opacity-50">
                    <Trash2 size={14} className="mr-2 inline" aria-hidden="true" />
                    {isDeleting ? "Deleting…" : "Delete room"}
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirmDelete(true)} className="mt-4 inline-flex items-center gap-2 rounded-xl border border-red-400/30 px-4 py-2 text-xs font-bold uppercase tracking-widest text-red-300 hover:bg-red-500/10">
                  <Trash2 size={14} aria-hidden="true" /> Delete room
                </button>
              )}
            </section>
          </form>
        )}
      </div>
    </main>
  );
}
