import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Activity,
  Aperture,
  Archive,
  ArrowLeft,
  FileText,
  GitCommit,
  Globe,
  Hash,
  Layers,
  Lock,
  MessageSquare,
  Palette,
  Pin,
  Star,
  Trash2,
} from "lucide-react";
import type { MuseItem } from "../server/items";
import type { MuseRoom } from "../server/rooms";
import type { MuseThread } from "../server/threads";
import { readDemoArray, toDemoItem, toDemoThread } from "../utils/demo-storage";
import { fetchWithOfflineQueue } from "../utils/sync-queue";

export const Route = createFileRoute("/threads/$id")({ component: ThreadDetail });

type ThreadRoom = Pick<MuseRoom, "id" | "name" | "coverImage" | "customThemeHex">;

const moodStyles: Record<string, { bg: string; text: string; aura: string }> = {
  focus: { bg: "bg-indigo-500/10", text: "text-indigo-400", aura: "from-indigo-500/40 to-emerald-500/40" },
  zen: { bg: "bg-emerald-500/10", text: "text-emerald-400", aura: "from-emerald-400 to-cyan-400" },
  chaos: { bg: "bg-rose-500/10", text: "text-rose-400", aura: "from-rose-500 to-amber-500" },
  energetic: { bg: "bg-amber-500/10", text: "text-amber-400", aura: "from-amber-400 to-rose-400" },
  melancholy: { bg: "bg-violet-500/10", text: "text-violet-400", aura: "from-violet-500/40 to-indigo-500/40" },
  dreamy: { bg: "bg-sky-500/10", text: "text-sky-400", aura: "from-sky-400/40 to-indigo-400/40" },
  noir: { bg: "bg-slate-500/10", text: "text-slate-400", aura: "from-slate-800 to-black" },
  warm: { bg: "bg-orange-500/10", text: "text-orange-400", aura: "from-orange-500/40 to-amber-500/40" },
  electric: { bg: "bg-fuchsia-500/10", text: "text-fuchsia-400", aura: "from-fuchsia-500/40 to-rose-500/40" },
  minimal: { bg: "bg-gray-500/10", text: "text-gray-400", aura: "from-gray-500/20 to-transparent" },
  cosmic: { bg: "bg-purple-500/10", text: "text-purple-400", aura: "from-purple-900 to-indigo-900" },
  storm: { bg: "bg-slate-600/10", text: "text-slate-500", aura: "from-slate-600 to-slate-800" },
};

const moodEmojis: Record<string, string> = {
  focus: "🎯",
  zen: "🧘",
  chaos: "🌀",
  energetic: "⚡",
  melancholy: "🌧️",
  dreamy: "☁️",
  noir: "🖤",
  warm: "🕯️",
  electric: "💜",
  minimal: "◻️",
  cosmic: "🌌",
  storm: "🌩️",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toThreadRoom(value: unknown): ThreadRoom | null {
  if (!isRecord(value) || typeof value.id !== "string") return null;
  const name = typeof value.name === "string"
    ? value.name
    : typeof value.title === "string"
    ? value.title
    : null;
  if (!name) return null;
  return {
    id: value.id,
    name,
    coverImage: typeof value.coverImage === "string" ? value.coverImage : null,
    customThemeHex: typeof value.customThemeHex === "string"
      ? value.customThemeHex
      : null,
  };
}

async function loadThreadContext(isDemo: boolean): Promise<{
  rooms: ThreadRoom[];
  items: MuseItem[];
}> {
  if (isDemo) {
    const rooms = readDemoArray("muse_rooms_v2").flatMap((record) => {
      const room = toThreadRoom(record);
      return room ? [room] : [];
    });
    const items = readDemoArray("muse_items_v2").flatMap((record) => {
      const item = toDemoItem(record);
      return item ? [item] : [];
    });
    return { rooms, items };
  }

  const [roomsResponse, itemsResponse] = await Promise.all([
    fetch("/api/rooms", { credentials: "same-origin" }),
    fetch("/api/items", { credentials: "same-origin" }),
  ]);
  if (roomsResponse.status === 401 || itemsResponse.status === 401) {
    globalThis.location.replace("/");
    throw new Error("Your session has expired.");
  }
  if (!roomsResponse.ok) {
    throw new Error(await roomsResponse.text() || "Unable to load source rooms.");
  }
  if (!itemsResponse.ok) {
    throw new Error(await itemsResponse.text() || "Unable to load thread artifacts.");
  }
  const [roomRecords, itemRecords]: [unknown, unknown] = await Promise.all([
    roomsResponse.json(),
    itemsResponse.json(),
  ]);
  if (!Array.isArray(roomRecords) || !Array.isArray(itemRecords)) {
    throw new Error("The thread context service returned an invalid response.");
  }
  const rooms = roomRecords.flatMap((record) => {
    const room = toThreadRoom(record);
    return room ? [room] : [];
  });
  const items = itemRecords.flatMap((record) => {
    const item = toDemoItem(record);
    return item ? [item] : [];
  });
  return { rooms, items };
}

function ThreadDetail() {
  const { id } = Route.useParams();
  const [thread, setThread] = useState<MuseThread | null>(null);
  const [rooms, setRooms] = useState<ThreadRoom[]>([]);
  const [items, setItems] = useState<MuseItem[]>([]);
  const [isDemo, setIsDemo] = useState(false);
  const [activeTab, setActiveTab] = useState<"synthesis" | "artifacts">("synthesis");
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const sessionResponse = await fetch("/api/auth/session", {
          credentials: "same-origin",
        });
        if (sessionResponse.status === 401) {
          globalThis.location.replace("/");
          return;
        }
        if (!sessionResponse.ok) {
          throw new Error(await sessionResponse.text() || "Unable to load the session.");
        }
        const session = await sessionResponse.json() as { isDemo?: boolean };
        let loaded: MuseThread | null;
        if (session.isDemo) {
          loaded = readDemoArray("muse_threads_v2")
            .map(toDemoThread)
            .find((record) => record?.id === id) ?? null;
        } else {
          const response = await fetchWithOfflineQueue(
            `/api/threads/${encodeURIComponent(id)}`,
            {
            credentials: "same-origin",
            },
            "thread",
          );
          if (response.status === 401) {
            globalThis.location.replace("/");
            return;
          }
          if (!response.ok) {
            throw new Error(await response.text() || "Unable to load thread.");
          }
          loaded = toDemoThread(await response.json());
        }
        if (!active) return;
        if (!loaded) {
          setError("Thread not found.");
          return;
        }
        setThread(loaded);
        setIsDemo(session.isDemo === true);
        const context = await loadThreadContext(session.isDemo === true);
        if (!active) return;
        setRooms(context.rooms);
        setItems(context.items);
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : String(loadError));
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  const persistThreadUpdate = async (updates: Partial<MuseThread>) => {
    if (!thread) return;
    try {
      if (isDemo) {
        const records = readDemoArray("muse_threads_v2");
        let found = false;
        const updated = records.map((record) => {
          if (record.id !== id) return record;
          found = true;
          return { ...record, ...updates };
        });
        if (!found) throw new Error("Thread no longer exists.");
        globalThis.localStorage.setItem("muse_threads_v2", JSON.stringify(updated));
      } else {
        const response = await fetchWithOfflineQueue(
          `/api/threads/${encodeURIComponent(id)}`,
          {
            method: "PUT",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(updates),
          },
          "thread",
        );
        if (!response.ok) {
          throw new Error(await response.text() || "Unable to update thread.");
        }
      }
      setThread((current) =>
        current ? { ...current, ...updates, updatedAt: new Date().toISOString() } : current
      );
      setError("");
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : String(updateError));
    }
  };

  if (!thread) {
    return (
      <main className="relative flex min-h-screen flex-col items-center justify-center gap-4 overflow-hidden bg-[#0a0a0a] text-white">
        {error
          ? <p className="text-2xl font-bold tracking-tight">{error}</p>
          : <p className="text-gray-500">Loading thread...</p>}
        <a href="/threads" className="text-sm text-gray-400 underline hover:text-white">
          Back to Threads
        </a>
      </main>
    );
  }

  const mood = moodStyles[thread.mood] ?? moodStyles.focus;
  const sourceRooms = rooms.filter((room) => thread.sourceRoomIds.includes(room.id));
  const linkedItems = items.filter((item) => thread.itemIds.includes(item.id));

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#0a0a0a] pb-24 md:pb-10">
      <div
        className={`pointer-events-none fixed inset-0 bg-gradient-to-br ${mood.aura} opacity-20 blur-[140px] transition-all duration-1000`}
      />
      {error && (
        <p role="alert" className="fixed left-1/2 top-20 z-[80] -translate-x-1/2 rounded-xl border border-red-500/20 bg-black/90 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      )}

      <header className="group relative h-[45vh] min-h-[350px] w-full overflow-hidden">
        {thread.coverImage
          ? (
            <img
              src={thread.coverImage}
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.02]"
              alt=""
            />
          )
          : <div className={`absolute inset-0 ${mood.bg}`} />}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-[#0a0a0a]/40 to-transparent" />

        <div className="absolute inset-0 z-10 flex w-full flex-col justify-between p-6 md:p-10">
          <div className="flex items-center justify-between">
            <a
              href="/threads"
              aria-label="Back to Threads"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-black/40 text-white shadow-lg backdrop-blur-md transition-all hover:bg-white/10"
            >
              <ArrowLeft size={18} />
            </a>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-3 rounded-full border border-white/10 bg-white/5 px-4 py-2 backdrop-blur-md">
                <span className="text-sm">{moodEmojis[thread.mood] ?? "🎯"}</span>
                <span className={`text-[10px] font-bold uppercase tracking-widest ${mood.text}`}>
                  {thread.mood}
                </span>
              </div>
              {thread.format && (
                <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 backdrop-blur-md md:flex">
                  <FileText size={12} className="text-gray-400" />
                  <span className="text-[10px] font-bold uppercase tracking-widest text-white">
                    {thread.format}
                  </span>
                </div>
              )}
              {thread.depth && (
                <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 backdrop-blur-md md:flex">
                  <Layers size={12} className="text-gray-400" />
                  <span className="text-[10px] font-bold uppercase tracking-widest text-white">
                    {thread.depth}
                  </span>
                </div>
              )}
              <div className="hidden items-center gap-3 rounded-full border border-white/10 bg-white/5 px-4 py-2 backdrop-blur-md md:flex">
                <Activity size={14} className={mood.text} />
                <span className="text-[10px] font-bold uppercase tracking-widest text-white">
                  {thread.sourceRoomIds.length} Rooms
                </span>
              </div>

              <div className="ml-1 flex items-center gap-2 border-l border-white/10 pl-3">
                <button
                  type="button"
                  aria-label={thread.isFavorited ? "Remove favorite" : "Add favorite"}
                  aria-pressed={thread.isFavorited}
                  onClick={() => void persistThreadUpdate({ isFavorited: !thread.isFavorited })}
                  className={`flex h-9 w-9 items-center justify-center rounded-full border shadow-lg backdrop-blur-md ${
                    thread.isFavorited
                      ? "border-amber-500/40 bg-amber-500/10 text-amber-500"
                      : "border-white/10 bg-black/50 text-gray-400 hover:text-white"
                  }`}
                >
                  <Star size={14} fill={thread.isFavorited ? "currentColor" : "transparent"} />
                </button>
                <button
                  type="button"
                  aria-label={thread.isPinned ? "Unpin thread" : "Pin thread"}
                  aria-pressed={thread.isPinned}
                  onClick={() => void persistThreadUpdate({ isPinned: !thread.isPinned })}
                  className={`flex h-9 w-9 items-center justify-center rounded-full border shadow-lg backdrop-blur-md ${
                    thread.isPinned
                      ? "border-blue-500/40 bg-blue-500/10 text-blue-500"
                      : "border-white/10 bg-black/50 text-gray-400 hover:text-white"
                  }`}
                >
                  <Pin size={14} fill={thread.isPinned ? "currentColor" : "transparent"} />
                </button>
                <button
                  type="button"
                  aria-label={thread.isArchived ? "Unarchive thread" : "Archive thread"}
                  aria-pressed={thread.isArchived}
                  onClick={() => void persistThreadUpdate({ isArchived: !thread.isArchived })}
                  className={`flex h-9 w-9 items-center justify-center rounded-full border shadow-lg backdrop-blur-md ${
                    thread.isArchived
                      ? "border-gray-500/40 bg-gray-500/10 text-gray-400"
                      : "border-white/10 bg-black/50 text-gray-400 hover:text-white"
                  }`}
                >
                  <Archive size={14} />
                </button>
              </div>

              <button
                type="button"
                aria-label={thread.isPublic ? "Make thread private" : "Make thread public"}
                aria-pressed={thread.isPublic}
                onClick={() => void persistThreadUpdate({ isPublic: !thread.isPublic })}
                className={`flex items-center gap-2 rounded-full border px-3.5 py-2 text-[11px] font-bold uppercase tracking-widest shadow-lg backdrop-blur-md transition-all ${
                  thread.isPublic
                    ? "border-white/20 bg-white/10 text-white"
                    : "border-black/40 bg-black/50 text-gray-400"
                }`}
              >
                {thread.isPublic
                  ? <><Globe size={12} className={mood.text} /> Public</>
                  : <><Lock size={12} /> Private</>}
              </button>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-[2.5rem] border border-white/10 bg-black/40 p-8 backdrop-blur-xl md:p-10">
            <div className="relative z-10">
              <h1 className="mb-4 text-4xl font-bold tracking-tight text-white drop-shadow-2xl md:text-6xl">
                {thread.title}
              </h1>
              <p className="max-w-none font-serif text-lg italic leading-relaxed text-gray-300 md:text-xl">
                {thread.description}
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="relative z-10 -mt-8 w-full max-w-none p-6 md:p-10">
        <div className="mb-12 flex items-center gap-6">
          <button
            type="button"
            onClick={() => setActiveTab("synthesis")}
            className={`flex items-center gap-3 rounded-2xl px-8 py-4 text-[11px] font-bold uppercase tracking-widest transition-all ${
              activeTab === "synthesis"
                ? "scale-105 bg-white text-black shadow-2xl"
                : "border border-white/10 bg-white/5 text-gray-500 hover:text-white"
            }`}
          >
            <GitCommit size={16} /> Synthesis Hub
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("artifacts")}
            className={`flex items-center gap-3 rounded-2xl px-8 py-4 text-[11px] font-bold uppercase tracking-widest transition-all ${
              activeTab === "artifacts"
                ? "scale-105 bg-white text-black shadow-2xl"
                : "border border-white/10 bg-white/5 text-gray-500 hover:text-white"
            }`}
          >
            <Layers size={16} /> Woven Artifacts ({linkedItems.length})
          </button>

          <div className="ml-auto flex items-center gap-3">
            <button
              type="button"
              aria-label="Toggle palette"
              aria-pressed={isPaletteOpen}
              onClick={() => setIsPaletteOpen((open) => !open)}
              className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-gray-500 transition-all hover:text-white"
            >
              <Palette size={20} />
            </button>
            <button
              type="button"
              className="rounded-2xl bg-white px-8 py-4 text-[11px] font-bold uppercase tracking-widest text-black shadow-xl transition-all hover:-translate-y-1"
            >
              Export Pattern
            </button>
          </div>
        </div>

        {activeTab === "synthesis"
          ? (
            <div className="space-y-12">
              <section className="relative overflow-hidden rounded-[3rem] border border-white/5 bg-white/[0.02] p-10 shadow-2xl md:p-12">
                <div className="pointer-events-none absolute right-0 top-0 h-full w-1/3 bg-canvas-primary/5 blur-[100px]" />
                <div className="relative z-10 space-y-10">
                  <div className="flex items-center justify-between">
                    <h2 className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.4em] text-gray-500">
                      <Layers size={14} className="text-canvas-primary" /> Synthesis Web
                    </h2>
                    <div className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-1.5">
                      <Aperture size={12} className="text-emerald-500" />
                      <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-500">
                        {thread.synthesisScore}% Resonance
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-center justify-center gap-12 py-10 md:flex-row">
                    {sourceRooms.map((room) => (
                      <div key={room.id} className="group relative">
                        <div className="relative flex h-32 w-32 items-center justify-center overflow-hidden rounded-[2.5rem] border border-white/10 bg-black/40 shadow-2xl transition-all duration-700 group-hover:scale-110 group-hover:border-canvas-primary/40">
                          {room.coverImage
                            ? (
                              <img
                                src={room.coverImage}
                                className="h-full w-full object-cover opacity-40 transition-opacity group-hover:opacity-60"
                                alt=""
                              />
                            )
                            : (
                              <div
                                className="h-full w-full"
                                style={{
                                  background: room.customThemeHex
                                    ? `linear-gradient(135deg, ${room.customThemeHex}40, transparent)`
                                    : undefined,
                                }}
                              />
                            )}
                          <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center">
                            <Hash size={20} className="mb-2 text-gray-500" />
                            <p className="text-[9px] font-bold uppercase leading-tight tracking-widest text-white">
                              {room.name}
                            </p>
                          </div>
                        </div>
                        <div className="pointer-events-none absolute left-full top-1/2 hidden h-px w-12 bg-gradient-to-r from-canvas-primary/40 to-transparent md:block" />
                      </div>
                    ))}

                    <div className="relative">
                      <div className="flex h-40 w-40 animate-[spin_40s_linear_infinite] items-center justify-center rounded-full border-2 border-dashed border-canvas-primary/40">
                        <div className="h-32 w-32 rounded-full border border-canvas-primary/20" />
                      </div>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="flex h-24 w-24 items-center justify-center rounded-3xl border border-canvas-primary/40 bg-canvas-primary/20 shadow-[0_0_80px_rgba(99,102,241,0.3)]">
                          <GitCommit size={40} className="text-canvas-primary" />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-[2.5rem] border border-white/5 bg-white/[0.02] p-8 backdrop-blur-sm">
                    <h3 className="mb-4 text-[9px] font-bold uppercase tracking-widest text-gray-600">
                      Master Thesis Pattern
                    </h3>
                    <p className="font-serif text-xl italic leading-relaxed text-gray-200 md:text-2xl">
                      "{thread.thesis}"
                    </p>
                  </div>

                  <div className="flex flex-col gap-4 sm:flex-row">
                    <button
                      type="button"
                      className="flex-1 rounded-2xl bg-white py-4 text-[11px] font-bold uppercase tracking-widest text-black shadow-xl transition-all hover:bg-gray-200"
                    >
                      Publish to Collective
                    </button>
                    <button
                      type="button"
                      className="flex-1 rounded-2xl border border-white/10 bg-white/5 py-4 text-[11px] font-bold uppercase tracking-widest text-white transition-all hover:bg-white/10"
                    >
                      Analyze New Connections
                    </button>
                  </div>
                </div>
              </section>

              <div className="flex gap-8 overflow-x-auto pb-4">
                <section className="relative min-w-[760px] flex-[1.6] flex-shrink-0 overflow-hidden rounded-[3.5rem] border border-white/5 bg-white/[0.02] p-12">
                  <div className="absolute left-0 top-0 h-1 w-full bg-gradient-to-r from-transparent via-canvas-primary/40 to-transparent" />
                  <h3 className="mb-10 flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.4em] text-gray-500">
                    <MessageSquare size={14} /> Contemplation Pulse
                  </h3>
                  <p className="mb-12 font-serif text-3xl italic leading-relaxed text-white md:text-4xl">
                    "If we accept that <span className={mood.text}>Raw Materials</span> are the core of digital sovereignty, how does this redefine our interaction with social signals?"
                  </p>
                  <div className="flex flex-wrap gap-4">
                    {["Explore Contradictions", "Find Parallel Patterns", "Deepen Thesis"].map((action) => (
                      <button
                        key={action}
                        type="button"
                        className="rounded-full border border-white/10 bg-white/5 px-6 py-3 text-[9px] font-bold uppercase tracking-widest text-gray-500 transition-all hover:text-white"
                      >
                        {action}
                      </button>
                    ))}
                  </div>
                </section>

                <section className="flex min-w-[320px] flex-[0.7] flex-shrink-0 flex-col justify-center rounded-[3.5rem] border border-white/5 bg-black/40 p-10 text-center">
                  <Aperture size={40} className="mx-auto mb-6 text-canvas-primary" />
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-gray-500">
                    Synthesis Resonance
                  </p>
                  <p className="mb-8 text-5xl font-bold text-white">{thread.synthesisScore}%</p>
                  <p className="font-serif text-sm italic leading-relaxed text-gray-400">
                    This thread is highly cohesive. The signals from your rooms are forming a unified cognitive pattern.
                  </p>
                </section>
              </div>
            </div>
          )
          : (
            <div className="relative mx-auto max-w-4xl py-12">
              <div className="absolute bottom-0 left-[39px] top-0 w-0.5 -translate-x-1/2 bg-gradient-to-b from-transparent via-white/20 to-transparent md:left-1/2" />
              <div className="space-y-16">
                {linkedItems.map((item, index) => (
                  <div
                    key={item.id}
                    className={`group relative flex flex-row items-center gap-8 md:gap-16 ${
                      index % 2 === 0 ? "md:flex-row-reverse" : "md:flex-row"
                    }`}
                  >
                    <div className="absolute left-[39px] z-10 h-4 w-4 -translate-x-1/2 rounded-full border-2 border-white/20 bg-[#0a0a0a] shadow-[0_0_20px_rgba(255,255,255,0.1)] transition-all duration-300 group-hover:scale-150 group-hover:border-white group-hover:shadow-[0_0_30px_rgba(255,255,255,0.4)] md:left-1/2" />
                    <div
                      className={`absolute top-1/2 z-0 hidden h-px w-8 bg-white/20 md:block ${
                        index % 2 === 0 ? "right-1/2 mr-2" : "left-1/2 ml-2"
                      }`}
                    />
                    <div className="flex-1" />
                    <div className="z-20 w-full flex-1 pl-24 md:pl-0">
                      <article className="overflow-hidden rounded-[2.5rem] border border-white/5 bg-[#111] shadow-black/50 transition-all duration-500 hover:-translate-y-1 hover:border-white/20 hover:shadow-2xl">
                        <div className="relative flex h-40 items-center justify-center overflow-hidden bg-white/5">
                          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-700">
                            Artifact Node
                          </p>
                          <div className="absolute left-4 top-4 rounded-lg border border-white/10 bg-black/60 px-2.5 py-1 text-[8px] font-bold uppercase tracking-widest text-white">
                            From {rooms.find((room) => room.id === item.roomId)?.name}
                          </div>
                        </div>
                        <div className="p-7">
                          <h3 className="mb-4 line-clamp-2 text-lg font-bold text-white">{item.title}</h3>
                          <p className="mb-6 line-clamp-3 font-serif text-sm italic text-gray-500">
                            "{item.note}"
                          </p>
                          <div className="flex items-center justify-between border-t border-white/5 pt-5">
                            <span className="text-[9px] font-bold uppercase tracking-widest text-gray-700">
                              Sovereign Data
                            </span>
                            <button
                              type="button"
                              aria-label={`Remove ${item.title} from thread`}
                              onClick={() =>
                                void persistThreadUpdate({
                                  itemIds: thread.itemIds.filter((itemId) => itemId !== item.id),
                                })}
                              className="flex h-8 w-8 items-center justify-center rounded-full text-gray-700 transition-all hover:bg-rose-500/10 hover:text-rose-400 group-hover:opacity-100 md:opacity-0"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      </article>
                    </div>
                  </div>
                ))}
                {linkedItems.length === 0 && (
                  <p className="rounded-[2.5rem] border border-dashed border-white/10 py-16 text-center text-gray-500">
                    No artifacts are linked to this thread.
                  </p>
                )}
              </div>
            </div>
          )}
      </main>
    </div>
  );
}
