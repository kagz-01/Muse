import { useEffect, useMemo, useState, type FormEvent } from "react";
import * as Icons from "lucide-react";
import CreateRoomModal from "./CreateRoomModal";
import CreateThreadModal from "./CreateThreadModal";
import { readDemoArray } from "../../utils/demo-storage";
import { getDemoArraySeed } from "../../utils/demo-seeds";
import { fetchWithOfflineQueue } from "../../utils/sync-queue";

interface RoomSummary {
  id: string;
  name: string;
  description?: string | null;
  count: number;
}

interface LocalItem {
  id: string;
  roomId: string;
  title: string;
  sourceUrl: string;
  note: string;
  isPublic: boolean;
  createdAt: string;
  dataProvenance: {
    platform: string;
    extractedAt: string;
    integrityHash: string;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readStoredArray(key: string): unknown[] {
  return readDemoArray(key);
}

function readLocalRooms(): RoomSummary[] {
  return readStoredArray("muse_rooms_v2").filter(
    (room): room is RoomSummary =>
      isRecord(room) && typeof room.id === "string" &&
      typeof room.name === "string",
  );
}

function getLocalItemCountByRoom(): Map<string, number> {
  const items = readStoredArray("muse_items_v2");
  const seededItemIds = new Set(
    (getDemoArraySeed("muse_items_v2") ?? []).flatMap((item) =>
      typeof item.id === "string" ? [item.id] : []
    ),
  );
  const counts = new Map<string, number>();
  for (const item of items) {
    if (
      !isRecord(item) || typeof item.roomId !== "string" ||
      (typeof item.id === "string" && seededItemIds.has(item.id))
    ) continue;
    counts.set(item.roomId, (counts.get(item.roomId) ?? 0) + 1);
  }
  return counts;
}

function makeId(prefix: string): string {
  const id = globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${id}`;
}

function toSource(value: string): { title: string; sourceUrl: string } {
  const trimmed = value.trim();
  try {
    const url = new URL(trimmed);
    if (url.protocol === "http:" || url.protocol === "https:") {
      return { title: url.hostname, sourceUrl: trimmed };
    }
  } catch {
    // Treat free-form thoughts as searchable quick notes.
  }
  return {
    title: "Quick Note",
    sourceUrl: `https://google.com/search?q=${encodeURIComponent(trimmed)}`,
  };
}

export default function CreateHub() {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState("");
  const [isDemo, setIsDemo] = useState(false);
  const [isLoadingRooms, setIsLoadingRooms] = useState(true);
  const [demoItemsRevision, setDemoItemsRevision] = useState(0);
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [showCreateThread, setShowCreateThread] = useState(false);
  const [seedUrl, setSeedUrl] = useState("");
  const [seedIsPublic, setSeedIsPublic] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const [seedSuccess, setSeedSuccess] = useState(false);
  const [isCreatingJournal, setIsCreatingJournal] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const [sessionResponse, roomsResponse] = await Promise.all([
          fetch("/api/auth/session", {
            credentials: "same-origin",
            signal: controller.signal,
          }),
          fetch("/api/rooms", {
            credentials: "same-origin",
            signal: controller.signal,
          }),
        ]);
        if (sessionResponse.status === 401 || roomsResponse.status === 401) {
          globalThis.location.replace("/");
          return;
        }
        if (!sessionResponse.ok) {
          throw new Error(`Session request failed (${sessionResponse.status}).`);
        }
        if (!roomsResponse.ok) {
          throw new Error(await roomsResponse.text() || "Unable to load rooms.");
        }
        const session = await sessionResponse.json() as { isDemo?: boolean };
        const apiRooms: unknown = await roomsResponse.json();
        if (!Array.isArray(apiRooms) ||
          !apiRooms.every((room) => isRecord(room) &&
            typeof room.id === "string" && typeof room.name === "string")) {
          throw new Error("The room list returned an invalid response.");
        }
        const demo = session.isDemo === true;
        const localRooms = demo ? readLocalRooms() : [];
        const merged = [
          ...localRooms,
          ...apiRooms.filter((room) =>
            !localRooms.some((localRoom) => localRoom.id === room.id)
          ),
        ] as RoomSummary[];
        if (!controller.signal.aborted) {
          setIsDemo(demo);
          setRooms(merged);
          setSelectedRoomId((current) => current || merged[0]?.id || "");
        }
      } catch (loadError) {
        if (controller.signal.aborted) return;
        console.error("Unable to load the Create Hub.", loadError);
        setError(
          loadError instanceof Error ? loadError.message : "Unable to load rooms.",
        );
      } finally {
        if (!controller.signal.aborted) setIsLoadingRooms(false);
      }
    })();
    return () => controller.abort();
  }, []);

  const totalArtifacts = useMemo(() => {
    const localCounts = isDemo ? getLocalItemCountByRoom() : new Map();
    return rooms.reduce(
      (count, room) => count + room.count +
        (localCounts.get(room.id) ?? 0),
      0,
    );
  }, [demoItemsRevision, isDemo, rooms]);

  const handleQuickSeed = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!seedUrl.trim() || !selectedRoomId || isSeeding) return;
    setError("");
    setIsSeeding(true);
    try {
      await new Promise((resolve) => globalThis.setTimeout(resolve, 800));
      const { title, sourceUrl } = toSource(seedUrl);
      if (isDemo) {
        const createdAt = new Date().toISOString();
        const item: LocalItem = {
          id: makeId("demo-item"),
          roomId: selectedRoomId,
          title,
          sourceUrl,
          note: "Quickly seeded from the Create Hub.",
          isPublic: seedIsPublic,
          createdAt,
          dataProvenance: {
            platform: new URL(sourceUrl).hostname.includes("youtube")
              ? "YouTube"
              : "Web",
            extractedAt: createdAt,
            integrityHash: "local-demo",
          },
        };
        globalThis.localStorage.setItem(
          "muse_items_v2",
          JSON.stringify([item, ...readStoredArray("muse_items_v2")]),
        );
        setDemoItemsRevision((revision) => revision + 1);
      } else {
        const response = await fetchWithOfflineQueue("/api/items", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            roomId: selectedRoomId,
            title,
            sourceUrl,
            note: "Quickly seeded from the Create Hub.",
            isPublic: seedIsPublic,
          }),
        }, "item");
        if (!response.ok) {
          throw new Error(await response.text() || `Seed failed (${response.status}).`);
        }
      }
      if (!isDemo) {
        setRooms((current) => current.map((room) =>
          room.id === selectedRoomId
            ? { ...room, count: room.count + 1 }
            : room
        ));
      }
      setSeedUrl("");
      setSeedSuccess(true);
      globalThis.setTimeout(() => setSeedSuccess(false), 3000);
    } catch (seedError) {
      console.error("Unable to seed an artifact from the Create Hub.", seedError);
      setError(
        seedError instanceof Error ? seedError.message : "Unable to seed artifact.",
      );
    } finally {
      setIsSeeding(false);
    }
  };

  const handleStartJournal = async (isPublic = false) => {
    setError("");
    setIsCreatingJournal(true);
    try {
      let id: string;
      if (isDemo) {
        id = makeId("demo-journal");
        const timestamp = Date.now();
        const entry = {
          id,
          body: "New reflection...",
          mood: "reflective",
          tags: [],
          linkedItemIds: [],
          isFavorited: false,
          isPinned: false,
          isArchived: false,
          isPublic,
          createdAt: timestamp,
          updatedAt: timestamp,
          wordCount: 2,
        };
        globalThis.localStorage.setItem(
          "muse_journal_v2",
          JSON.stringify([entry, ...readStoredArray("muse_journal_v2")]),
        );
      } else {
        const response = await fetchWithOfflineQueue("/api/journal", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rawThought: "New reflection...",
            mood: "reflective",
            isPublic,
          }),
        }, "journal");
        if (!response.ok) {
          throw new Error(await response.text() || `Journal creation failed (${response.status}).`);
        }
        const result = await response.json() as { entry?: { id?: string } };
        if (!result.entry?.id) {
          throw new Error("Journal creation returned an invalid response.");
        }
        id = result.entry.id;
      }
      globalThis.location.assign(`/journal/${encodeURIComponent(id)}`);
    } catch (journalError) {
      console.error("Unable to start a journal entry from the Create Hub.", journalError);
      setError(
        journalError instanceof Error
          ? journalError.message
          : "Unable to create journal entry.",
      );
    } finally {
      setIsCreatingJournal(false);
    }
  };

  const handleRoomCreated = (room: RoomSummary) => {
    setRooms((current) => [room, ...current]);
    setShowCreateRoom(false);
    globalThis.location.assign(`/rooms/${encodeURIComponent(room.id)}`);
  };

  const handleThreadCreated = (threadId: string) => {
    setShowCreateThread(false);
    globalThis.location.assign(`/threads/${encodeURIComponent(threadId)}`);
  };

  return (
    <div className="min-h-screen space-y-12 bg-[#0a0a0a] pb-24 md:pb-10">
      {showCreateRoom && (
        <CreateRoomModal
          isDemo={isDemo}
          onClose={() => setShowCreateRoom(false)}
          onCreated={handleRoomCreated}
        />
      )}
      {showCreateThread && (
        <CreateThreadModal
          isDemo={isDemo}
          rooms={rooms}
          onClose={() => setShowCreateThread(false)}
          onCreated={handleThreadCreated}
        />
      )}

      <div className="w-full max-w-none space-y-12 px-6 md:px-10">
        <section className="relative overflow-hidden rounded-[3rem] border border-white/5 bg-[#0d0d0d] p-8 shadow-2xl md:p-16">
          <div className="pointer-events-none absolute right-0 top-0 h-full w-1/2 bg-gradient-to-l from-emerald-500/10 to-transparent blur-3xl" />
          <div className="relative z-10 flex flex-col gap-10 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-3 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.3em] text-emerald-400">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                Synthesis Hub
              </div>
              <h1 className="mt-8 text-5xl font-bold leading-[1.1] tracking-tight text-white md:text-7xl">
                Transmute Thought
                <span className="ml-3 inline-block bg-gradient-to-r from-emerald-400 to-cyan-400 bg-clip-text pb-6 pr-12 font-serif italic text-transparent">
                  Into Form.
                </span>
              </h1>
              <p className="mt-8 max-w-2xl border-l-2 border-white/10 pl-6 font-serif text-lg italic leading-relaxed text-gray-400 md:text-xl">
                Creation is the inevitable result of deep contemplation. Whether
                initializing a new space, weaving a thread, or seeding an
                artifact, every act here is intentional.
              </p>
            </div>
            <div className="flex flex-col gap-4">
              <div className="mb-2 flex items-center gap-4">
                <div className="flex-1 rounded-2xl border border-white/10 bg-white/5 px-5 py-3">
                  <p className="text-lg font-bold leading-none text-white">
                    {isLoadingRooms ? "—" : rooms.length}
                  </p>
                  <p className="mt-1 text-[9px] uppercase tracking-widest text-gray-500">
                    Active Rooms
                  </p>
                </div>
                <div className="flex-1 rounded-2xl border border-white/10 bg-white/5 px-5 py-3">
                  <p className="text-lg font-bold leading-none text-white">
                    {isLoadingRooms ? "—" : totalArtifacts}
                  </p>
                  <p className="mt-1 text-[9px] uppercase tracking-widest text-gray-500">
                    Total Artifacts
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mb-16">
          <div className="group relative">
            <div className="pointer-events-none absolute inset-x-0 -bottom-2 h-1 bg-indigo-500/20 opacity-0 blur-xl transition-opacity duration-700 group-focus-within:opacity-100" />
            <form
              onSubmit={handleQuickSeed}
              className="relative flex flex-col items-center gap-2 overflow-hidden rounded-4xl border border-white/10 bg-white/[0.03] p-1 backdrop-blur-xl transition-all duration-500 group-focus-within:border-indigo-500/40 md:flex-row"
            >
              <div className="flex w-full flex-1 items-center pl-8">
                <Icons.Link2
                  size={24}
                  className={seedUrl ? "text-indigo-400" : "text-gray-500"}
                />
                <input
                  value={seedUrl}
                  onChange={(event) => setSeedUrl(event.currentTarget.value)}
                  disabled={isLoadingRooms || isSeeding}
                  placeholder="Paste a URL or write a quick thought..."
                  className="w-full bg-transparent py-6 pl-4 text-xl font-medium text-white outline-none placeholder:text-gray-700"
                />
              </div>
              <div className="relative z-30 flex h-full w-full flex-row items-center gap-2 p-1.5 md:w-auto">
                <label className="sr-only" htmlFor="seed-room">Seed room</label>
                <select
                  id="seed-room"
                  value={selectedRoomId}
                  onChange={(event) => setSelectedRoomId(event.currentTarget.value)}
                  disabled={isLoadingRooms || rooms.length === 0 || isSeeding}
                  className="cursor-pointer appearance-none rounded-3xl border border-white/10 bg-white/5 px-5 py-4 pr-10 text-[10px] font-bold uppercase tracking-widest text-gray-400 transition-all focus:border-indigo-500/30 focus:outline-none disabled:opacity-40"
                >
                  {rooms.length === 0 && <option value="">No rooms available</option>}
                  {rooms.map((room) => (
                    <option key={room.id} value={room.id} className="bg-[#111]">
                      {room.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={!seedUrl.trim() || !selectedRoomId || isLoadingRooms || isSeeding}
                  className={`flex cursor-pointer items-center gap-3 whitespace-nowrap rounded-3xl px-6 py-4 text-[10px] font-bold uppercase tracking-widest shadow-lg transition-all disabled:cursor-not-allowed disabled:opacity-30 md:px-8 ${
                    seedSuccess
                      ? "bg-emerald-500 text-white"
                      : "bg-white text-black hover:bg-indigo-500 hover:text-white active:scale-95"
                  }`}
                >
                  {isSeeding
                    ? <Icons.LoaderCircle size={16} className="animate-spin" />
                    : seedSuccess
                    ? <>Success <Icons.Zap size={14} className="fill-white" /></>
                    : <>Seed Artifact <Icons.Aperture size={14} className="text-indigo-400" /></>}
                </button>
              </div>
            </form>
          </div>
          <div className="mt-4 flex flex-col items-start justify-between gap-4 px-4 md:flex-row md:items-center md:px-8">
            <div className="flex flex-wrap items-center gap-4 md:gap-6">
              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-600">
                Fast-capture any artifact into your permanent collection.
              </p>
              <div className="flex items-center gap-2 rounded-full border border-white/5 bg-white/5 p-0.5">
                <button
                  type="button"
                  onClick={() => setSeedIsPublic(false)}
                  aria-pressed={!seedIsPublic}
                  className={`flex cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 transition-all ${
                    !seedIsPublic ? "bg-white/10 text-white" : "text-gray-600"
                  }`}
                >
                  <Icons.Lock size={10} />
                  <span className="text-[8px] font-bold uppercase tracking-widest">Solo</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSeedIsPublic(true)}
                  aria-pressed={seedIsPublic}
                  className={`flex cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 transition-all ${
                    seedIsPublic ? "bg-indigo-500/20 text-indigo-400" : "text-gray-600"
                  }`}
                >
                  <Icons.Globe size={10} />
                  <span className="text-[8px] font-bold uppercase tracking-widest">Public</span>
                </button>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-1 w-1 animate-pulse rounded-full bg-indigo-500" />
              <span className="text-[9px] font-bold uppercase leading-none tracking-widest text-gray-700">
                Scanning Engine Active
              </span>
            </div>
          </div>
          {error && (
            <p role="alert" className="mt-4 rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
              {error}
            </p>
          )}
        </section>

        <div className="mb-20 flex gap-6 overflow-x-auto pb-4 scrollbar-hide">
          <button
            type="button"
            onClick={() => setShowCreateRoom(true)}
            className="group relative flex h-[400px] w-[360px] shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-4xl border border-white/5 text-center shadow-2xl transition-all duration-500 hover:border-indigo-500/40"
          >
            <span className="pointer-events-none absolute inset-0 bg-gradient-to-b from-indigo-500/20 via-transparent to-transparent opacity-0 transition-opacity duration-700 group-hover:opacity-100" />
            <span className="relative flex flex-col items-center p-8">
              <span className="mb-8 flex h-20 w-20 items-center justify-center rounded-4xl border border-white/10 bg-white/5 shadow-xl transition-all duration-500 group-hover:rotate-6 group-hover:scale-110">
                <Icons.Layout size={36} className="text-indigo-400" />
              </span>
              <span className="mb-3 text-3xl font-bold tracking-tight text-white">
                Expressive Room
              </span>
              <span className="mb-10 px-4 font-serif text-lg italic leading-relaxed text-gray-400">
                Build a new cinematic container for a specific area of interest.
              </span>
              <span className="rounded-full border border-white/20 px-6 py-3 text-[10px] font-bold uppercase tracking-widest text-white transition-all group-hover:bg-white group-hover:text-black">
                Choose Intent
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowCreateThread(true)}
            className="group relative flex h-[400px] w-[360px] shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-4xl border border-white/5 text-center shadow-2xl transition-all duration-500 hover:border-violet-600/40"
          >
            <span className="pointer-events-none absolute inset-0 bg-gradient-to-b from-violet-600/20 via-transparent to-transparent opacity-0 transition-opacity duration-700 group-hover:opacity-100" />
            <span className="relative flex flex-col items-center p-8">
              <span className="mb-8 flex h-20 w-20 items-center justify-center rounded-4xl border border-white/10 bg-white/5 shadow-xl transition-all duration-500 group-hover:-rotate-6 group-hover:scale-110">
                <Icons.Layers size={36} className="text-violet-400" />
              </span>
              <span className="mb-3 text-3xl font-bold tracking-tight text-white">
                Thematic Thread
              </span>
              <span className="mb-10 px-4 font-serif text-lg italic leading-relaxed text-gray-400">
                Synthesize existing artifacts into a structured intellectual output.
              </span>
              <span className="rounded-full border border-white/20 px-6 py-3 text-[10px] font-bold uppercase tracking-widest text-white transition-all group-hover:bg-white group-hover:text-black">
                Synthesize
              </span>
            </span>
          </button>

          <div className="group relative flex h-[400px] w-[360px] shrink-0 flex-col items-center justify-center overflow-hidden rounded-4xl border border-white/5 text-center shadow-2xl transition-all duration-500 hover:border-white/30">
            <span className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/10 via-transparent to-transparent opacity-0 transition-opacity duration-700 group-hover:opacity-100" />
            <span className="relative flex flex-col items-center p-8">
              <span className="mb-8 flex h-20 w-20 items-center justify-center rounded-4xl border border-white/10 bg-white/5 shadow-xl transition-all duration-500 group-hover:rotate-12 group-hover:scale-110">
                <Icons.BookOpen size={36} className="text-white" />
              </span>
              <span className="mb-3 text-3xl font-bold tracking-tight text-white">
                Introspective Entry
              </span>
              <span className="mb-6 px-4 font-serif text-lg italic leading-relaxed text-gray-400">
                Dive into a raw writing flow. Private, dated, and moody.
              </span>
              <div className="mb-6 flex gap-2">
                <button
                  type="button"
                  disabled={isCreatingJournal}
                  onClick={() => void handleStartJournal(false)}
                  className="flex cursor-pointer items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-[9px] font-bold uppercase tracking-widest text-gray-400 transition-all hover:bg-white/10 hover:text-white disabled:opacity-40"
                >
                  <Icons.Lock size={12} /> Solo
                </button>
                <button
                  type="button"
                  disabled={isCreatingJournal}
                  onClick={() => void handleStartJournal(true)}
                  className="flex cursor-pointer items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-[9px] font-bold uppercase tracking-widest text-gray-400 transition-all hover:bg-indigo-500/10 hover:text-indigo-400 disabled:opacity-40"
                >
                  <Icons.Globe size={12} /> Public
                </button>
              </div>
              <button
                type="button"
                disabled={isCreatingJournal}
                onClick={() => void handleStartJournal(false)}
                className="rounded-full border border-white/20 px-6 py-3 text-[10px] font-bold uppercase tracking-widest text-white transition-all group-hover:bg-white group-hover:text-black disabled:opacity-40"
              >
                {isCreatingJournal ? "Starting…" : "Start Writing"}
              </button>
            </span>
          </div>
        </div>

        <section>
          <div className="mb-8 flex items-center gap-4">
            <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-gray-500">
              Synthesis &amp; Output
            </h2>
            <span className="h-px flex-1 bg-white/5" />
          </div>
          <div className="mb-8 flex items-center gap-4">
            <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-gray-500">
              Upcoming Synthesis Nodes
            </h3>
            <span className="h-px flex-1 bg-white/5" />
          </div>
          <div className="flex gap-6 overflow-x-auto pb-4 opacity-60 scrollbar-hide">
            {[
              {
                title: "Mood Board Engine",
                text: "Transmute rooms into high-fidelity visual grids for collective export.",
                icon: Icons.Image,
              },
              {
                title: "Atmospheric Sync",
                text: "Harmonize room soundtracks with external streaming protocols.",
                icon: Icons.Music,
              },
              {
                title: "Portrait Preview",
                text: "Render your public persona. Curate your contribution to the collective.",
                icon: Icons.Globe,
              },
            ].map((node) => {
              const Icon = node.icon;
              return (
                <article
                  key={node.title}
                  className="group relative min-w-[320px] shrink-0 overflow-hidden rounded-3xl border border-white/5 bg-white/[0.02] p-8"
                >
                  <span className="absolute inset-0 z-10 flex items-center justify-center bg-black/20 opacity-0 backdrop-blur-[2px] transition-opacity group-hover:opacity-100">
                    <span className="rounded-full border border-white/10 bg-black/80 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.3em] text-white">
                      In Development
                    </span>
                  </span>
                  <span className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-white/5">
                    <Icon size={20} className="text-gray-600" />
                  </span>
                  <h4 className="mb-2 text-xl font-bold text-gray-400">{node.title}</h4>
                  <p className="mb-8 font-serif text-sm italic leading-relaxed text-gray-600">
                    {node.text}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
