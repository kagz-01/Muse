import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Archive,
  BarChart3,
  BookOpen,
  Globe,
  Lightbulb,
  Lock,
  Link2,
  Plus,
  Pin,
  Search,
  Sparkles,
  Star,
  Trash2,
  Zap,
} from "lucide-react";
import ConfirmDeleteModal from "../components/modals/ConfirmDeleteModal";
import type { MuseJournalEntry } from "../server/journal";
import { readDemoArray, toDemoJournalEntry } from "../utils/demo-storage";
import { fetchWithOfflineQueue } from "../utils/sync-queue";

export const Route = createFileRoute("/journal")({ component: JournalRoute });

const moods = ["reflective", "grounded", "charged", "anxious", "custom"];

const moodStyles: Record<string, { label: string; hex: string }> = {
  reflective: { label: "Reflective", hex: "#8b5cf6" },
  grounded: { label: "Grounded", hex: "#10b981" },
  charged: { label: "Charged", hex: "#06b6d4" },
  anxious: { label: "Anxious", hex: "#f43f5e" },
  custom: { label: "Custom", hex: "#6b7280" },
};

function timeFormat(value: MuseJournalEntry["updatedAt"]): string {
  const timestamp = value instanceof Date
    ? value.getTime()
    : Date.parse(String(value ?? ""));
  if (!Number.isFinite(timestamp)) return "";
  const minutes = Math.floor((Date.now() - timestamp) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function JournalRoute() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  return pathname.startsWith("/journal/") ? <Outlet /> : <JournalPage />;
}

function demoEntryRecord(entry: MuseJournalEntry) {
  return {
    id: entry.id,
    body: entry.rawThought,
    mood: entry.mood ?? "reflective",
    customMood: entry.customMood,
    tags: entry.tags,
    linkedItemIds: entry.linkedItemIds,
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
  const [search, setSearch] = useState("");
  const [moodFilter, setMoodFilter] = useState("all");
  const [visibilityFilter, setVisibilityFilter] = useState("all");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [filterType, setFilterType] = useState<
    "all" | "reflections" | "synthesis"
  >("all");
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [customFilterInput, setCustomFilterInput] = useState("");
  const [error, setError] = useState("");
  const [isDemo, setIsDemo] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<MuseJournalEntry | null>(
    null,
  );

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
            setEntries(local);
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
            entry !== null
          ));
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : String(loadError));
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const filteredEntries = useMemo(() => {
    const query = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (favoritesOnly && !entry.isFavorited) return false;
      if (moodFilter !== "all" && entry.mood !== moodFilter &&
        !(entry.mood === "custom" && entry.customMood === moodFilter)) return false;
      if (visibilityFilter === "public" && !entry.isPublic) return false;
      if (visibilityFilter === "private" && entry.isPublic) return false;
      if (filterType === "synthesis" && entry.type !== "synthesis") return false;
      if (filterType === "reflections" && entry.type === "synthesis") return false;
      if (query && !entry.rawThought.toLowerCase().includes(query) &&
        !entry.tags.some((tag) => tag.toLowerCase().includes(query))) return false;
      return true;
    });
  }, [
    entries,
    favoritesOnly,
    filterType,
    moodFilter,
    search,
    visibilityFilter,
  ]);

  const customMoods = useMemo(() => Array.from(new Set(entries.flatMap((entry) =>
    entry.mood === "custom" && entry.customMood ? [entry.customMood] : []
  ))), [entries]);

  const createEntry = async () => {
    if (isCreating) return;
    setIsCreating(true);
    setError("");
    const rawThought = "New reflection...";
    try {
      if (isDemo) {
        const timestamp = new Date();
        const id = `demo-journal-${globalThis.crypto?.randomUUID?.() ?? Date.now()}`;
        const record = {
          id,
          body: rawThought,
          mood: "reflective",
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
        globalThis.location.assign(`/journal/${encodeURIComponent(mapped.id)}`);
      } else {
        const response = await fetchWithOfflineQueue("/api/journal", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rawThought,
            mood: "reflective",
            isPublic: false,
            tags: [],
          }),
        }, "journal");
        if (!response.ok) throw new Error(await response.text() || "Unable to save journal entry.");
        const result = await response.json() as { entry: unknown };
        const mapped = toDemoJournalEntry(result.entry, "");
        if (!mapped) throw new Error("The saved journal entry is invalid.");
        globalThis.location.assign(`/journal/${encodeURIComponent(mapped.id)}`);
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : String(saveError));
    } finally {
      setIsCreating(false);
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
      ));
      return;
    }
    const response = await fetchWithOfflineQueue(
      `/api/journal/${encodeURIComponent(entry.id)}`,
      {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        isFavorited: next.isFavorited,
        isPinned: next.isPinned,
        isArchived: next.isArchived,
      }),
      },
      "journal",
    );
    if (!response.ok) throw new Error(await response.text() || "Unable to update journal entry.");
    setEntries((current) => current.map((item) =>
      item.id === entry.id ? next : item
    ));
  };

  const deleteEntry = async (entry: MuseJournalEntry) => {
    try {
      if (isDemo) {
        const remaining = readDemoArray("muse_journal_v2").filter((item) =>
          !(typeof item === "object" && item !== null &&
            "id" in item && item.id === entry.id)
        );
        globalThis.localStorage.setItem(
          "muse_journal_v2",
          JSON.stringify(remaining),
        );
      } else {
        const response = await fetchWithOfflineQueue(
          `/api/journal/${encodeURIComponent(entry.id)}`,
          { method: "DELETE", credentials: "same-origin" },
          "journal",
        );
        if (!response.ok) {
          throw new Error(await response.text() || "Unable to delete journal entry.");
        }
      }
      setEntries((current) => current.filter((item) => item.id !== entry.id));
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : String(deleteError),
      );
    }
  };

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0a0a0a] text-white">
        <div
          role="status"
          aria-label="Loading journal"
          className="h-10 w-10 animate-spin rounded-full border-4 border-violet-500/20 border-t-violet-500"
        />
      </main>
    );
  }

  if (entries.length === 0) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[#0a0a0a] px-6 pb-12 text-center text-white">
        <div className="mb-8 flex h-20 w-20 items-center justify-center rounded-full border border-violet-500/20 bg-violet-500/10 text-3xl shadow-[0_0_80px_rgba(139,92,246,0.1)]">
          📖
        </div>
        <h1 className="mb-3 text-3xl font-bold">No reflections yet</h1>
        <p className="mb-8 max-w-md font-serif text-base italic leading-relaxed text-gray-400">
          Your journal is empty. The blank page is waiting—it&apos;s the most
          honest moment before thought becomes pattern.
        </p>
        {error && <p role="alert" className="mb-5 text-sm text-red-300">{error}</p>}
        <button
          type="button"
          disabled={isCreating}
          onClick={() => void createEntry()}
          className="flex items-center gap-3 rounded-full bg-white px-10 py-5 text-sm font-bold uppercase tracking-widest text-black shadow-[0_0_40px_rgba(255,255,255,0.2)] transition-all hover:-translate-y-0.5 hover:shadow-[0_0_60px_rgba(255,255,255,0.4)] disabled:opacity-50"
        >
          {isCreating ? "Creating…" : "Write your first entry"}
          <span aria-hidden="true">➜</span>
        </button>
      </main>
    );
  }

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
          <button
            type="button"
            disabled={isCreating}
            onClick={() => void createEntry()}
            className="mt-10 flex items-center gap-2 rounded-full bg-white px-10 py-5 text-[11px] font-bold uppercase tracking-[0.2em] text-black transition-all hover:-translate-y-1 hover:shadow-[0_0_40px_rgba(255,255,255,0.2)] disabled:opacity-50"
          >
            <Plus size={18} />
            {isCreating ? "Creating…" : "New Journal Entry"}
          </button>
        </section>

        <div className="mt-8 space-y-6 px-0 md:px-1">
          <label className="flex max-w-2xl items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-5 font-serif italic">
            <Search size={20} className="text-gray-600" />
            <input
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
              placeholder="Search raw thoughts, patterns, depths..."
              className="w-full bg-transparent text-lg text-white outline-none placeholder:text-gray-700"
            />
          </label>

          <div className="flex flex-wrap items-center gap-3">
            {([
              ["all", "All", null],
              ["public", "Public", Globe],
              ["private", "Private", Lock],
            ] as const).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                onClick={() => setVisibilityFilter(value)}
                className={`flex items-center gap-2 rounded-full border px-4 py-2.5 text-[11px] font-bold uppercase tracking-widest transition-all ${
                  visibilityFilter === value
                    ? "border-canvas-primary/50 bg-canvas-primary/20 text-canvas-primary"
                    : "border-white/10 bg-white/5 text-gray-500 hover:border-white/25"
                }`}
              >
                {Icon && <Icon size={12} />} {label}
              </button>
            ))}
            <span className="h-6 w-px bg-white/5" />
            <button
              type="button"
              aria-pressed={favoritesOnly}
              onClick={() => setFavoritesOnly((value) => !value)}
              className={`flex items-center gap-2 rounded-full border px-4 py-2.5 text-[11px] font-bold uppercase tracking-widest transition-all ${
                favoritesOnly
                  ? "border-amber-500/40 bg-amber-500/20 text-amber-400"
                  : "border-white/10 bg-white/5 text-gray-500"
              }`}
            >
              <Star size={12} /> Favorites
            </button>
            <button
              type="button"
              aria-pressed={showHeatmap}
              onClick={() => setShowHeatmap((value) => !value)}
              className={`flex items-center gap-2 rounded-full border px-4 py-2.5 text-[11px] font-bold uppercase tracking-widest transition-all ${
                showHeatmap
                  ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-400"
                  : "border-white/10 bg-white/5 text-gray-500"
              }`}
            >
              <BarChart3 size={12} /> Heatmap
            </button>
            <span className="h-6 w-px bg-white/5" />
            {([
              ["reflections", "Reflections", BookOpen],
              ["synthesis", "Synthesis", Zap],
            ] as const).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                onClick={() =>
                  setFilterType((current) => current === value ? "all" : value)}
                className={`flex items-center gap-2 rounded-full border px-4 py-2.5 text-[11px] font-bold uppercase tracking-widest transition-all ${
                  filterType === value
                    ? "border-blue-500/40 bg-blue-500/20 text-blue-400"
                    : "border-white/10 bg-white/5 text-gray-500"
                }`}
              >
                <Icon size={12} /> {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setMoodFilter("all")}
              className={`rounded-full border px-4 py-2 text-[10px] font-bold uppercase tracking-widest ${
                moodFilter === "all"
                  ? "border-white bg-white text-black"
                  : "border-white/10 bg-white/5 text-gray-500"
              }`}
            >
              All Moods
            </button>
            {moods.filter((value) => value !== "custom").map((value) => (
              <button
                key={value}
                type="button"
                onClick={() =>
                  setMoodFilter((current) => current === value ? "all" : value)}
                className={`rounded-full border px-4 py-2 text-[10px] font-bold uppercase tracking-widest ${
                  moodFilter === value
                    ? "border-white bg-white text-black"
                    : "border-white/10 bg-white/5 text-gray-500"
                }`}
              >
                {moodStyles[value].label}
              </button>
            ))}
            {customMoods.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() =>
                  setMoodFilter((current) => current === value ? "all" : value)}
                className={`rounded-full border px-4 py-2 text-[10px] font-bold uppercase tracking-widest ${
                  moodFilter === value
                    ? "border-white bg-white text-black"
                    : "border-white/10 bg-white/5 text-gray-500"
                }`}
              >
                {value}
              </button>
            ))}
            <label className="flex w-48 items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-3 py-2">
              <Sparkles size={14} className="text-violet-400/60" />
              <input
                value={customFilterInput}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setCustomFilterInput(value);
                  setMoodFilter(value.trim() || "all");
                }}
                placeholder="Custom mood..."
                className="w-full bg-transparent font-mono text-sm text-white outline-none placeholder:text-gray-500"
              />
            </label>
          </div>

          {showHeatmap && (
            <div className="rounded-2xl border border-emerald-500/10 bg-emerald-500/[0.03] p-4">
              <div className="mb-3 flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                <BarChart3 size={12} /> Reflection heatmap
              </div>
              <div className="grid grid-cols-7 gap-2">
                {Array.from({ length: 21 }, (_, index) => (
                  <span
                    key={index}
                    className={`h-3 rounded-sm ${
                      (index + entries.length) % 4 === 0
                        ? "bg-emerald-400/70"
                        : (index + entries.length) % 3 === 0
                        ? "bg-emerald-400/35"
                        : "bg-white/5"
                    }`}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {error && <p role="alert" className="mt-6 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredEntries.map((entry) => (
            (() => {
              const mood = entry.mood ?? "reflective";
              const config = moodStyles[mood] ?? moodStyles.reflective;
              const firstLine = entry.rawThought.split(/\r?\n/, 1)[0].trim();
              const titleLine = entry.rawThought.startsWith("#")
                ? firstLine.replace("#", "").trim()
                : firstLine;
              const title = titleLine.length > 40
                ? `${titleLine.slice(0, 40)}...`
                : titleLine;
              const moodLabel = mood === "custom" && entry.customMood
                ? entry.customMood
                : config.label;
              const wordCount = entry.rawThought.trim()
                .split(/\s+/)
                .filter(Boolean).length;
              return (
                <article
                  key={entry.id}
                  className="group relative flex h-full min-h-[300px] cursor-pointer flex-col overflow-hidden rounded-[2.5rem] border p-8 shadow-xl transition-all duration-300 hover:scale-[1.02] hover:shadow-2xl"
                  style={{
                    backgroundColor: `${config.hex}15`,
                    borderColor: `${config.hex}44`,
                    backgroundImage: `linear-gradient(135deg, ${config.hex}22 0%, ${config.hex}11 100%)`,
                  }}
                  onClick={() =>
                    globalThis.location.assign(`/journal/${encodeURIComponent(entry.id)}`)}
                >
                  <div
                    className="pointer-events-none absolute inset-0 opacity-0 transition-opacity group-hover:opacity-20"
                    style={{
                      background: `radial-gradient(circle at 30% 30%, ${config.hex}33)`,
                    }}
                  />
                  <div className="relative z-10 flex h-full flex-col">
                    <div className="mb-4 flex items-start justify-between">
                      <div>
                        <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400">
                          {moodLabel}
                        </p>
                        <div className="flex items-center gap-2">
                          <p className="text-[9px] font-bold uppercase tracking-[0.2em] opacity-60">
                            {entry.isPublic ? "Public" : "Private"}
                          </p>
                            {entry.isArchived && (
                              <>
                                <span className="text-gray-600">•</span>
                                <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-gray-400">
                                  Archived
                                </p>
                              </>
                            )}
                          {entry.type === "synthesis" && (
                            <>
                              <span className="text-gray-600">•</span>
                              <Zap size={10} className="text-orange-400" />
                            </>
                          )}
                          {!entry.rawThought.trim() && (
                            <>
                              <span className="text-gray-600">•</span>
                              <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-amber-400">
                                Draft
                              </p>
                            </>
                          )}
                          <span className="text-gray-600">•</span>
                          <p className="text-[9px] font-mono text-gray-500">
                            {timeFormat(entry.updatedAt)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={entry.isFavorited ? "Remove favorite" : "Favorite"}
                          onClick={(event) => {
                            event.stopPropagation();
                            void updateEntry(entry, { isFavorited: !entry.isFavorited });
                          }}
                          className={`flex h-8 w-8 items-center justify-center rounded-full transition-all ${
                            entry.isFavorited
                              ? "bg-amber-500/10 text-amber-500"
                              : "text-gray-500 hover:bg-white/10 hover:text-white"
                          }`}
                        >
                          <Star size={14} fill={entry.isFavorited ? "currentColor" : "none"} />
                        </button>
                        <button
                          type="button"
                          aria-label={entry.isPinned ? "Unpin" : "Pin"}
                          onClick={(event) => {
                            event.stopPropagation();
                            void updateEntry(entry, { isPinned: !entry.isPinned });
                          }}
                          className={`flex h-8 w-8 items-center justify-center rounded-full transition-all ${
                            entry.isPinned
                              ? "bg-blue-500/10 text-blue-500"
                              : "text-gray-500 hover:bg-white/10 hover:text-white"
                          }`}
                        >
                          <Pin size={14} fill={entry.isPinned ? "currentColor" : "none"} />
                        </button>
                        <button
                          type="button"
                          aria-label={entry.isArchived ? "Unarchive entry" : "Archive entry"}
                          onClick={(event) => {
                            event.stopPropagation();
                            void updateEntry(entry, { isArchived: !entry.isArchived });
                          }}
                          className={`flex h-8 w-8 items-center justify-center rounded-full ${
                            entry.isArchived
                              ? "bg-gray-500/20 text-gray-300"
                              : "text-gray-500 hover:bg-white/10 hover:text-white"
                          }`}
                        >
                          <Archive size={14} />
                        </button>
                        <button
                          type="button"
                          aria-label="Delete entry"
                          onClick={(event) => {
                            event.stopPropagation();
                            setPendingDelete(entry);
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-gray-600 hover:bg-red-500/10 hover:text-red-400"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    <h3 className="mb-3 line-clamp-2 text-xl font-bold leading-tight tracking-tight text-white">
                      {title || <span className="italic opacity-40">Empty depth</span>}
                    </h3>
                    <p className="mb-auto line-clamp-3 font-serif text-sm italic leading-relaxed text-gray-300 opacity-80">
                      {entry.rawThought.replace(/\r?\n+/g, " ").trim()}
                    </p>
                    <div className="mt-6 border-t border-white/10 pt-6">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-widest opacity-70">
                          {wordCount} words
                        </span>
                        <span
                          className="rounded-full bg-white/10 px-3 py-1 text-[10px] font-bold"
                          style={{ color: config.hex }}
                        >
                          {moodLabel}
                        </span>
                      </div>
                      {entry.linkedItemIds.length > 0 && (
                        <div className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-widest opacity-60">
                          <Link2 size={12} />
                          {entry.linkedItemIds.length} artifacts
                        </div>
                      )}
                      {entry.tags.length > 0 && (
                        <div className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-widest opacity-60">
                          <Lightbulb size={12} />
                          {entry.tags.slice(0, 3).join(", ")}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })()
          ))}
          {!error && filteredEntries.length === 0 && (
            <div className="col-span-full rounded-[2rem] border border-dashed border-white/10 px-6 py-16 text-center">
              <p className="font-serif text-lg italic text-gray-400">The page is quiet. Capture a thought or adjust the filters.</p>
            </div>
          )}
        </div>
      </div>
      <ConfirmDeleteModal
        isOpen={pendingDelete !== null}
        title="Delete Journal Entry?"
        description="This entry will be permanently removed from your vault. This action cannot be undone."
        onConfirm={() => {
          if (pendingDelete) void deleteEntry(pendingDelete);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </main>
  );
}
