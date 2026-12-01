import { useEffect, useMemo, useRef, useState } from "react";
import * as Icons from "lucide-react";
import CreateRoomModal from "../create/CreateRoomModal";
import RoomBreakdownChart from "./RoomBreakdownChart";
import VaultGateModal from "./VaultGateModal";
import type { MuseRoom } from "../../server/rooms";
import { fetchWithOfflineQueue } from "../../utils/sync-queue";

type RoomTab = "all" | "pinned" | "vault" | "archived" | "starred" | "collab";
type RoomSort = "latest" | "alphabetical";
type RoomDraft = {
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

const TABS: Array<{ id: RoomTab; label: string; helper: string }> = [
  { id: "all", label: "All", helper: "Everything active (pinned rooms appear at top)" },
  { id: "pinned", label: "Pinned", helper: "Rooms you've marked to surface first" },
  { id: "vault", label: "Vault", helper: "Private chambers—only you can access these" },
  { id: "archived", label: "Archived", helper: "Stored away, but still available" },
  { id: "starred", label: "Starred", helper: "Rooms you've marked as important" },
  { id: "collab", label: "Collab", helper: "Public rooms you collaborate on" },
];
const THEME_COLORS: Record<string, string> = {
  indigo: "#6366f1",
  emerald: "#10b981",
  rose: "#f43f5e",
  amber: "#f59e0b",
  cyan: "#06b6d4",
  slate: "#64748b",
};
const GALLERY_READY_KEY = "muse_rooms_gallery_initialized_v1";
const EMPTY_ROOMS_PROMPT =
  "No rooms yet. Create your first sanctuary—a space where your ideas can resonate and crystallize.";

function greetingPeriod(): "morning" | "afternoon" | "evening" {
  const hour = new Date().getHours();
  return hour >= 5 && hour < 12
    ? "morning"
    : hour >= 12 && hour < 18
    ? "afternoon"
    : "evening";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readRoom(value: unknown): MuseRoom | null {
  if (!isRecord(value) || typeof value.id !== "string" ||
    typeof value.name !== "string") return null;
  const metrics = isRecord(value.resonanceMetrics)
    ? value.resonanceMetrics
    : isRecord(value.resonance_metrics) ? value.resonance_metrics : {};
  const tags = Array.isArray(value.tags) &&
      value.tags.every((tag) => typeof tag === "string")
    ? value.tags
    : [];
  const semanticTags = Array.isArray(value.semanticTags) &&
      value.semanticTags.every((tag) => typeof tag === "string")
    ? value.semanticTags
    : [];
  return {
    id: value.id,
    name: value.name,
    description: typeof value.description === "string" ? value.description : null,
    emoji: typeof value.emoji === "string" ? value.emoji : null,
    category: typeof value.category === "string" ? value.category : null,
    size: typeof value.size === "string" ? value.size : "medium",
    mood: typeof value.mood === "string" ? value.mood : null,
    themeColor: typeof value.themeColor === "string"
      ? value.themeColor
      : typeof value.theme_color === "string" ? value.theme_color : "indigo",
    customThemeHex: typeof value.customThemeHex === "string"
      ? value.customThemeHex
      : typeof value.custom_theme_hex === "string" ? value.custom_theme_hex : null,
    coverImage: typeof value.coverImage === "string"
      ? value.coverImage
      : typeof value.cover_image === "string" ? value.cover_image : null,
    isPublic: value.isPublic === true || value.is_public === true,
    tags,
    notificationsEnabled: value.notificationsEnabled !== false &&
      value.notifications_enabled !== false,
    updatedAt: typeof value.updatedAt === "string" ||
        value.updatedAt instanceof Date
      ? value.updatedAt
      : typeof value.updated_at === "string" ||
          value.updated_at instanceof Date ? value.updated_at : null,
    semanticTags,
    resonanceMetrics: metrics,
    customStyling: isRecord(value.customStyling)
      ? value.customStyling
      : isRecord(value.custom_styling) ? value.custom_styling : null,
    isVault: value.isVault === true || value.is_vault === true,
    count: typeof value.count === "number" && Number.isFinite(value.count)
      ? value.count
      : typeof value.item_count === "number" && Number.isFinite(value.item_count)
      ? value.item_count
      : 0,
  };
}

function readStoredRooms(): MuseRoom[] {
  const raw = globalThis.localStorage.getItem("muse_rooms_v2");
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error("Saved room data has an invalid format.");
  }
  return parsed.flatMap((room) => {
    const parsedRoom = readRoom(room);
    return parsedRoom ? [parsedRoom] : [];
  });
}

function storeDemoRooms(rooms: MuseRoom[]) {
  globalThis.localStorage.setItem("muse_rooms_v2", JSON.stringify(rooms));
  globalThis.localStorage.setItem(GALLERY_READY_KEY, "true");
}

function mergeRoomLists(primary: MuseRoom[], extra: MuseRoom[]): MuseRoom[] {
  const rooms = new Map<string, MuseRoom>();
  for (const room of [...primary, ...extra]) rooms.set(room.id, room);
  return [...rooms.values()];
}

function ActionButton({
  icon,
  label,
  active,
  onClick,
}: {
  icon: typeof Icons.Pin;
  label: string;
  active?: boolean;
  onClick: () => void;
}) {
  const Icon = icon;
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={`flex h-9 w-9 items-center justify-center rounded-full border transition ${active ? "border-white/20 bg-white/15 text-white" : "border-[var(--muse-border)] bg-[var(--muse-surface)] text-[var(--muse-muted)] hover:border-white/20 hover:bg-white/5 hover:text-white"}`}
    >
      <Icon size={14} />
    </button>
  );
}

function RoomCard({
  room,
  pinned,
  starred,
  archived,
  onOpen,
  onPin,
  onStar,
  onArchive,
  onDelete,
}: {
  room: MuseRoom;
  pinned: boolean;
  starred: boolean;
  archived: boolean;
  onOpen: () => void;
  onPin: () => void;
  onStar: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  const color = room.customThemeHex || THEME_COLORS[room.themeColor] ||
    THEME_COLORS.indigo;
  return (
    <article
      role="link"
      tabIndex={0}
      aria-label={`Open ${room.name}`}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen();
        }
      }}
      className="group relative flex min-h-[320px] w-80 shrink-0 cursor-pointer flex-col justify-between overflow-hidden rounded-[2.5rem] border border-[var(--muse-border)] text-[var(--muse-text)] transition-all duration-500 hover:-translate-y-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-canvas-primary"
      style={{
        boxShadow: `0 20px 60px ${color}33`,
        background: `linear-gradient(135deg, ${color}22, transparent)`,
      }}
    >
      <div className="absolute inset-0 overflow-hidden rounded-[2.5rem]">
        {room.coverImage
          ? <img src={room.coverImage} alt="" className="h-full w-full object-cover opacity-40 transition group-hover:scale-105 group-hover:opacity-60" />
          : <div className="h-full w-full opacity-30" style={{ background: `linear-gradient(135deg, ${color}40, transparent)` }} />}
        <div className="room-image-overlay absolute inset-0" />
      </div>
      <div className="relative z-10 flex h-full flex-col justify-between p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="mb-4 flex items-center gap-2">
              <span className="h-2 w-2 animate-pulse rounded-full" style={{ backgroundColor: color }} />
              <span className="rounded-full border border-[var(--muse-border)] bg-[var(--muse-surface-soft)] px-3 py-1 text-[9px] font-bold uppercase tracking-[0.2em] text-[var(--muse-muted)]">
                {room.isVault ? "Vault room" : room.isPublic ? "Open room" : "Private room"}
              </span>
            </div>
            <h3 className="truncate text-2xl font-bold tracking-tight group-hover:text-canvas-primary">{room.name}</h3>
          </div>
          <div className="flex flex-col gap-2">
            <ActionButton icon={Icons.Star} label={starred ? "Unstar" : "Star"} active={starred} onClick={onStar} />
            <ActionButton icon={Icons.Archive} label={archived ? "Restore" : "Archive"} active={archived} onClick={onArchive} />
            <ActionButton icon={Icons.Pin} label={pinned ? "Unpin" : "Pin"} active={pinned} onClick={onPin} />
            <button type="button" aria-label="Delete room" onClick={(event) => { event.stopPropagation(); onDelete(); }} className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--muse-border)] bg-[var(--muse-surface)] text-[var(--muse-muted)] hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-400">
              <Icons.Trash2 size={14} />
            </button>
          </div>
        </div>
        <div className="translate-y-2 transition-transform group-hover:translate-y-0">
          <p className="mt-4 line-clamp-2 rounded-xl bg-black/40 px-3 py-2 font-serif text-sm italic leading-relaxed text-white/90">
            {room.description || "A curated space for your digital consciousness."}
          </p>
          <div className="mt-5 flex items-center justify-between border-t border-[var(--muse-border)] pt-4">
            <div className="flex flex-wrap items-center gap-3 text-[var(--muse-muted)]">
              <span className="flex items-center gap-1.5" title="Artifacts"><Icons.Layers size={14} /><b className="text-xs">{room.count}</b></span>
              <span className="h-1 w-1 rounded-full bg-[var(--muse-border)]" />
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                {room.mood && <span className="text-xs font-bold capitalize">{room.mood}</span>}
              </span>
              <span className="h-1 w-1 rounded-full bg-[var(--muse-border)]" />
              <span className="text-xs font-bold capitalize">{room.size}</span>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--muse-border)] bg-[var(--muse-surface-soft)] transition group-hover:bg-[var(--muse-text)] group-hover:text-[var(--muse-bg)]">
              <Icons.ArrowRight size={16} />
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

export default function RoomsGallery() {
  const [rooms, setRooms] = useState<MuseRoom[]>([]);
  const [isDemo, setIsDemo] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [activeTab, setActiveTab] = useState<RoomTab>("all");
  const [sortBy, setSortBy] = useState<RoomSort>("latest");
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [starredIds, setStarredIds] = useState<string[]>([]);
  const [archivedIds, setArchivedIds] = useState<string[]>([]);
  const [pendingDelete, setPendingDelete] = useState<MuseRoom | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showVaultGate, setShowVaultGate] = useState(false);
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [emptyRoomsPrompt, setEmptyRoomsPrompt] = useState(EMPTY_ROOMS_PROMPT);
  const pendingVaultRoom = useRef<string | null>(null);
  const pinInitialised = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const [sessionResponse, roomsResponse] = await Promise.all([
          fetch("/api/auth/session", { credentials: "same-origin", signal: controller.signal }),
          fetch("/api/rooms", { credentials: "same-origin", signal: controller.signal }),
        ]);
        if (sessionResponse.status === 401 || roomsResponse.status === 401) {
          globalThis.location.replace("/");
          return;
        }
        if (!sessionResponse.ok) {
          throw new Error(await sessionResponse.text() || "Unable to verify your session.");
        }
        if (!roomsResponse.ok) {
          throw new Error(await roomsResponse.text() || "Unable to load rooms.");
        }
        const session: unknown = await sessionResponse.json();
        const apiResult: unknown = await roomsResponse.json();
        if (!isRecord(session) || !Array.isArray(apiResult)) {
          throw new Error("The room service returned an invalid response.");
        }
        const apiRooms = apiResult.flatMap((room) => {
          const parsed = readRoom(room);
          return parsed ? [parsed] : [];
        });
        const demo = session.isDemo === true;
        const unlocked =
          globalThis.sessionStorage.getItem("muse_vault_unlocked_session_v1") === "true";
        let nextRooms = apiRooms;
        if (demo) {
          const storedRooms = readStoredRooms();
          const isGalleryInitialized =
            globalThis.localStorage.getItem(GALLERY_READY_KEY) === "true";
          nextRooms = isGalleryInitialized
            ? storedRooms
            : mergeRoomLists(storedRooms, apiRooms);
          storeDemoRooms(nextRooms);
        }
        if (controller.signal.aborted) return;
        setVaultUnlocked(unlocked);
        setIsDemo(demo);
        setRooms(nextRooms);
        if (!pinInitialised.current) {
          setPinnedIds(nextRooms.slice(0, 2).map((room) => room.id));
          pinInitialised.current = true;
        }
      } catch (loadError) {
        if (controller.signal.aborted) return;
        console.error("Unable to load room gallery.", loadError);
        setError(loadError instanceof Error ? loadError.message : "Unable to load rooms.");
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    })();
    return () => controller.abort();
  }, []);

  const activeRooms = useMemo(
    () => rooms.filter((room) => !archivedIds.includes(room.id)),
    [rooms, archivedIds],
  );
  const archivedRooms = useMemo(
    () => rooms.filter((room) => archivedIds.includes(room.id)),
    [rooms, archivedIds],
  );
  const vaultRooms = useMemo(
    () => activeRooms.filter((room) => room.isVault),
    [activeRooms],
  );
  const collabRooms = useMemo(
    () => activeRooms.filter((room) => room.isPublic),
    [activeRooms],
  );
  const starredRooms = useMemo(
    () => activeRooms.filter((room) => starredIds.includes(room.id)),
    [activeRooms, starredIds],
  );
  const categoryCounts = [
    { name: "All", count: rooms.length },
    { name: "Public", count: collabRooms.length },
    { name: "Vault", count: vaultRooms.length },
    { name: "Starred", count: starredRooms.length },
    { name: "Archived", count: archivedRooms.length },
  ];

  const tabRooms = useMemo(() => {
    switch (activeTab) {
      case "pinned":
        return activeRooms.filter((room) => pinnedIds.includes(room.id));
      case "vault":
        return vaultRooms;
      case "archived":
        return archivedRooms;
      case "starred":
        return starredRooms;
      case "collab":
        return collabRooms;
      default:
        return activeRooms;
    }
  }, [activeTab, activeRooms, archivedRooms, collabRooms, pinnedIds, starredRooms, vaultRooms]);
  const sortedRooms = useMemo(() => {
    const values = [...tabRooms];
    return sortBy === "alphabetical"
      ? values.sort((a, b) => a.name.localeCompare(b.name))
      : values.sort((a, b) => rooms.indexOf(b) - rooms.indexOf(a));
  }, [rooms, sortBy, tabRooms]);
  const pinnedRooms = activeRooms
    .filter((room) => pinnedIds.includes(room.id))
    .sort((a, b) => rooms.indexOf(a) - rooms.indexOf(b));
  const visibleRooms = activeTab === "all"
    ? sortedRooms.filter((room) => !pinnedIds.includes(room.id))
    : sortedRooms;
  const showRoomList = activeTab !== "all" || visibleRooms.length > 0 ||
    pinnedRooms.length === 0;

  useEffect(() => {
    if (isLoading) return;
    const hasVisibleRooms = activeTab === "all"
      ? rooms.some((room) => !pinnedIds.includes(room.id))
      : rooms.length > 0;
    if (hasVisibleRooms || isDemo) return;

    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/personality/greeting", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            context: "empty_rooms",
            period: greetingPeriod(),
            streak: 0,
            resonanceScore: 0,
            entries: 0,
            rooms: 0,
            threads: 0,
          }),
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(
            await response.text() || "Unable to load the empty-room prompt.",
          );
        }
        const result: unknown = await response.json();
        if (!isRecord(result) || typeof result.greeting !== "string" ||
          !result.greeting.trim()) {
          throw new Error("The personality service returned an invalid prompt.");
        }
        if (!controller.signal.aborted) {
          setEmptyRoomsPrompt(result.greeting.trim());
        }
      } catch (promptError) {
        if (!controller.signal.aborted) {
          console.warn("Unable to load a personalized empty-room prompt.", promptError);
          setEmptyRoomsPrompt(EMPTY_ROOMS_PROMPT);
        }
      }
    })();
    return () => controller.abort();
  }, [activeTab, isDemo, isLoading, pinnedIds, rooms]);

  const openRoom = (room: MuseRoom) => {
    if (room.isVault && !vaultUnlocked) {
      pendingVaultRoom.current = room.id;
      setShowVaultGate(true);
      return;
    }
    globalThis.location.assign(`/rooms/${encodeURIComponent(room.id)}`);
  };

  const togglePin = (id: string) => {
    setPinnedIds((current) => current.includes(id)
      ? current.filter((roomId) => roomId !== id)
      : [...current, id]);
  };
  const toggleStar = (id: string) => {
    setStarredIds((current) => current.includes(id)
      ? current.filter((roomId) => roomId !== id)
      : [...current, id]);
  };
  const toggleArchive = (id: string) => {
    setArchivedIds((current) => {
      if (current.includes(id)) return current.filter((roomId) => roomId !== id);
      setPinnedIds((pins) => pins.filter((roomId) => roomId !== id));
      setStarredIds((stars) => stars.filter((roomId) => roomId !== id));
      return [...current, id];
    });
  };

  const handleCreated = (created: RoomDraft) => {
    const room = readRoom({
      ...created,
      description: created.description ?? null,
      emoji: created.emoji ?? "🏛️",
      category: created.category ?? "workspace",
      size: created.size ?? "medium",
      themeColor: created.themeColor ?? "indigo",
      isPublic: created.isPublic ?? false,
      isVault: created.isVault ?? false,
    });
    if (!room) {
      setError("Room creation returned an invalid room.");
      return;
    }
    setRooms((current) => [room, ...current.filter((item) => item.id !== room.id)]);
    setShowCreate(false);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setError("");
    try {
      if (isDemo) {
        const nextRooms = rooms.filter((room) => room.id !== pendingDelete.id);
        storeDemoRooms(nextRooms);
        setRooms(nextRooms);
      } else {
        const response = await fetchWithOfflineQueue(
          `/api/rooms/${encodeURIComponent(pendingDelete.id)}`,
          {
            method: "DELETE",
            credentials: "same-origin",
          },
          "room",
        );
        if (!response.ok) {
          throw new Error(await response.text() || "Unable to delete room.");
        }
        setRooms((current) => current.filter((room) => room.id !== pendingDelete.id));
      }
      setPinnedIds((current) => current.filter((id) => id !== pendingDelete.id));
      setStarredIds((current) => current.filter((id) => id !== pendingDelete.id));
      setArchivedIds((current) => current.filter((id) => id !== pendingDelete.id));
      setPendingDelete(null);
    } catch (deleteError) {
      console.error("Unable to delete room.", deleteError);
      setError(deleteError instanceof Error ? deleteError.message : "Unable to delete room.");
    } finally {
      setDeleting(false);
    }
  };

  const onVaultUnlocked = () => {
    setVaultUnlocked(true);
    setShowVaultGate(false);
    const target = pendingVaultRoom.current;
    pendingVaultRoom.current = null;
    if (target && target !== "TAB") {
      const room = rooms.find((item) => item.id === target);
      if (room) globalThis.location.assign(`/rooms/${encodeURIComponent(room.id)}`);
    } else {
      setActiveTab("vault");
    }
  };

  const activeTabInfo = TABS.find((tab) => tab.id === activeTab) ?? TABS[0];

  return (
    <>
      {showCreate && (
        <CreateRoomModal
          isDemo={isDemo}
          onClose={() => setShowCreate(false)}
          onCreated={handleCreated}
        />
      )}
      {showVaultGate && (
        <VaultGateModal
          onClose={() => {
            setShowVaultGate(false);
            pendingVaultRoom.current = null;
          }}
          onUnlock={onVaultUnlocked}
        />
      )}
      {pendingDelete && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="delete-room-title" className="w-full max-w-md rounded-3xl border border-white/10 bg-[#111318] p-6 shadow-2xl">
            <div className="flex items-start gap-4">
              <div className="rounded-xl bg-red-500/10 p-3 text-red-400"><Icons.Trash2 size={20} /></div>
              <div>
                <h2 id="delete-room-title" className="text-lg font-bold text-white">Delete Room?</h2>
                <p className="mt-2 text-sm leading-relaxed text-gray-400">This room and all its configuration will be permanently removed. Artifacts inside are not deleted.</p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" disabled={deleting} onClick={() => setPendingDelete(null)} className="rounded-xl border border-white/10 px-4 py-2 text-sm text-gray-300 hover:bg-white/5">Cancel</button>
              <button type="button" disabled={deleting} onClick={() => void confirmDelete()} className="rounded-xl bg-red-500 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{deleting ? "Deleting…" : "Delete Room"}</button>
            </div>
          </section>
        </div>
      )}

      <div className="w-full max-w-none space-y-12 px-6 pb-32 md:px-10 md:pb-28">
        <section className="relative overflow-hidden rounded-[3rem] border border-[var(--muse-border)] bg-[var(--muse-surface)] p-8 shadow-2xl md:p-16">
          <div className="pointer-events-none absolute right-0 top-0 h-full w-1/2 bg-gradient-to-l from-canvas-primary/15 to-transparent blur-3xl" />
          <div className="pointer-events-none absolute inset-0 opacity-[0.03] [background-image:radial-gradient(circle_at_20%_20%,var(--muse-text)_1px,transparent_1px)] [background-size:36px_36px]" />
          <div className="relative z-10 flex flex-col gap-10 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-3xl">
              <div className="inline-flex items-center rounded-full border border-[var(--muse-border)] bg-[var(--muse-surface-soft)] px-4 py-2 text-[10px] font-bold uppercase tracking-[0.3em] text-canvas-primary">
                Collect your thoughts
              </div>
              <h1 className="mt-8 max-w-4xl text-5xl font-bold leading-[1.05] tracking-tight text-[var(--muse-text)] md:text-7xl">
                Rooms that welcome the mind.
                <span className="mt-3 block max-w-3xl bg-gradient-to-r from-canvas-primary to-indigo-400 bg-clip-text font-serif text-4xl italic text-transparent md:text-6xl">
                  Curate your digital soul.
                </span>
              </h1>
              <p className="mt-8 max-w-3xl border-l-2 border-[var(--muse-border)] pl-6 font-serif text-lg italic leading-relaxed text-[var(--muse-muted)] md:pl-8 md:text-xl">
                Your rooms are not bins. They are chambers of attention, built to hold the artifacts that matter and present them with quiet gravity. Each room should feel discovered from a distance, entered with intention, and remembered as a place where your thinking finally had architecture.
              </p>
            </div>
            <button type="button" onClick={() => setShowCreate(true)} className="inline-flex w-full items-center justify-center gap-3 rounded-2xl bg-[var(--muse-text)] px-8 py-5 text-[13px] font-bold uppercase tracking-[0.2em] text-[var(--muse-bg)] shadow-xl transition hover:-translate-y-1 hover:scale-[1.02] active:scale-95 lg:w-auto">
              <Icons.Plus size={18} /> Create a Room
            </button>
          </div>

          <div className="relative z-10 mt-8 flex flex-col gap-6 border-t border-[var(--muse-border)] pt-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-3">
              <div className="flex w-fit max-w-full flex-wrap gap-1.5 rounded-full border border-[var(--muse-border)] bg-[var(--muse-surface-soft)] p-1.5">
                {TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={activeTab === tab.id}
                    onClick={() => {
                      if (tab.id === "vault" && !vaultUnlocked) {
                        pendingVaultRoom.current = "TAB";
                        setShowVaultGate(true);
                      } else {
                        setActiveTab(tab.id);
                      }
                    }}
                    className={`rounded-full px-4 py-2.5 text-[10px] font-bold uppercase tracking-widest transition ${activeTab === tab.id ? "bg-[var(--muse-text)] text-[var(--muse-bg)] shadow-md" : "text-[var(--muse-muted)] hover:text-[var(--muse-text)]"}`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <p className="ml-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--muse-muted)]">{activeTabInfo.helper}</p>
            </div>
            <div className="flex w-fit gap-1.5 rounded-full border border-[var(--muse-border)] bg-[var(--muse-surface-soft)] p-1.5 lg:ml-auto">
              {(["latest", "alphabetical"] as const).map((sort) => (
                <button key={sort} type="button" aria-pressed={sortBy === sort} onClick={() => setSortBy(sort)} className={`rounded-full px-5 py-2.5 text-[10px] font-bold uppercase tracking-widest transition ${sortBy === sort ? "bg-[var(--muse-text)] text-[var(--muse-bg)] shadow-md" : "text-[var(--muse-muted)] hover:text-[var(--muse-text)]"}`}>{sort === "latest" ? "Latest" : "A-Z"}</button>
              ))}
            </div>
          </div>

          <div className="relative z-10 mt-8 grid gap-6 border-t border-[var(--muse-border)] pt-8 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <p className="mb-1 flex items-center gap-2 text-[9px] font-bold uppercase tracking-[0.3em] text-[var(--muse-muted)]"><Icons.BarChart3 size={13} className="text-canvas-primary" /> Room Breakdown</p>
              <p className="font-serif text-xs italic text-[var(--muse-muted)]">A breakdown of your room collection — vault, public, starred, and archived.</p>
            </div>
            <RoomBreakdownChart
              data={categoryCounts.map((item) => ({
                name: item.name,
                members: item.count,
              }))}
            />
          </div>
        </section>

        {error && <p role="alert" className="rounded-2xl border border-red-400/30 bg-red-950/30 px-4 py-3 text-sm text-red-200">{error}</p>}

        {activeTab === "all" && pinnedRooms.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-3 px-1">
              <div><h2 className="text-xl font-bold tracking-tight text-[var(--muse-text)]">Pinned Rooms</h2><p className="font-serif text-sm italic text-[var(--muse-muted)]">The first rooms people should notice when they arrive.</p></div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--muse-muted)]">{pinnedRooms.length} pinned</span>
            </div>
            <div className="flex gap-6 overflow-x-auto pb-4">
              {pinnedRooms.map((room) => (
                <RoomCard key={room.id} room={room} pinned starred={starredIds.includes(room.id)} archived={archivedIds.includes(room.id)} onOpen={() => openRoom(room)} onPin={() => togglePin(room.id)} onStar={() => toggleStar(room.id)} onArchive={() => toggleArchive(room.id)} onDelete={() => setPendingDelete(room)} />
              ))}
            </div>
          </section>
        )}

        {showRoomList && (
        <section className="space-y-4 rounded-[2rem] border border-[var(--muse-border)] bg-[var(--muse-surface-soft)] p-5 md:p-6">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--muse-border)] pb-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-[var(--muse-text)]">
                {activeTab === "archived" ? "Archived Rooms" : activeTab === "vault" ? "Vault Rooms" : activeTab === "starred" ? "Starred Rooms" : activeTab === "collab" ? "Collab Rooms" : activeTab === "pinned" ? "Pinned Rooms" : "All Rooms"}
              </h2>
              <p className="mt-1 font-serif text-sm italic text-[var(--muse-muted)]">
                {activeTab === "archived" ? "Stored away, but still available when needed." : activeTab === "vault" ? "Private chambers—only you can access these." : activeTab === "starred" ? "Rooms you've marked as important and worth revisiting." : activeTab === "collab" ? "Collaboration and collab rooms share the same surface." : activeTab === "pinned" ? "Rooms you've pinned to surface first when viewing all your chambers." : "Your active room system—all non-archived chambers, with pinned rooms at the top."}
              </p>
            </div>
            <span className="hidden items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-[var(--muse-muted)] md:flex"><Icons.ArrowRight size={12} className="text-canvas-primary" />{visibleRooms.length} rooms</span>
          </div>

          {isLoading ? (
            <div className="flex min-h-[260px] items-center justify-center text-sm text-[var(--muse-muted)]"><Icons.LoaderCircle size={18} className="mr-2 animate-spin" /> Loading rooms…</div>
          ) : visibleRooms.length === 0 ? (
            <div className="flex min-h-[260px] flex-col items-center justify-center rounded-[1.75rem] border border-dashed border-[var(--muse-border)] bg-[var(--muse-surface)] px-6 text-center">
              <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-[var(--muse-border)] bg-[var(--muse-surface-soft)]"><Icons.Aperture size={20} /></span>
              <h3 className="text-xl font-bold text-[var(--muse-text)]">No rooms created</h3>
              <p className="mt-2 max-w-md font-serif text-sm italic leading-relaxed text-[var(--muse-muted)]">{emptyRoomsPrompt}</p>
            </div>
          ) : (
            <div className="flex gap-6 overflow-x-auto pb-4">
              {visibleRooms.map((room) => (
                <RoomCard key={room.id} room={room} pinned={pinnedIds.includes(room.id)} starred={starredIds.includes(room.id)} archived={archivedIds.includes(room.id)} onOpen={() => openRoom(room)} onPin={() => togglePin(room.id)} onStar={() => toggleStar(room.id)} onArchive={() => toggleArchive(room.id)} onDelete={() => setPendingDelete(room)} />
              ))}
              <button type="button" onClick={() => setShowCreate(true)} className="flex min-h-[320px] w-80 shrink-0 flex-col items-center justify-center rounded-[2rem] border-2 border-dashed border-[var(--muse-border)] p-6 text-center transition hover:border-canvas-primary/30 hover:bg-[var(--muse-surface)]">
                <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-full border-2 border-dashed border-[var(--muse-border)] text-[var(--muse-muted)]"><Icons.Plus size={24} /></span>
                <span className="text-[11px] font-bold uppercase tracking-widest text-[var(--muse-muted)]">Create a room</span>
                <p className="mt-2 font-serif text-xs italic text-[var(--muse-muted)]">Start with a chamber, then shape its atmosphere.</p>
              </button>
            </div>
          )}
        </section>
        )}
      </div>
    </>
  );
}
