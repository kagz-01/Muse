import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  Compass,
  Globe,
  Handshake,
  Lock,
  LoaderCircle,
  MessageSquare,
  Network,
  Plus,
  Users,
} from "lucide-react";
import CommunityCollaboratorCard from "../components/connections/CommunityCollaboratorCard";
import CommunityRoomCard, {
  type CommunityRoom,
} from "../components/connections/CommunityRoomCard";
import type { CommunityCollaborator } from "../components/connections/types";
import { useSoloMode } from "../components/layout/solo-mode-context";
import WisdomMap from "../components/connections/WisdomMap";
import { publishAppNotification } from "../utils/app-notifications";

type CommunityTab = "Discover" | "Network" | "Collab";

type CommunityCircle = {
  id: string;
  name: string;
  description: string;
  theme: string;
  memberCount: number;
  recentActivity: string;
  isJoined: boolean;
};

type PublicPerspective = {
  id: string;
  authorName: string;
  authorAvatar: string;
  mood: string;
  content: string;
  timestamp: string;
  tags: string[];
  alignCount: number;
  challengeCount: number;
};

type CollaborationSpark = {
  id: string;
  title: string;
  description: string;
  circleName: string;
  participants: number;
  urgency: string;
  actionLabel: string;
};

const publicDomains: CommunityRoom[] = [{
  id: "cr1",
  name: "The Civic Square",
  description: "Public archive of local policies and their societal impact.",
  memberCount: 412,
  coverImage:
    "https://images.unsplash.com/photo-1540910419892-4a36d2c3266c?auto=format&fit=crop&w=1200&q=80",
}];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function parseCircle(value: unknown): CommunityCircle | null {
  if (!isRecord(value) || typeof value.id !== "string" ||
    typeof value.name !== "string") return null;
  return {
    id: value.id,
    name: value.name,
    description: typeof value.description === "string" ? value.description : "",
    theme: typeof value.theme === "string" ? value.theme : "Emergent",
    memberCount: typeof value.memberCount === "number" &&
        Number.isFinite(value.memberCount)
      ? value.memberCount
      : 0,
    recentActivity: typeof value.recentActivity === "string"
      ? value.recentActivity
      : "",
    isJoined: value.isJoined === true,
  };
}

function parsePerspective(value: unknown): PublicPerspective | null {
  if (!isRecord(value) || typeof value.id !== "string" ||
    typeof value.content !== "string") return null;
  const author = isRecord(value.author) ? value.author : {};
  return {
    id: value.id,
    authorName: typeof author.name === "string" ? author.name : "Anonymous",
    authorAvatar: typeof author.avatar === "string" ? author.avatar : "",
    mood: typeof author.aura === "string" ? author.aura : "reflective",
    content: value.content,
    timestamp: typeof value.timestamp === "string" ? value.timestamp : "",
    tags: stringArray(value.tags),
    alignCount: typeof value.alignCount === "number" ? value.alignCount : 0,
    challengeCount: typeof value.challengeCount === "number"
      ? value.challengeCount
      : 0,
  };
}

function parseCollaborator(value: unknown): CommunityCollaborator | null {
  if (!isRecord(value) || typeof value.id !== "string" ||
    typeof value.name !== "string") return null;
  return {
    id: value.id,
    name: value.name,
    avatar: typeof value.avatar === "string" ? value.avatar : "",
    role: typeof value.role === "string" ? value.role : "Muse collaborator",
    status: typeof value.status === "string" ? value.status : "Reflecting",
    bio: typeof value.bio === "string" ? value.bio : "",
    sharedThemes: stringArray(value.sharedThemes),
    intelligenceProfile: typeof value.intelligenceProfile === "string"
      ? value.intelligenceProfile
      : "Synthesizer",
    matchPercentage: typeof value.matchPercentage === "number" &&
        Number.isFinite(value.matchPercentage)
      ? value.matchPercentage
      : 0,
    matchReason: typeof value.matchReason === "string" ? value.matchReason : "",
    aura: typeof value.aura === "string" ? value.aura : "#818cf8",
  };
}

function parseCollaboration(value: unknown): CollaborationSpark | null {
  if (!isRecord(value) || typeof value.id !== "string" ||
    typeof value.title !== "string") return null;
  return {
    id: value.id,
    title: value.title,
    description: typeof value.description === "string" ? value.description : "",
    circleName: typeof value.circleName === "string" ? value.circleName : "",
    participants: typeof value.participants === "number" ? value.participants : 0,
    urgency: typeof value.urgency === "string" ? value.urgency : "Low",
    actionLabel: typeof value.actionLabel === "string"
      ? value.actionLabel
      : "Explore collaboration",
  };
}

export const Route = createFileRoute("/connections")({
  component: ConnectionsPage,
});

function ConnectionsPage() {
  const { enabled: soloMode, toggle: toggleSoloMode } = useSoloMode();
  const [activeTab, setActiveTab] = useState<CommunityTab>("Discover");
  const [discoverView, setDiscoverView] = useState<"feed" | "map">("feed");
  const [activeProfileFilter, setActiveProfileFilter] = useState("All");
  const [selectedTheme, setSelectedTheme] = useState<string | null>(null);
  const [circles, setCircles] = useState<CommunityCircle[]>([]);
  const [stream, setStream] = useState<PublicPerspective[]>([]);
  const [collaborators, setCollaborators] = useState<CommunityCollaborator[]>([]);
  const [collaborations, setCollaborations] = useState<CollaborationSpark[]>([]);
  const [isDemo, setIsDemo] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState({ name: "", description: "", theme: "" });

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const [sessionResponse, circlesResponse, streamResponse, collaboratorsResponse, collaborationsResponse] = await Promise.all([
          fetch("/api/auth/session", {
            credentials: "same-origin",
            signal: controller.signal,
          }),
          fetch("/api/community/circles", {
            credentials: "same-origin",
            signal: controller.signal,
          }),
          fetch("/api/community/stream", {
            credentials: "same-origin",
            signal: controller.signal,
          }),
          fetch("/api/community/collaborators", {
            credentials: "same-origin",
            signal: controller.signal,
          }),
          fetch("/api/community/collaborations", {
            credentials: "same-origin",
            signal: controller.signal,
          }),
        ]);
        if ([sessionResponse, circlesResponse, streamResponse, collaboratorsResponse, collaborationsResponse]
          .some((response) => response.status === 401)) {
          globalThis.location.replace("/auth?mode=login");
          return;
        }
        const responses = [
          [sessionResponse, "session"],
          [circlesResponse, "circles"],
          [streamResponse, "public stream"],
          [collaboratorsResponse, "collaborators"],
          [collaborationsResponse, "collaborations"],
        ] as const;
        for (const [response, label] of responses) {
          if (!response.ok) {
            throw new Error(await response.text() || `Unable to load ${label}.`);
          }
        }
        const [sessionValue, circlesValue, streamValue, collaboratorsValue, collaborationsValue]: [
          unknown,
          unknown,
          unknown,
          unknown,
          unknown,
        ] = await Promise.all([
          sessionResponse.json(),
          circlesResponse.json(),
          streamResponse.json(),
          collaboratorsResponse.json(),
          collaborationsResponse.json(),
        ]);
        if (!isRecord(sessionValue) || !isRecord(circlesValue) ||
          !Array.isArray(circlesValue.circles) || !isRecord(streamValue) ||
          !Array.isArray(streamValue.stream) || !isRecord(collaboratorsValue) ||
          !Array.isArray(collaboratorsValue.collaborators) ||
          !isRecord(collaborationsValue) ||
          !Array.isArray(collaborationsValue.collaborations)) {
          throw new Error("The community response is invalid.");
        }
        const parsedCircles = circlesValue.circles.map(parseCircle);
        const parsedStream = streamValue.stream.map(parsePerspective);
        const parsedCollaborators = collaboratorsValue.collaborators.map(parseCollaborator);
        const parsedCollaborations = collaborationsValue.collaborations.map(parseCollaboration);
        if (parsedCircles.some((circle) => circle === null)) {
          throw new Error("The circle list contains an invalid entry.");
        }
        if (parsedStream.some((entry) => entry === null) ||
          parsedCollaborators.some((entry) => entry === null) ||
          parsedCollaborations.some((entry) => entry === null)) {
          throw new Error("The community response contains an invalid entry.");
        }
        if (!controller.signal.aborted) {
          setIsDemo(sessionValue.isDemo === true);
          setCircles(parsedCircles.filter(
            (circle): circle is CommunityCircle => circle !== null,
          ));
          setStream(parsedStream.filter(
            (entry): entry is PublicPerspective => entry !== null,
          ));
          setCollaborators(parsedCollaborators.filter(
            (entry): entry is CommunityCollaborator => entry !== null,
          ));
          setCollaborations(parsedCollaborations.filter(
            (entry): entry is CollaborationSpark => entry !== null,
          ));
        }
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : String(loadError));
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    })();
    return () => controller.abort();
  }, []);

  const createCircle = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setIsCreating(true);
    try {
      const response = await fetch("/api/community/circles", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name.trim(),
          description: draft.description.trim(),
          theme: draft.theme.trim() || "Emergent",
        }),
      });
      if (response.status === 401) {
        globalThis.location.replace("/auth?mode=login");
        return;
      }
      if (!response.ok) {
        const result: unknown = await response.json().catch(() => null);
        throw new Error(isRecord(result) && typeof result.error === "string"
          ? result.error
          : "Unable to create circle.");
      }
      const result: unknown = await response.json();
      if (!isRecord(result) || typeof result.circleId !== "string") {
        throw new Error("The circle creation response is invalid.");
      }
      const circleId = result.circleId;
      setCircles((current) => [{
        id: circleId,
        name: draft.name.trim(),
        description: draft.description.trim(),
        theme: draft.theme.trim() || "Emergent",
        memberCount: 1,
        recentActivity: "Circle founded.",
        isJoined: true,
      }, ...current]);
      setDraft({ name: "", description: "", theme: "" });
      setCreateOpen(false);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : String(createError));
    } finally {
      setIsCreating(false);
    }
  };

  const joinCircle = async (circleId: string) => {
    setError("");
    try {
      const response = await fetch("/api/circles/join", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ circleId }),
      });
      if (response.status === 401) {
        globalThis.location.replace("/auth?mode=login");
        return;
      }
      if (!response.ok) {
        const result: unknown = await response.json().catch(() => null);
        throw new Error(isRecord(result) && typeof result.error === "string"
          ? result.error
          : "Unable to join circle.");
      }
      const result: unknown = await response.json();
      if (!isRecord(result) || typeof result.memberCount !== "number") {
        throw new Error("The membership response is invalid.");
      }
      const memberCount = result.memberCount;
      const circleName = circles.find((circle) => circle.id === circleId)?.name ??
        "this circle";
      setCircles((current) => current.map((circle) =>
        circle.id === circleId
          ? { ...circle, isJoined: true, memberCount }
          : circle
      ));
      publishAppNotification({
        title: "Circle Joined",
        message: `You are now part of "${circleName}".`,
      });
    } catch (joinError) {
      setError(joinError instanceof Error ? joinError.message : String(joinError));
    }
  };

  const themes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of stream) {
      for (const theme of entry.tags) {
        counts.set(theme, (counts.get(theme) ?? 0) + 1);
      }
    }
    if (counts.size === 0) {
      for (const circle of circles) {
        counts.set(circle.theme, (counts.get(circle.theme) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [circles, stream]);

  const visibleStream = useMemo(
    () => selectedTheme
      ? stream.filter((entry) => entry.tags.includes(selectedTheme))
      : stream,
    [selectedTheme, stream],
  );

  const visibleCollaborators = useMemo(
    () => collaborators
      .filter((collaborator) =>
        activeProfileFilter === "All" ||
        collaborator.intelligenceProfile === activeProfileFilter
      )
      .sort((a, b) => b.matchPercentage - a.matchPercentage),
    [activeProfileFilter, collaborators],
  );

  const hasPublicThemes = stream.some((entry) => entry.tags.length > 0);
  const selectTheme = (theme: string | null) => {
    if (hasPublicThemes) {
      setSelectedTheme(theme);
      setActiveTab("Discover");
      setDiscoverView("feed");
    } else {
      setSelectedTheme(null);
      setActiveTab("Network");
    }
  };

  const tabs: { id: CommunityTab; label: string; icon: typeof Compass }[] = [
    { id: "Discover", label: "Discover", icon: Compass },
    { id: "Network", label: "Network", icon: Network },
    { id: "Collab", label: "Collaborations", icon: Handshake },
  ];

  return (
    <main className="min-h-screen bg-[#0a0a0a] px-5 py-8 pb-32 text-white md:px-10">
      <div className="mx-auto w-full max-w-7xl space-y-8 md:space-y-12">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
            </span>
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">Community Pulse</span>
          </div>
          <p className="text-xs text-gray-400">
            {stream.length} public thoughts · {circles.length} circles · {collaborators.length} potential collaborators
          </p>
        </div>

        <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-[#0d0d0d] p-6 shadow-2xl md:rounded-[3rem] md:p-12">
          <div className="pointer-events-none absolute -right-20 -top-20 h-80 w-80 rounded-full bg-indigo-500/10 blur-3xl" />
          <div className="relative z-10">
            <div className="flex flex-col justify-between gap-8 xl:flex-row xl:items-start">
              <div className="max-w-3xl">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.25em] text-indigo-300">
                  <Globe size={13} /> Live Network Stream
                </span>
                <h1 className="mt-7 text-4xl font-bold tracking-tight sm:text-5xl md:text-7xl">
                  Resonate with the <span className="font-serif italic text-gray-400">collective.</span>
                </h1>
              </div>
              <div className="w-full rounded-2xl border border-white/10 bg-black/30 p-5 sm:max-w-sm">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-gray-500">Circle Membership</span>
                  <span className="text-xs font-mono font-bold text-emerald-300">
                    {circles.reduce((total, circle) => total + circle.memberCount, 0)} total
                  </span>
                </div>
                {circles.length > 0 ? (
                  <div className="space-y-3">
                    {circles.slice(0, 4).map((circle) => {
                      const maxMembers = Math.max(1, ...circles.map((item) => item.memberCount));
                      return (
                        <div key={circle.id}>
                          <div className="mb-1 flex justify-between gap-2 text-[10px] text-gray-400">
                            <span className="truncate">{circle.name}</span>
                            <span>{circle.memberCount}</span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
                            <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400" style={{ width: `${Math.max(4, circle.memberCount / maxMembers * 100)}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : <p className="text-xs text-gray-500">Circle activity will appear here.</p>}
              </div>
            </div>

            <p className="mt-7 max-w-3xl border-l-2 border-indigo-500/40 bg-gradient-to-r from-indigo-500/5 to-transparent py-2 pl-5 font-serif text-base italic leading-relaxed text-gray-400 md:text-lg">
              You have entered the public ledger. This is not a feed for consumption; it is a live stream of raw intellectual synthesis. Discover emerging patterns, trace the lineage of ideas, and connect with nodes operating at your frequency.
            </p>

            <nav aria-label="Community sections" className="mt-9 flex gap-2 overflow-x-auto border-b border-white/10 pb-3">
              {tabs.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={activeTab === id}
                  onClick={() => setActiveTab(id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-full px-5 py-3 text-[10px] font-bold uppercase tracking-[0.18em] transition ${activeTab === id ? "bg-white text-black shadow-lg" : "text-gray-400 hover:bg-white/10 hover:text-white"}`}
                >
                  <Icon size={15} /> {label}
                </button>
              ))}
            </nav>

            {themes.length > 0 && (
              <div className="mt-7 grid gap-5 border-t border-white/5 pt-6 sm:grid-cols-[1fr_auto] sm:items-center">
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.25em] text-gray-500">Community Theme Pulse</p>
                  <p className="mt-1 font-serif text-xs italic text-gray-600">Themes present in public thoughts and active circles.</p>
                </div>
                <div className="flex max-w-full flex-wrap gap-2">
                  {themes.map(([theme, count]) => (
                    <button
                      key={theme}
                      type="button"
                      aria-pressed={selectedTheme === theme}
                      onClick={() => selectTheme(selectedTheme === theme ? null : theme)}
                      className={`rounded-full border px-3 py-1.5 text-[9px] font-bold uppercase tracking-wider ${selectedTheme === theme ? "border-cyan-300/50 bg-cyan-300/15 text-cyan-200" : "border-white/10 bg-white/5 text-gray-400"}`}
                    >
                      {theme} · {count}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {soloMode ? (
          <section className="flex min-h-[500px] flex-col items-center justify-center py-20 text-center animate-in fade-in zoom-in-95">
            <div className="relative mb-12">
              <div className="flex h-56 w-56 animate-[spin_30s_linear_infinite] items-center justify-center rounded-full border border-dashed border-canvas-primary/20">
                <div className="h-40 w-40 rounded-full border border-canvas-primary/40" />
              </div>
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="flex h-24 w-24 items-center justify-center rounded-[2rem] border border-canvas-primary/40 bg-canvas-primary/20 shadow-[0_0_80px_rgba(99,102,241,0.3)]">
                  <Lock size={40} className="text-canvas-primary" />
                </div>
              </div>
            </div>

            <h2 className="mb-6 font-serif text-4xl font-bold italic text-white sm:text-5xl">
              Sovereign Silence is Active.
            </h2>
            <p className="mx-auto mb-12 max-w-lg font-serif text-lg italic leading-relaxed text-gray-500 sm:mb-16 sm:text-xl">
              You are currently in Solo Mode. The communal pulse is muffled to
              prioritize your private introspection.
            </p>

            <div className="flex flex-col gap-4 sm:flex-row sm:gap-6">
              <button
                type="button"
                onClick={() => void toggleSoloMode()}
                className="flex cursor-pointer items-center justify-center gap-4 rounded-3xl bg-white px-8 py-5 text-[11px] font-bold uppercase tracking-[0.2em] text-black shadow-2xl transition-all hover:-translate-y-1 active:scale-95 sm:px-12 sm:py-6"
              >
                <Globe size={18} />
                Establish Collective Link
              </button>
              <button
                type="button"
                onClick={() => globalThis.history.back()}
                className="flex cursor-pointer items-center justify-center gap-4 rounded-3xl border border-white/10 bg-white/5 px-8 py-5 text-[11px] font-bold uppercase tracking-[0.2em] text-gray-500 transition-all hover:bg-white/10 hover:text-white active:scale-95 sm:px-12 sm:py-6"
              >
                <ArrowLeft size={18} />
                Return to Private Vault
              </button>
            </div>
          </section>
        ) : (
          <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {isDemo && (
            <p className="text-xs text-gray-500">
              Circle creation and membership are available after registration.
            </p>
          )}
          <button
            type="button"
            onClick={() => setCreateOpen((open) => !open)}
            disabled={isLoading || isDemo}
            className="ml-auto inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-xs font-bold uppercase text-black disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus size={15} /> Create circle
          </button>
        </div>
        {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{error}</p>}

        {createOpen && (
          <form onSubmit={createCircle} className="grid gap-4 rounded-3xl border border-white/10 bg-white/[0.03] p-6">
            <h2 className="text-xl font-semibold">Start a circle</h2>
            <label className="grid gap-2 text-xs font-bold uppercase tracking-widest text-gray-400">
              Name
              <input required maxLength={120} value={draft.name} onChange={(event) => setDraft((current) => ({ ...current, name: event.currentTarget.value }))} className="rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm font-normal normal-case tracking-normal text-white" />
            </label>
            <label className="grid gap-2 text-xs font-bold uppercase tracking-widest text-gray-400">
              Purpose
              <textarea required maxLength={2000} value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.currentTarget.value }))} rows={3} className="rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm font-normal normal-case tracking-normal text-white" />
            </label>
            <label className="grid gap-2 text-xs font-bold uppercase tracking-widest text-gray-400">
              Theme
              <input value={draft.theme} onChange={(event) => setDraft((current) => ({ ...current, theme: event.currentTarget.value }))} placeholder="Emergent" maxLength={120} className="rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm font-normal normal-case tracking-normal text-white" />
            </label>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setCreateOpen(false)} className="rounded-xl border border-white/10 px-4 py-3 text-xs font-bold uppercase tracking-widest">Cancel</button>
              <button type="submit" disabled={isCreating} className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-xs font-bold uppercase tracking-widest text-black disabled:opacity-60">
                {isCreating && <LoaderCircle size={14} className="animate-spin" />}
                Create circle
              </button>
            </div>
          </form>
        )}

        {isLoading ? (
          <div className="flex min-h-56 flex-col items-center justify-center text-xs font-bold uppercase tracking-widest text-gray-500">
            <LoaderCircle size={28} className="mb-4 animate-spin text-emerald-400" /> Syncing community ledger...
          </div>
        ) : activeTab === "Discover" ? (
          <section aria-labelledby="discovery-heading" className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/5 pb-4">
              <h2 id="discovery-heading" className="flex items-center gap-3 text-2xl font-bold">
                <Compass size={23} className="text-indigo-300" /> Discovery Feed
              </h2>
              <div className="flex rounded-full border border-white/10 bg-black/30 p-1">
                {(["feed", "map"] as const).map((view) => (
                  <button key={view} type="button" aria-pressed={discoverView === view} onClick={() => setDiscoverView(view)} className={`rounded-full px-5 py-2 text-[10px] font-bold uppercase tracking-widest ${discoverView === view ? "bg-indigo-500 text-white" : "text-gray-500 hover:text-white"}`}>
                    {view === "feed" ? "Feed" : "Map"}
                  </button>
                ))}
              </div>
            </div>
            {discoverView === "feed" ? (
              visibleStream.length > 0 ? (
                <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {visibleStream.map((entry) => (
                    <article key={entry.id} className="flex flex-col rounded-3xl border border-white/10 bg-white/[0.03] p-6">
                      <div className="flex items-center gap-3">
                        {entry.authorAvatar ? (
                          <img src={entry.authorAvatar} alt="" className="h-10 w-10 rounded-xl object-cover" />
                        ) : (
                          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-sm font-bold text-indigo-200">{entry.authorName.slice(0, 1)}</span>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{entry.authorName}</p>
                          <p className="text-[10px] text-gray-500">{entry.timestamp ? new Date(entry.timestamp).toLocaleDateString() : "Recently"}</p>
                        </div>
                        <span className="ml-auto rounded-full bg-white/5 px-3 py-1 text-[9px] font-bold uppercase tracking-widest text-cyan-200">{entry.mood}</span>
                      </div>
                      <p className="mt-5 flex-1 whitespace-pre-wrap font-serif text-sm leading-relaxed text-gray-300">{entry.content}</p>
                      {entry.tags.length > 0 && (
                        <div className="mt-5 flex flex-wrap gap-2">
                          {entry.tags.slice(0, 5).map((tag) => (
                            <button key={tag} type="button" onClick={() => setSelectedTheme(tag)} className="rounded-full border border-white/10 px-2.5 py-1 text-[9px] text-gray-400 hover:text-white">#{tag}</button>
                          ))}
                        </div>
                      )}
                      <div className="mt-5 flex items-center gap-4 border-t border-white/10 pt-4 text-xs text-gray-500">
                        <span>{entry.alignCount} resonating</span>
                        <span>{entry.challengeCount} challenging</span>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="rounded-3xl border border-dashed border-white/10 px-6 py-12 text-center font-serif italic text-gray-500">
                  {selectedTheme ? `No public thoughts are tagged ${selectedTheme}.` : "The public thought stream is quiet."}
                </p>
              )
            ) : (
              <WisdomMap onEnterLedger={selectTheme} />
            )}
          </section>
        ) : activeTab === "Network" ? (
          <div className="space-y-14">
            <section aria-labelledby="match-grid-heading" className="space-y-7">
              <div className="flex flex-col justify-between gap-5 xl:flex-row xl:items-end">
                <div>
                  <h2 id="match-grid-heading" className="flex items-center gap-3 text-2xl font-bold md:text-3xl">
                    <Network size={26} className="text-emerald-400" /> Cognitive Match Grid
                  </h2>
                  <p className="mt-2 font-serif italic text-gray-500">Sorted by resonance alignment with shared public themes.</p>
                </div>
                <div className="flex flex-wrap gap-1 rounded-full border border-white/10 bg-white/5 p-1">
                  {["All", "Architect", "Synthesizer", "Challenger"].map((profile) => (
                    <button key={profile} type="button" aria-pressed={activeProfileFilter === profile} onClick={() => setActiveProfileFilter(profile)} className={`rounded-full px-3 py-2 text-[9px] font-bold uppercase tracking-wider sm:px-4 ${activeProfileFilter === profile ? "bg-emerald-400 text-black" : "text-gray-500 hover:text-white"}`}>
                      {profile}
                    </button>
                  ))}
                </div>
              </div>
              {visibleCollaborators.length > 0 ? (
                <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {visibleCollaborators.map((collaborator) => (
                    <CommunityCollaboratorCard
                      key={collaborator.id}
                      collaborator={collaborator}
                    />
                  ))}
                </div>
              ) : (
                <p className="rounded-2xl border border-dashed border-white/10 p-8 text-sm text-gray-500">No collaborators match this profile filter yet.</p>
              )}
            </section>

            <section aria-labelledby="active-domains-heading" className="space-y-6 border-t border-white/5 pt-10">
              <div>
                <h2 id="active-domains-heading" className="flex items-center gap-3 text-2xl font-bold"><MessageSquare size={24} className="text-cyan-300" /> Active Domains</h2>
                <p className="mt-2 text-sm text-gray-500">Join a circle to grow ideas with people on the same wavelength.</p>
              </div>
              {circles.length > 0 ? (
                <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {circles.map((circle) => (
                    <article key={circle.id} className="flex flex-col rounded-3xl border border-white/10 bg-white/[0.03] p-6">
                      <div className="flex items-center justify-between gap-3">
                        <span className="rounded-full bg-indigo-500/10 px-3 py-1 text-[9px] font-bold uppercase tracking-widest text-indigo-200">{circle.theme}</span>
                        <span className="inline-flex items-center gap-1 text-xs text-gray-500"><Users size={13} /> {circle.memberCount}</span>
                      </div>
                      <h3 className="mt-5 text-xl font-semibold">{circle.name}</h3>
                      <p className="mt-3 flex-1 text-sm leading-relaxed text-gray-400">{circle.description || "A Muse community circle."}</p>
                      {circle.recentActivity && <p className="mt-4 border-t border-white/10 pt-4 text-xs text-gray-500">{circle.recentActivity}</p>}
                      <button type="button" onClick={() => void joinCircle(circle.id)} disabled={circle.isJoined || isDemo} className="mt-5 rounded-xl border border-white/10 px-4 py-3 text-xs font-bold uppercase tracking-widest transition hover:border-cyan-300/40 disabled:cursor-not-allowed disabled:opacity-60">
                        {circle.isJoined ? "Joined" : isDemo ? "Register to join" : "Join circle"}
                      </button>
                    </article>
                  ))}
                </div>
              ) : <p className="rounded-2xl border border-dashed border-white/10 p-8 text-sm text-gray-500">No public domains are available yet.</p>}
            </section>

            <section aria-labelledby="public-domains-heading" className="space-y-6 border-t border-white/5 pt-10">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 id="public-domains-heading" className="flex items-center gap-3 text-2xl font-bold">
                  <Globe size={24} className="text-gray-500" />
                  Public Domains
                </h2>
                <button type="button" className="text-[10px] font-bold uppercase tracking-[0.3em] text-canvas-primary hover:underline">
                  Explore All
                </button>
              </div>
              <div className="flex gap-6 overflow-x-auto pb-4 scrollbar-hide">
                {publicDomains.map((room) => (
                  <CommunityRoomCard key={room.id} room={room} />
                ))}
              </div>
            </section>
          </div>
        ) : (
          <section aria-labelledby="collaborations-heading" className="space-y-7">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-300">Collaboration Layer</p>
              <h2 id="collaborations-heading" className="mt-3 text-3xl font-bold">Turn resonance into shared work.</h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-gray-400">These are bridges from thought to action: a place to convert a spark into a ritual, a thread, or a meaningful collaboration.</p>
            </div>
            {collaborations.length > 0 ? (
              <div className="grid gap-5 lg:grid-cols-2">
                {collaborations.map((spark) => (
                  <article key={spark.id} className="rounded-3xl border border-white/10 bg-white/[0.03] p-6 md:p-8">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[9px] font-bold uppercase tracking-[0.25em] text-emerald-300">{spark.urgency} signal</span>
                      <span className="text-xs text-gray-500">{spark.participants} participants</span>
                    </div>
                    <h3 className="mt-5 text-xl font-semibold">{spark.title}</h3>
                    <p className="mt-3 text-sm leading-relaxed text-gray-400">{spark.description}</p>
                    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                      <span className="text-[9px] font-bold uppercase tracking-[0.25em] text-gray-500">{spark.circleName}</span>
                      <button type="button" className="rounded-full border border-cyan-300/30 bg-cyan-300/10 px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-cyan-200">
                        {spark.actionLabel}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : <p className="rounded-2xl border border-dashed border-white/10 p-8 text-sm text-gray-500">No active collaboration sparks yet.</p>}
          </section>
        )}
          </>
        )}
      </div>
    </main>
  );
}
