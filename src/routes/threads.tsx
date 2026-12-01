import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Archive,
  ArrowRight,
  ExternalLink,
  FolderOpen,
  Heart,
  Lightbulb,
  Lock,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
  type LucideIcon,
} from "lucide-react";
import ConfirmDeleteModal from "../components/modals/ConfirmDeleteModal";
import VaultGateModal from "../components/rooms/VaultGateModal";
import CreateThreadModal from "../components/create/CreateThreadModal";
import type { MuseThread } from "../server/threads";
import { readDemoArray, toDemoThread } from "../utils/demo-storage";
import { fetchWithOfflineQueue } from "../utils/sync-queue";

export const Route = createFileRoute("/threads")({ component: ThreadsRoute });

interface ThreadRoomOption {
  id: string;
  name: string;
}

function toThreadRoomOption(value: unknown): ThreadRoomOption | null {
  if (
    typeof value !== "object" || value === null ||
    !("id" in value) || typeof value.id !== "string" ||
    !("name" in value) || typeof value.name !== "string"
  ) {
    return null;
  }
  return { id: value.id, name: value.name };
}

const coreMoods = [
  { id: "focus", label: "Focus" },
  { id: "chaos", label: "Chaos" },
  { id: "minimal", label: "Minimal" },
  { id: "cosmic", label: "Cosmic" },
  { id: "noir", label: "Noir" },
];

const moodColors: Record<string, string> = {
  focus: "#6366f1",
  zen: "#10b981",
  chaos: "#f43f5e",
  energetic: "#f59e0b",
  melancholy: "#8b5cf6",
  dreamy: "#0ea5e9",
  noir: "#475569",
  warm: "#fb923c",
  electric: "#d946ef",
  minimal: "#9ca3af",
  cosmic: "#8b5cf6",
  storm: "#64748b",
};

function ThreadsRoute() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  return pathname.startsWith("/threads/") ? <Outlet /> : <ThreadsPage />;
}

function ThreadsPage() {
  const [threads, setThreads] = useState<MuseThread[]>([]);
  const [rooms, setRooms] = useState<ThreadRoomOption[]>([]);
  const [search, setSearch] = useState("");
  const [mood, setMood] = useState("all");
  const [customMood, setCustomMood] = useState("");
  const [visibility, setVisibility] = useState("all");
  const [isDemo, setIsDemo] = useState(false);
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [vaultModalThread, setVaultModalThread] = useState<MuseThread | null>(
    null,
  );
  const [pendingDelete, setPendingDelete] = useState<MuseThread | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        setVaultUnlocked(
          globalThis.sessionStorage.getItem(
            "muse_vault_unlocked_session_v1",
          ) === "true",
        );
        const [sessionResponse, threadsResponse, roomsResponse] = await Promise.all([
          fetch("/api/auth/session", { credentials: "same-origin" }),
          fetch("/api/threads", { credentials: "same-origin" }),
          fetch("/api/rooms", { credentials: "same-origin" }),
        ]);
        if (
          sessionResponse.status === 401 ||
          threadsResponse.status === 401 ||
          roomsResponse.status === 401
        ) {
          globalThis.location.replace("/");
          return;
        }
        if (!sessionResponse.ok) throw new Error("Unable to load the session.");
        if (!threadsResponse.ok) throw new Error(await threadsResponse.text());
        if (!roomsResponse.ok) throw new Error(await roomsResponse.text());
        const session = await sessionResponse.json() as { isDemo?: boolean };
        const apiThreads = await threadsResponse.json() as unknown[];
        const apiRooms = await roomsResponse.json() as unknown[];
        if (!Array.isArray(apiThreads)) throw new Error("The thread list is invalid.");
        if (!Array.isArray(apiRooms)) throw new Error("The room list is invalid.");
        const roomOptions = apiRooms.flatMap((room) => {
          const option = toThreadRoomOption(room);
          return option ? [option] : [];
        });
        if (roomOptions.length !== apiRooms.length) {
          throw new Error("The room list contains an invalid entry.");
        }
        const localRooms = session.isDemo
          ? readDemoArray("muse_rooms_v2")
              .map(toThreadRoomOption)
              .filter((room): room is ThreadRoomOption => room !== null)
          : [];
        const mergedRooms = [
          ...localRooms,
          ...roomOptions.filter((room) =>
            !localRooms.some((localRoom) => localRoom.id === room.id)
          ),
        ];
        const mapped = apiThreads.map(toDemoThread);
        if (mapped.some((thread) => thread === null)) {
          throw new Error("The thread list contains an invalid entry.");
        }
        let local: MuseThread[] = [];
        if (session.isDemo) {
          local = readDemoArray("muse_threads_v2")
            .map(toDemoThread)
            .filter((thread): thread is MuseThread => thread !== null);
        }
        const merged = [
          ...local,
          ...mapped.filter((thread): thread is MuseThread =>
            thread !== null && !local.some((item) => item.id === thread.id)
          ),
        ];
        if (active) {
          setIsDemo(Boolean(session.isDemo));
          setRooms(mergedRooms);
          setThreads(merged);
        }
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : String(loadError));
        }
      }
    })();
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return threads.filter((thread) => {
      if (mood !== "all" && thread.mood !== mood) return false;
      if (visibility === "public" && !thread.isPublic) return false;
      if (visibility === "private" && (thread.isPublic || thread.isVault)) return false;
      if (visibility === "vault" && !thread.isVault) return false;
      if (query &&
        !`${thread.title} ${thread.description} ${thread.thesis ?? ""}`
          .toLowerCase().includes(query)) return false;
      return true;
    });
  }, [mood, search, threads, visibility]);

  const stats = useMemo(() => ({
    active: threads.length,
    rooms: new Set(threads.flatMap((thread) => thread.sourceRoomIds)).size,
    signals: threads.reduce((sum, thread) => sum + thread.itemIds.length, 0),
  }), [threads]);
  const statCards: { label: string; value: number; Icon: LucideIcon }[] = [
    { label: "Active Syntheses", value: stats.active, Icon: Activity },
    { label: "Connected Rooms", value: stats.rooms, Icon: FolderOpen },
    { label: "Total Signals", value: stats.signals, Icon: Activity },
  ];

  const updateThread = async (thread: MuseThread, patch: Partial<MuseThread>) => {
    const next = { ...thread, ...patch };
    try {
      if (isDemo) {
        const records = readDemoArray("muse_threads_v2");
        const updated = records.map((record) =>
          typeof record === "object" && record !== null &&
            "id" in record && record.id === thread.id
            ? { ...record, ...patch }
            : record
        );
        globalThis.localStorage.setItem("muse_threads_v2", JSON.stringify(updated));
      } else {
        const response = await fetchWithOfflineQueue(
          `/api/threads/${encodeURIComponent(thread.id)}`,
          {
          method: "PUT",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
          },
          "thread",
        );
        if (!response.ok) {
          throw new Error(await response.text() || "Unable to update thread.");
        }
      }
      setThreads((current) =>
        current.map((item) => item.id === thread.id ? next : item)
      );
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : String(updateError));
    }
  };

  const removeThread = async (thread: MuseThread) => {
    try {
      if (isDemo) {
        const remaining = readDemoArray("muse_threads_v2").filter((item) =>
          !(typeof item === "object" && item !== null &&
            "id" in item && item.id === thread.id)
        );
        globalThis.localStorage.setItem("muse_threads_v2", JSON.stringify(remaining));
      } else {
        const response = await fetchWithOfflineQueue(
          `/api/threads/${encodeURIComponent(thread.id)}`,
          {
          method: "DELETE",
          credentials: "same-origin",
          },
          "thread",
        );
        if (!response.ok) throw new Error(await response.text() || "Unable to delete thread.");
      }
      setThreads((current) => current.filter((item) => item.id !== thread.id));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : String(deleteError));
    }
  };

  return (
    <main className="min-h-screen bg-[#0a0a0a] px-6 pb-32 pt-10 text-white md:px-10">
      <div className="mx-auto max-w-none space-y-12">
        <a href="/dashboard" className="text-xs uppercase tracking-widest text-gray-500">← Muse</a>
        <section className="relative overflow-hidden rounded-[3rem] border border-white/10 bg-white/[0.02] p-10 shadow-2xl md:p-16">
          <div className="pointer-events-none absolute right-0 top-0 h-full w-1/2 bg-gradient-to-l from-canvas-primary/15 to-transparent blur-3xl" />
          <div className="pointer-events-none absolute inset-0 opacity-[0.03]" style={{
            backgroundImage: "radial-gradient(circle at 20% 20%, white 1px, transparent 1px)",
            backgroundSize: "36px 36px",
          }} />
          <div className="relative z-10 flex flex-col gap-10 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-3xl flex-1">
              <p className="mb-6 inline-flex items-center rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.3em] text-canvas-primary">
                <span className="mr-2 h-2 w-2 animate-pulse rounded-full bg-canvas-primary" />
                Synthesis Layer
              </p>
              <h1 className="mb-6 text-5xl font-bold leading-[1.05] tracking-tight md:text-7xl">
                Thread Engine
              </h1>
              <p className="max-w-3xl border-l-2 border-white/10 pl-8 font-serif text-lg italic leading-relaxed text-gray-400 md:text-xl">
                Where diverse signals from your rooms converge into living documents
                of Collective Synthesis.
              </p>
            </div>
            <div className="flex w-full shrink-0 flex-col gap-4 lg:w-auto">
              <button type="button" onClick={() => setShowCreateModal(true)} className="group relative inline-flex items-center justify-center gap-3 overflow-hidden rounded-2xl bg-white px-10 py-6 text-[13px] font-bold uppercase tracking-[0.2em] text-black shadow-[0_20px_50px_rgba(255,255,255,0.15)] transition-all hover:-translate-y-2">
                <Plus size={18} /> New Synthesis
              </button>
              <button type="button" onClick={() => globalThis.location.assign("/connections")} className="inline-flex items-center justify-center gap-3 rounded-2xl border border-white/20 bg-transparent px-10 py-4 text-[11px] font-bold uppercase tracking-[0.2em] text-white transition-all hover:border-white/40 hover:bg-white/10">
                <Users size={16} className="text-indigo-400" /> Parallel Synthesis
              </button>
            </div>
          </div>

          <div className="relative z-10 mt-12 grid grid-cols-1 gap-6 lg:grid-cols-4">
            <div className="grid grid-cols-3 gap-4 lg:col-span-3">
              {statCards.map(({ label, value, Icon }) => (
                <div key={String(label)} className="group relative overflow-hidden rounded-2xl border border-white/10 bg-white/5 p-5">
                  <div className="absolute inset-0 bg-canvas-primary/5 opacity-0 transition-opacity group-hover:opacity-100" />
                  <p className="mb-3 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-500">
                    <Icon size={12} /> {label}
                  </p>
                  <p className="text-3xl font-bold tabular-nums tracking-tighter md:text-4xl">{value}</p>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                if (isAnalyzing) return;
                setIsAnalyzing(true);
                globalThis.setTimeout(() => setIsAnalyzing(false), 2000);
              }}
              className={`flex h-full flex-col items-center justify-center gap-3 rounded-2xl border p-6 transition-all ${
                isAnalyzing
                  ? "border-canvas-primary/30 bg-canvas-primary/20 text-canvas-primary/70"
                  : "border-canvas-primary/30 bg-white/5 text-gray-400 hover:bg-canvas-primary/10 hover:text-white"
              }`}
            >
              <RefreshCw size={24} className={isAnalyzing ? "animate-spin" : "transition-transform duration-700"} />
              <span className="text-center text-[10px] font-bold uppercase tracking-widest">
                {isAnalyzing ? "Analyzing..." : "Trigger Real-time Analysis"}
              </span>
            </button>
          </div>
        </section>

        <section>
          <div className="relative">
            <label className="flex items-center rounded-2xl border border-white/10 bg-white/[0.03] px-6 py-5">
              <Search size={20} className="mr-4 text-gray-700" />
              <input
                value={search}
                onChange={(event) => setSearch(event.currentTarget.value)}
                placeholder="Search threads, patterns, or themes..."
                className="w-full bg-transparent font-serif text-lg italic text-white outline-none placeholder:text-gray-700"
              />
            </label>
          </div>
        </section>

        <section className="space-y-4">
          <div className="rounded-[2rem] border border-white/10 bg-white/[0.02] p-5 md:p-6">
            <div className="mb-4 flex flex-col items-start justify-between gap-4 border-b border-white/10 pb-4 md:flex-row md:items-center">
              <h3 className="text-lg font-bold">Generative Mood Filter</h3>
              <label className="flex w-full items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-3 py-2 md:w-64">
                <Lightbulb size={14} className="text-canvas-primary/60" />
                <input
                  value={customMood}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    setCustomMood(value);
                    setMood(value.trim() ? value.trim().toLowerCase() : "all");
                  }}
                  placeholder="Custom mood..."
                  className="w-full bg-transparent font-mono text-sm text-white outline-none placeholder:text-gray-500"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => { setMood("all"); setCustomMood(""); }} className={`rounded-full border px-4 py-2 text-[10px] font-bold uppercase tracking-widest ${mood === "all" ? "border-canvas-primary/40 bg-canvas-primary/15 text-canvas-primary" : "border-white/10 bg-white/[0.03] text-gray-500"}`}>All</button>
              {coreMoods.map((option) => (
                <button key={option.id} type="button" onClick={() => { setMood(option.id); setCustomMood(""); }} className={`rounded-full border px-4 py-2 text-[10px] font-bold uppercase tracking-widest ${mood === option.id ? "border-canvas-primary/40 bg-canvas-primary/15 text-canvas-primary" : "border-white/10 bg-white/[0.03] text-gray-500"}`}>{option.label}</button>
              ))}
            </div>
          </div>

          <div className="rounded-[2rem] border border-white/10 bg-white/[0.02] p-5 md:p-6">
            <h3 className="mb-4 border-b border-white/10 pb-4 text-lg font-bold">Visibility</h3>
            <div className="flex gap-2">
              {["all", "public", "private", "vault"].map((option) => (
                <button key={option} type="button" onClick={() => setVisibility(option)} className={`rounded-full border px-4 py-2 text-[10px] font-bold uppercase tracking-widest ${visibility === option ? "border-canvas-primary/40 bg-canvas-primary/15 text-canvas-primary" : "border-white/10 bg-white/[0.03] text-gray-500"}`}>{option}</button>
              ))}
            </div>
          </div>
        </section>

        {error && <p role="alert" className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}

        <section className="space-y-4">
          <div className="rounded-[2rem] border border-white/10 bg-white/[0.02] p-5 md:p-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <h2 className="flex items-center gap-3 text-2xl font-bold tracking-tight">
                  <Activity size={24} className="text-gray-700" /> Active Patterns
                </h2>
                <p className="mt-1 text-sm italic text-gray-400">
                  {filtered.length} {filtered.length === 1 ? "thread" : "threads"} matching your filters
                </p>
              </div>
              <span className="hidden items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-gray-600 md:flex">
                <ArrowRight size={12} className="text-canvas-primary" /> {filtered.length} results
              </span>
            </div>

            {filtered.length === 0 ? (
              <div className="mt-6 flex min-h-[260px] flex-col items-center justify-center rounded-[1.75rem] border border-dashed border-white/10 bg-white/[0.02] px-6 text-center">
                <Lightbulb size={20} className="mb-4 text-white" />
                <h3 className="text-xl font-bold">No active patterns</h3>
                <p className="mt-2 max-w-md text-sm italic text-gray-400">
                  Adjust your filters or start a new synthesis from the Create Hub.
                </p>
              </div>
            ) : (
              <div className="mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-2 pb-6">
                {filtered.map((thread) => {
                  const hex = moodColors[thread.mood] ?? moodColors.focus;
                  const moodLabel = coreMoods.find((option) => option.id === thread.mood)?.label ?? thread.mood;
                  return (
                    <article
                      key={thread.id}
                      className="group relative flex h-[380px] max-w-[350px] min-w-[85vw] shrink-0 snap-start cursor-pointer flex-col overflow-hidden rounded-[2.5rem] border border-white/5 text-white transition-all duration-300 hover:border-white/20 md:min-w-[280px] lg:min-w-[320px]"
                      style={{ boxShadow: `0 20px 60px ${hex}33` }}
                      onClick={() => {
                        if (thread.isVault && !vaultUnlocked) {
                          setVaultModalThread(thread);
                        } else {
                          globalThis.location.assign(
                            `/threads/${encodeURIComponent(thread.id)}`,
                          );
                        }
                      }}
                    >
                      <div className="absolute inset-0">
                        {thread.coverImage
                          ? <img src={thread.coverImage} alt="" className="h-full w-full object-cover opacity-40 transition-opacity group-hover:opacity-60" />
                          : <div className="h-full w-full opacity-30" style={{ background: `linear-gradient(135deg, ${hex}22, transparent)` }} />}
                        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-black/40 to-black/80" />
                        {thread.isVault && !vaultUnlocked && (
                          <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-gradient-to-b from-black/20 to-black/80">
                            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-indigo-400/40 bg-indigo-500/20">
                              <Lock size={32} className="text-indigo-400" />
                            </div>
                            <p className="text-sm font-semibold">Click to Unlock</p>
                            <p className="text-xs text-gray-400">Private Vault</p>
                          </div>
                        )}
                      </div>
                      <div className={`relative z-10 flex h-full flex-col justify-between p-6 md:p-7 ${thread.isVault && !vaultUnlocked ? "opacity-40 blur-sm" : ""}`}>
                        <div className="mb-4 flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="h-2 w-2 animate-pulse rounded-full" style={{ backgroundColor: hex }} />
                            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[9px] font-bold uppercase tracking-[0.2em] text-gray-400">
                              {thread.isVault ? "Vault" : thread.isPublic ? "Public" : "Private"}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button type="button" aria-label="Favorite" onClick={(event) => { event.stopPropagation(); void updateThread(thread, { isFavorited: !thread.isFavorited }); }} className={`flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md ${thread.isFavorited ? "border-amber-500/40 bg-amber-500/10 text-amber-500" : "border-white/10 bg-black/50 text-gray-400"}`}><Heart size={14} fill={thread.isFavorited ? "currentColor" : "none"} /></button>
                            <button type="button" aria-label="Pin" onClick={(event) => { event.stopPropagation(); void updateThread(thread, { isPinned: !thread.isPinned }); }} className={`flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md ${thread.isPinned ? "border-blue-500/40 bg-blue-500/10 text-blue-500" : "border-white/10 bg-black/50 text-gray-400"}`}><Pin size={14} fill={thread.isPinned ? "currentColor" : "none"} /></button>
                            <button type="button" aria-label={thread.isArchived ? "Unarchive thread" : "Archive thread"} aria-pressed={thread.isArchived} onClick={(event) => { event.stopPropagation(); void updateThread(thread, { isArchived: !thread.isArchived }); }} className={`flex h-8 w-8 items-center justify-center rounded-full border border-white/10 ${thread.isArchived ? "bg-gray-500/20 text-gray-400" : "bg-black/50 text-gray-400 hover:bg-white/10 hover:text-white"}`}><Archive size={14} /></button>
                            <button type="button" aria-label="Delete" onClick={(event) => { event.stopPropagation(); setPendingDelete(thread); }} className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-black/50 text-gray-600 hover:text-red-400"><Trash2 size={14} /></button>
                          </div>
                        </div>
                        <div className="mb-6 flex-1">
                          <h3 className="mb-3 line-clamp-3 text-xl font-bold tracking-tight md:text-2xl">{thread.title}</h3>
                          <p className="line-clamp-2 font-serif text-sm italic leading-relaxed text-gray-300">"{thread.description}"</p>
                        </div>
                        <div className="mb-6 flex items-center justify-between border-t border-white/10 pb-6">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="flex items-center gap-1.5 rounded-lg px-3 py-1 text-[8px] font-bold uppercase tracking-[0.15em]" style={{ backgroundColor: `${hex}22`, border: `1px solid ${hex}44`, color: hex }}>
                              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: hex }} /> {moodLabel}
                            </span>
                            {thread.format && <span className="rounded-lg border border-white/10 bg-white/5 px-3 py-1 text-[8px] font-bold uppercase tracking-[0.15em] text-gray-400">{thread.format}</span>}
                            <span className="rounded-lg border border-white/10 bg-white/10 px-3 py-1 text-[8px] font-bold uppercase tracking-[0.15em]">{thread.itemIds.length} Signals</span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-[8px] font-bold uppercase tracking-[0.15em] text-gray-500">Rooms</span>
                            <div className="flex -space-x-2">
                              {thread.sourceRoomIds.slice(0, 3).map((roomId) => (
                                <span key={roomId} className="flex h-5 w-5 items-center justify-center rounded-full border border-black/40 bg-white/15 text-[6px] font-bold text-white">{roomId.slice(0, 1).toUpperCase()}</span>
                              ))}
                            </div>
                          </div>
                          <a
                            href={`/threads/${encodeURIComponent(thread.id)}`}
                            aria-label="Open thread"
                            onClick={(event) => {
                              event.stopPropagation();
                              if (thread.isVault && !vaultUnlocked) {
                                event.preventDefault();
                                setVaultModalThread(thread);
                              }
                            }}
                            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-gray-500 hover:border-canvas-primary hover:bg-canvas-primary hover:text-black"
                          >
                            <ExternalLink size={12} />
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
      {showCreateModal && (
        <CreateThreadModal
          isDemo={isDemo}
          rooms={rooms}
          onClose={() => setShowCreateModal(false)}
          onCreated={(threadId) => {
            setShowCreateModal(false);
            globalThis.location.assign(
              `/threads/${encodeURIComponent(threadId)}`,
            );
          }}
        />
      )}
      {vaultModalThread && (
        <VaultGateModal
          onClose={() => setVaultModalThread(null)}
          onUnlock={() => {
            setVaultUnlocked(true);
            setVaultModalThread(null);
          }}
        />
      )}
      <ConfirmDeleteModal
        isOpen={pendingDelete !== null}
        title="Delete Thread?"
        description="This thread will be permanently removed from your vault. This action cannot be undone."
        onConfirm={() => {
          if (pendingDelete) void removeThread(pendingDelete);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </main>
  );
}
