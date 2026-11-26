import { useEffect, useMemo, useState } from "react";
import * as Icons from "lucide-react";
import type { MuseItem } from "../../server/items";
import type { MuseJournalEntry } from "../../server/journal";
import type { MuseRoom } from "../../server/rooms";
import type { MuseThread } from "../../server/threads";

interface DashboardUser {
  id: string;
  name?: string;
  username?: string;
  email?: string;
  timezone?: string;
  cognitiveStreak: number;
  resonanceScore: number;
}

interface DashboardData {
  user: DashboardUser;
  isDemo: boolean;
  rooms: MuseRoom[];
  journalEntries: MuseJournalEntry[];
  threads: MuseThread[];
  items: MuseItem[];
  serviceHealth: { status: "healthy" | "degraded" } | null;
}

type GreetingPeriod = "morning" | "afternoon" | "evening";

const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const timeMessages: Record<GreetingPeriod, string[]> = {
  morning: [
    "A fresh canvas awaits your thoughts.",
    "The dawn carries new patterns. What will you synthesize?",
    "Begin with intention. End with clarity.",
  ],
  afternoon: [
    "You're in the flow. Keep the synthesis going.",
    "Momentum builds. Your threads are weaving something.",
    "The afternoon is yours. What deserves your attention?",
  ],
  evening: [
    "Reflect on the patterns that emerged today.",
    "The quiet hours are for deep contemplation.",
    "Let the day's noise settle. What remains is signal.",
  ],
};

const humorMessages: Record<GreetingPeriod, string[]> = {
  morning: [
    "I brewed the dashboard early so your ideas could wake up before the rest of the internet.",
    "Coffee is optional. Momentum is not.",
    "The day is soft right now. Perfect time to make it productive.",
  ],
  afternoon: [
    "The session is warm, the lights are on, and the excuses are running out.",
    "Afternoons are for turning scattered thoughts into something that looks intentional.",
    "You still have time to impress your future self.",
  ],
  evening: [
    "The noise is settling down, which is usually a sign the good ideas are about to show up.",
    "Evening mode: fewer distractions, sharper signal, slightly more dramatic lighting.",
    "A quiet hour is a good hour for intelligent trouble.",
  ],
};

function getTimeContext(timeZone?: string) {
  let hour = new Date().getHours();
  if (timeZone) {
    try {
      hour = Number(
        new Intl.DateTimeFormat("en-US", {
          hour: "2-digit",
          hour12: false,
          timeZone,
        }).format(new Date()),
      );
    } catch (error) {
      console.warn("Unable to use profile timezone for dashboard greeting.", error);
    }
  }
  if (hour >= 5 && hour < 12) {
    return {
      greeting: "Good morning",
      period: "morning" as const,
      hex: "#f59e0b",
      message: timeMessages.morning[
        Math.floor(Math.random() * timeMessages.morning.length)
      ],
    };
  }
  if (hour >= 12 && hour < 18) {
    return {
      greeting: "Good afternoon",
      period: "afternoon" as const,
      hex: "#0ea5e9",
      message: timeMessages.afternoon[
        Math.floor(Math.random() * timeMessages.afternoon.length)
      ],
    };
  }
  return {
    greeting: "Good evening",
    period: "evening" as const,
    hex: "#6366f1",
    message: timeMessages.evening[
      Math.floor(Math.random() * timeMessages.evening.length)
    ],
  };
}

function toMillis(timestamp: string | Date | null): number {
  if (timestamp instanceof Date) return timestamp.getTime();
  if (!timestamp) return 0;
  const parsed = Date.parse(timestamp);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function journalTitle(entry: MuseJournalEntry): string {
  const title = entry.rawThought.trim().split(/\r?\n/, 1)[0] ?? "";
  return title.length > 60 ? `${title.slice(0, 57)}…` : title || "Untitled Entry";
}

function demoJournalSeeds(): MuseJournalEntry[] {
  const now = Date.now();
  const seedEntries = [
    {
      id: "demo-j1",
      rawThought:
        "The most useful systems are the ones that reduce friction without flattening the human layer. I keep noticing how much trust lives in the small repeatable behaviors we barely name. When I write them down, I can see the architecture behind my own peace.",
      mood: "reflective",
      tags: ["systems", "trust", "clarity", "ritual"],
      age: 2,
    },
    {
      id: "demo-j2",
      rawThought:
        "The rituals I keep are not ornamental. They are bridge points between the chaotic world outside and the steadier version of me that shows up when I slow down. A simple page, a consistent cup of tea, a few minutes of silence. These are not extras. They are the infrastructure of attention.",
      mood: "grounded",
      tags: ["ritual", "attention", "identity", "reflection"],
      age: 5,
    },
  ];
  return seedEntries.map((entry) => {
    const createdAt = new Date(now - entry.age * 24 * 60 * 60 * 1000);
    return {
      id: entry.id,
      userId: "__demo__",
      threadId: null,
      rawThought: entry.rawThought,
      mood: entry.mood,
      tags: entry.tags,
      isFavorited: true,
      isPinned: false,
      isArchived: false,
      isPublic: true,
      synthesizedContext: null,
      createdAt,
      updatedAt: createdAt,
    };
  });
}

function readDemoJournalEntries(): MuseJournalEntry[] {
  const stored = globalThis.localStorage.getItem("muse_journal_v2");
  if (!stored) return demoJournalSeeds();

  const entries: unknown = JSON.parse(stored);
  if (!Array.isArray(entries)) {
    throw new Error("Saved demo journal data is invalid.");
  }
  return entries.flatMap((entry): MuseJournalEntry[] => {
    if (
      typeof entry !== "object" || entry === null ||
      typeof (entry as { id?: unknown }).id !== "string" ||
      typeof (entry as { body?: unknown }).body !== "string"
    ) return [];
    const value = entry as {
      id: string;
      body: string;
      mood?: string;
      tags?: unknown;
      isFavorited?: boolean;
      isPinned?: boolean;
      isArchived?: boolean;
      isPublic?: boolean;
      createdAt?: number;
      updatedAt?: number;
    };
    const createdAt = new Date(value.createdAt ?? Date.now());
    return [{
      id: value.id,
      userId: "__demo__",
      threadId: null,
      rawThought: value.body,
      mood: value.mood ?? "reflective",
      tags: Array.isArray(value.tags)
        ? value.tags.filter((tag): tag is string => typeof tag === "string")
        : [],
      isFavorited: value.isFavorited === true,
      isPinned: value.isPinned === true,
      isArchived: value.isArchived === true,
      isPublic: value.isPublic === true,
      synthesizedContext: null,
      createdAt,
      updatedAt: new Date(value.updatedAt ?? createdAt.getTime()),
    }];
  });
}

function activeStreakCount(): number {
  const fallback = [
    { expiresAt: Date.now() + 22 * 60 * 60 * 1000 },
    { expiresAt: Date.now() + 3 * 60 * 60 * 1000 },
    { expiresAt: Date.now() + 19 * 60 * 60 * 1000 },
  ];
  try {
    const stored = globalThis.localStorage.getItem("muse-streaks");
    const streaks: unknown = stored ? JSON.parse(stored) : fallback;
    if (!Array.isArray(streaks) || streaks.length === 0) {
      return fallback.length;
    }
    return streaks.filter((streak) =>
      typeof streak === "object" && streak !== null &&
      typeof (streak as { expiresAt?: unknown }).expiresAt === "number" &&
      (streak as { expiresAt: number }).expiresAt > Date.now()
    ).length;
  } catch (error) {
    console.error("Unable to read active streak links.", error);
    return fallback.length;
  }
}

export async function loadPulseHomeData(
  signal: AbortSignal,
): Promise<DashboardData> {
  const paths = [
    "/api/auth/session",
    "/api/profile",
    "/api/user/settings",
    "/api/rooms",
    "/api/journal",
    "/api/threads",
    "/api/items",
    "/api/health/services",
  ] as const;
  const responses = await Promise.all(
    paths.map((path) => fetch(path, { credentials: "same-origin", signal })),
  );
  const sessionResponse = responses[0];
  if (sessionResponse.status === 401) {
    globalThis.location.replace("/");
    throw new Error("Your session has expired.");
  }

  const labels = [
    "Session",
    "Profile",
    "Settings",
    "Rooms",
    "Journal",
    "Threads",
    "Items",
  ];
  for (let index = 0; index < labels.length; index += 1) {
    const response = responses[index];
    if (!response.ok) {
      throw new Error(
        `${labels[index]} request failed (${response.status}): ${
          await response.text()
        }`,
      );
    }
  }

  const [session, profile, settings, rooms, journalEntries, threads, items] =
    await Promise.all(
      responses.slice(0, 7).map((response) => response.json()),
    ) as [
      { id: string; name?: string; username?: string; email?: string; isDemo?: boolean },
      { current_streak?: number; resonance_score?: number; username?: string; name?: string },
      { name?: string; preferences?: { profile?: { timezone?: string } } },
      MuseRoom[],
      MuseJournalEntry[],
      MuseThread[],
      MuseItem[],
    ];
  const serviceHealth = responses[7].ok
    ? await responses[7].json() as { status: "healthy" | "degraded" }
    : null;
  const isDemo = session.isDemo === true;

  return {
    user: {
      id: session.id,
      name: settings.name ?? profile.name ?? session.name,
      username: profile.username ?? session.username,
      email: session.email,
      timezone: settings.preferences?.profile?.timezone,
      cognitiveStreak: profile.current_streak ?? 0,
      resonanceScore: profile.resonance_score ?? 0,
    },
    isDemo,
    rooms,
    journalEntries: isDemo ? readDemoJournalEntries() : journalEntries,
    threads,
    items,
    serviceHealth,
  };
}

export default function PulseHome() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const [quickCaptureText, setQuickCaptureText] = useState("");
  const [isCapturing, setIsCapturing] = useState(false);
  const [heroGreeting, setHeroGreeting] = useState("");
  const [heroPrompt, setHeroPrompt] = useState("");
  const [aiGreeting, setAiGreeting] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [timeContext, setTimeContext] = useState<ReturnType<typeof getTimeContext>>({
    greeting: "Good morning",
    period: "morning" as const,
    hex: "#f59e0b",
    message: timeMessages.morning[0],
  });
  const [activeLinks, setActiveLinks] = useState(0);
  const [pulseIndex, setPulseIndex] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void loadPulseHomeData(controller.signal)
      .then(setData)
      .catch((loadError: unknown) => {
        if (controller.signal.aborted) return;
        console.error("Dashboard loading failed.", loadError);
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load your dashboard.",
        );
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const context = getTimeContext(data?.user.timezone);
    setTimeContext(context);
    setActiveLinks(activeStreakCount());
    requestAnimationFrame(() => setMounted(true));
  }, [data?.user.timezone]);

  useEffect(() => {
    const timer = globalThis.setInterval(() => {
      setPulseIndex((index) => (index + 1) % 4);
    }, 5_000);
    return () => globalThis.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!data) return;
    const controller = new AbortController();
    const fetchGreeting = async () => {
      try {
        const response = await fetch("/api/personality/greeting", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            context: "general_dashboard",
            period: timeContext.period,
            streak: data.user.cognitiveStreak,
            resonanceScore: data.user.resonanceScore,
            entries: data.journalEntries.length,
            rooms: data.rooms.length,
            threads: data.threads.length,
          }),
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Greeting request failed (${response.status}).`);
        }
        const result = await response.json() as { greeting?: string };
        if (result.greeting) setAiGreeting(result.greeting);
      } catch (greetingError) {
        if (controller.signal.aborted) return;
        console.warn("Unable to load a personalized dashboard greeting.", greetingError);
      }
    };
    void fetchGreeting();
    const interval = globalThis.setInterval(fetchGreeting, 40_000);
    return () => {
      controller.abort();
      globalThis.clearInterval(interval);
    };
  }, [data, timeContext.period]);

  const displayName = data?.user.name?.trim() || data?.user.username;
  const guestAccess = data?.isDemo ?? false;
  const prompt = useMemo(
    () => aiGreeting ?? (guestAccess
      ? "Guest access is active. Finish your profile when you're ready and I'll retire the stranger label."
      : humorMessages[timeContext.period][
        Math.floor(Math.random() * humorMessages[timeContext.period].length)
      ]),
    [aiGreeting, guestAccess, timeContext.period],
  );

  useEffect(() => {
    if (!data) return;
    const fullGreeting =
      `${timeContext.greeting}, ${(displayName || "Stranger").replace(
        /^\w/,
        (character) => character.toUpperCase(),
      )}.`;
    setHeroGreeting("");
    setHeroPrompt("");
    let interval: ReturnType<typeof setInterval> | undefined;
    const timeout = globalThis.setTimeout(() => {
      let index = 0;
      interval = globalThis.setInterval(() => {
        index += 1;
        setHeroGreeting(fullGreeting.slice(0, index));
        if (index >= fullGreeting.length) {
          if (interval) globalThis.clearInterval(interval);
          globalThis.setTimeout(() => setHeroPrompt(prompt), 350);
        }
      }, 28);
    }, 220);
    return () => {
      globalThis.clearTimeout(timeout);
      if (interval) globalThis.clearInterval(interval);
    };
  }, [
    data?.user.id,
    data?.user.name,
    data?.user.username,
    displayName,
    prompt,
    timeContext.greeting,
  ]);

  const weekItems = useMemo(() => {
    const cutoff = Date.now() - ONE_WEEK_MS;
    return data?.items.filter((item) => toMillis(item.createdAt) >= cutoff) ?? [];
  }, [data?.items]);
  const weekItemCount = data?.isDemo && data.items.length === 0
    ? 4
    : weekItems.length;
  const latestEntry = data?.journalEntries[0];
  const latestThread = data?.threads[0];
  const latestRoom = data?.rooms[0];
  const latestThreadTitle = latestThread?.title ??
    (data?.isDemo ? "Synthesis: Attention, Systems, and Trust" : "Thread");
  const sysStatus = data?.serviceHealth?.status === "healthy"
    ? "Online"
    : "Degraded";
  const sysColor = sysStatus === "Online" ? "text-emerald-400" : "text-rose-400";

  const stagger = (index: number) => ({
    opacity: mounted ? 1 : 0,
    transform: mounted ? "translateY(0)" : "translateY(24px)",
    transition: `all 0.8s cubic-bezier(0.16, 1, 0.3, 1) ${index * 120}ms`,
  });

  const handleQuickCapture = async () => {
    if (!quickCaptureText.trim() || isCapturing) return;
    setIsCapturing(true);
    setError("");
    try {
      if (data?.isDemo) {
        const now = Date.now();
        const rawThought = quickCaptureText.trim();
        const entryId = typeof globalThis.crypto?.randomUUID === "function"
          ? globalThis.crypto.randomUUID()
          : `${now.toString(36)}${Math.random().toString(36).slice(2, 10)}`;
        const entry: MuseJournalEntry = {
          id: `demo-${entryId}`,
          userId: data.user.id,
          threadId: null,
          rawThought,
          mood: "reflective",
          tags: [],
          isFavorited: false,
          isPinned: false,
          isArchived: false,
          isPublic: false,
          synthesizedContext: null,
          createdAt: new Date(now),
          updatedAt: new Date(now),
        };
        const savedEntries = [
          {
            id: entry.id,
            body: entry.rawThought,
            mood: entry.mood,
            tags: entry.tags,
            linkedItemIds: [],
            isFavorited: false,
            isPinned: false,
            isArchived: false,
            isPublic: false,
            createdAt: now,
            updatedAt: now,
            wordCount: rawThought.split(/\s+/).filter(Boolean).length,
          },
          ...data.journalEntries.map((saved) => ({
            id: saved.id,
            body: saved.rawThought,
            mood: saved.mood ?? "reflective",
            tags: saved.tags,
            linkedItemIds: [],
            isFavorited: saved.isFavorited,
            isPinned: saved.isPinned,
            isArchived: saved.isArchived,
            isPublic: saved.isPublic,
            createdAt: toMillis(saved.createdAt),
            updatedAt: toMillis(saved.updatedAt),
            wordCount: saved.rawThought.trim().split(/\s+/).filter(Boolean).length,
          })),
        ];
        globalThis.localStorage.setItem(
          "muse_journal_v2",
          JSON.stringify(savedEntries),
        );
        setData((current) => current
          ? { ...current, journalEntries: [entry, ...current.journalEntries] }
          : current);
        setQuickCaptureText("");
        return;
      }

      const response = await fetch("/api/journal", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawThought: quickCaptureText, isPublic: false }),
      });
      if (!response.ok) {
        throw new Error(
          await response.text() || `Capture failed (${response.status}).`,
        );
      }
      const result = await response.json() as { entry: MuseJournalEntry };
      setData((current) => current
        ? { ...current, journalEntries: [result.entry, ...current.journalEntries] }
        : current);
      setQuickCaptureText("");
    } catch (captureError) {
      console.error("Dashboard quick capture failed.", captureError);
      setError(
        captureError instanceof Error
          ? captureError.message
          : "Unable to capture your thought.",
      );
    } finally {
      setIsCapturing(false);
    }
  };

  return (
    <div className="w-full pb-32 pt-8">
      <div
        className="pointer-events-none fixed inset-0 z-0 opacity-15"
        style={{
          background:
            `radial-gradient(circle at 50% 30%, ${timeContext.hex}, transparent 70%)`,
        }}
      />
      {error && (
        <p
          role="alert"
          className="relative z-10 mx-4 mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300 md:mx-8"
        >
          {error}
        </p>
      )}
      <div className="relative mb-6 flex h-12 w-full items-center justify-center overflow-hidden border-y border-white/5 bg-white/[0.02] px-6">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-indigo-500/5 to-transparent opacity-50" />
        <div
          key={pulseIndex}
          className="relative z-10 flex animate-in items-center gap-3 slide-in-from-bottom-2 duration-700 ease-out"
        >
          <span
            className={`drop-shadow-sm ${
              ["text-canvas-primary", "text-amber-400", "text-emerald-400", "text-rose-400"][pulseIndex]
            }`}
          >
            {pulseIndex === 0 && <Icons.Zap size={14} />}
            {pulseIndex === 1 && <Icons.Users size={14} />}
            {pulseIndex === 2 && <Icons.Aperture size={14} />}
            {pulseIndex === 3 && <Icons.MessageSquare size={14} />}
          </span>
          <span className="whitespace-nowrap text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400 md:text-[11px]">
            {[
              "3 Circles Growing in 'Architecture of Silence'",
              "Amina El-Sayed is reflecting in 'Silence'",
              "Global Theme: 'Identity' is surfacing today",
              "New Perspective: Marcus shared a direct insight",
            ][pulseIndex]}
          </span>
        </div>
      </div>
      <div className="relative z-10 w-full space-y-6 px-4 md:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section
            className="group relative flex min-h-[360px] flex-col justify-between overflow-hidden rounded-[3rem] border border-white/5 bg-[#0d0d0d] p-8 shadow-2xl lg:col-span-8 md:p-12"
            style={stagger(1)}
          >
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-indigo-500/10 via-transparent to-emerald-500/5 opacity-50 transition-opacity duration-700 group-hover:opacity-100" />
            <div className="relative">
              <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.3em] text-indigo-400">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-400" />
                {guestAccess
                  ? "Guest Access"
                  : displayName
                  ? "Terminal Ready"
                  : "Stranger Mode"}
              </div>
              <h1 className="text-5xl font-bold leading-[1.1] tracking-tighter text-white md:text-6xl">
                {heroGreeting || (data ? "" : "Loading Muse…")}
              </h1>
              <p className="mt-6 max-w-2xl font-serif text-sm italic leading-relaxed text-gray-400 md:text-base">
                {heroPrompt || timeContext.message}
              </p>
            </div>
            <div className="relative z-10 mt-12">
              <div
                className={`rounded-[2rem] border bg-black/40 p-6 shadow-2xl backdrop-blur-md transition-all duration-500 ${
                  isCapturing
                    ? "border-emerald-500/50 shadow-[0_0_40px_rgba(16,185,129,0.2)]"
                    : "border-white/10 group-hover:border-white/20"
                }`}
              >
                <textarea
                  value={quickCaptureText}
                  onChange={(event) => setQuickCaptureText(event.currentTarget.value)}
                  placeholder="What's on your mind? Capture a raw thought..."
                  aria-label="Quick capture thought"
                  className="min-h-[80px] w-full resize-none bg-transparent font-serif text-lg italic text-white outline-none placeholder:text-gray-600 md:text-xl"
                />
                <div className="mt-2 flex items-center justify-between border-t border-white/5 pt-4">
                  <div className="flex items-center gap-2 text-gray-500">
                    <Icons.Shield
                      size={12}
                      className={isCapturing ? "text-emerald-400" : ""}
                    />
                    <span
                      className={`text-[9px] font-bold uppercase tracking-widest ${
                        isCapturing ? "text-emerald-400" : ""
                      }`}
                    >
                      Encrypted Local Ledger
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleQuickCapture()}
                    disabled={isCapturing || !quickCaptureText.trim()}
                    className="flex cursor-pointer items-center gap-2 rounded-full border border-white/10 bg-white/10 px-6 py-2.5 text-[10px] font-bold uppercase tracking-widest text-white transition-all hover:scale-105 hover:bg-white/20 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
                  >
                    {isCapturing
                      ? <Icons.Loader size={12} className="animate-spin text-emerald-400" />
                      : <Icons.Zap size={12} />}
                    {isCapturing ? "Synthesizing..." : "Commit"}
                  </button>
                </div>
              </div>
            </div>
          </section>

          <section
            className="group relative flex min-h-[360px] flex-col justify-between overflow-hidden rounded-[3rem] border border-white/5 bg-[#0d0d0d] p-8 shadow-2xl lg:col-span-4"
            style={stagger(2)}
          >
            <div className="pointer-events-none absolute -right-1/2 -top-1/2 h-full w-full bg-gradient-to-bl from-cyan-500/20 to-transparent opacity-50 blur-3xl transition-opacity duration-1000 group-hover:opacity-100" />
            <div className="relative z-10 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.3em] text-gray-500">
                <Icons.Activity size={14} className="text-cyan-400" />
                Cognitive Weather
              </h2>
              <div className="flex items-center gap-2">
                <span className={`h-1.5 w-1.5 animate-pulse rounded-full ${sysColor}`} />
                <span className="font-mono text-[9px] tracking-widest text-gray-500">
                  {sysStatus}
                </span>
              </div>
            </div>
            <div className="relative z-10 mt-8 flex flex-col items-center text-center">
              <div className="relative mb-6 h-32 w-32">
                <div className="absolute inset-0 animate-[spin_10s_linear_infinite] rounded-full border border-dashed border-cyan-500/30" />
                <div className="absolute inset-2 animate-[spin_15s_linear_infinite_reverse] rounded-full border border-cyan-500/20" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="h-16 w-16 animate-pulse rounded-full bg-cyan-500/20 blur-md" />
                  <Icons.Brain size={24} className="absolute text-cyan-400" />
                </div>
              </div>
              <h3 className="text-2xl font-bold tracking-tight text-white">
                Divergent Flow
              </h3>
              <p className="mt-2 font-serif text-sm italic text-gray-400">
                {timeContext.message}
              </p>
            </div>
            <div className="relative z-10 mt-8 grid grid-cols-2 gap-4">
              <div className="rounded-2xl border border-white/5 bg-white/[0.03] p-4">
                <div className="font-mono text-2xl font-bold text-white">
                  {weekItemCount}
                </div>
                <div className="mt-1 text-[9px] font-bold uppercase tracking-widest text-gray-500">
                  Artifacts
                </div>
              </div>
              <div className="rounded-2xl border border-white/5 bg-white/[0.03] p-4">
                <div className="font-mono text-2xl font-bold text-white">
                  {activeLinks}
                </div>
                <div className="mt-1 text-[9px] font-bold uppercase tracking-widest text-gray-500">
                  Active Links
                </div>
              </div>
            </div>
          </section>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section
            className="group relative flex min-h-[400px] flex-col overflow-hidden rounded-[3rem] border border-white/5 bg-[#0d0d0d] p-8 shadow-2xl md:p-10"
            style={stagger(3)}
          >
            <div className="mb-8 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.3em] text-gray-500">
                <Icons.Brain size={14} className="text-purple-400" />
                Inner World (Cognitive Nodes)
              </h2>
              <a
                href="/mirror"
                className="text-[10px] font-bold uppercase tracking-widest text-gray-500 transition-colors hover:text-white"
              >
                Open Mirror →
              </a>
            </div>
            <div className="relative my-4 flex min-h-[200px] flex-1 items-center justify-center">
              <a
                href="/journal"
                aria-label={latestEntry ? journalTitle(latestEntry) : "Journal"}
                className="group/node absolute z-20 flex h-24 w-24 animate-[pulse_4s_ease-in-out_infinite] flex-col items-center justify-center rounded-full border border-purple-500/30 bg-purple-500/10 transition-all duration-500 hover:scale-110 hover:border-purple-500/50 hover:bg-purple-500/20 hover:shadow-[0_0_30px_rgba(168,85,247,0.3)]"
              >
                <Icons.BookOpen size={20} className="mb-1 text-purple-400" />
                <span className="max-w-[80%] truncate text-center text-[8px] font-bold uppercase tracking-widest text-purple-300 opacity-0 transition-opacity duration-300 group-hover/node:opacity-100">
                  {latestEntry ? journalTitle(latestEntry) : "Journal"}
                </span>
                <svg className="absolute -z-10 h-full w-full overflow-visible opacity-30" aria-hidden="true">
                  <line x1="50%" y1="50%" x2="-20%" y2="-10%" stroke="#a855f7" strokeWidth="1" strokeDasharray="4 4" />
                  <line x1="50%" y1="50%" x2="120%" y2="120%" stroke="#a855f7" strokeWidth="1" strokeDasharray="4 4" />
                </svg>
              </a>
              <a
                href="/threads"
                aria-label={latestThreadTitle}
                className="group/node absolute -left-2 -top-4 z-10 flex h-16 w-16 animate-[pulse_5s_ease-in-out_infinite] items-center justify-center rounded-full border border-amber-500/30 bg-amber-500/10 transition-all duration-500 hover:scale-110 hover:border-amber-500/50 hover:bg-amber-500/20 hover:shadow-[0_0_30px_rgba(245,158,11,0.3)]"
              >
                <Icons.GitCommit size={14} className="text-amber-400" />
                <span className="absolute -top-6 whitespace-nowrap text-[8px] font-bold uppercase tracking-widest text-amber-300 opacity-0 transition-opacity duration-300 group-hover/node:opacity-100">
                  {latestThreadTitle}
                </span>
              </a>
              <a
                href="/rooms"
                aria-label={latestRoom?.name ?? "Rooms"}
                className="group/node absolute -bottom-4 -right-2 z-10 flex h-20 w-20 animate-[pulse_6s_ease-in-out_infinite] items-center justify-center rounded-full border border-blue-500/30 bg-blue-500/10 transition-all duration-500 hover:scale-110 hover:border-blue-500/50 hover:bg-blue-500/20 hover:shadow-[0_0_30px_rgba(59,130,246,0.3)]"
              >
                <Icons.Layout size={16} className="text-blue-400" />
                <span className="absolute -bottom-6 whitespace-nowrap text-[8px] font-bold uppercase tracking-widest text-blue-300 opacity-0 transition-opacity duration-300 group-hover/node:opacity-100">
                  {latestRoom?.name ?? "Room"}
                </span>
              </a>
            </div>
            <div className="mt-8 flex items-center justify-between border-t border-white/5 pt-6">
              <div>
                <div className="font-mono text-2xl font-bold leading-none text-white">
                  {weekItemCount}
                </div>
                <div className="mt-2 text-[9px] font-bold uppercase tracking-widest text-gray-500">
                  Nodes this week
                </div>
              </div>
              <div className="flex gap-1" aria-hidden="true">
                {[1, 2, 3, 4, 5, 6, 7].map((day, index) => (
                  <div
                    key={day}
                    className={`h-8 w-3 rounded-sm ${
                      index === 6
                        ? "bg-purple-500 shadow-[0_0_10px_rgba(168,85,247,0.5)]"
                        : index % 2 === 0
                        ? "bg-purple-500/30"
                        : "bg-white/5"
                    }`}
                  />
                ))}
              </div>
            </div>
          </section>

          <section
            className="group relative flex min-h-[400px] flex-col overflow-hidden rounded-[3rem] border border-white/5 bg-[#0d0d0d] p-8 shadow-2xl md:p-10"
            style={stagger(4)}
          >
            <div className="relative z-10 mb-8 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.3em] text-gray-500">
                <Icons.Globe size={14} className="text-emerald-400" />
                Outer World (Network)
              </h2>
              <a
                href="/connections"
                className="text-[10px] font-bold uppercase tracking-widest text-gray-500 transition-colors hover:text-white"
              >
                Open Hub →
              </a>
            </div>
            <div className="relative mb-8 flex min-h-[100px] w-full flex-1 items-end">
              <div className="pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-t from-emerald-500/10 to-transparent opacity-50 transition-opacity duration-700 group-hover:opacity-100" />
              <svg
                viewBox="0 0 100 50"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="relative z-10 h-[100px] w-full overflow-visible drop-shadow-[0_0_10px_rgba(16,185,129,0.5)]"
              >
                <polyline
                  fill="none"
                  stroke="#34d399"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points="0,40 10,45 20,30 30,35 40,20 50,25 60,10 70,15 80,5 90,10 100,0"
                  className="animate-[dash_3s_ease-out_forwards]"
                  style={{ strokeDasharray: 300, strokeDashoffset: 300 }}
                />
              </svg>
            </div>
            <div className="mt-auto grid grid-cols-2 gap-4">
              <div className="flex flex-col justify-center rounded-3xl border border-white/5 bg-white/[0.02] p-4">
                <div className="font-mono text-[28px] font-bold leading-none text-white">
                  {data?.user.resonanceScore ?? 0}%
                </div>
                <div className="mt-2 text-[9px] font-bold uppercase tracking-widest text-gray-500">
                  Signal Reach
                </div>
              </div>
              <div className="group/pulse relative flex flex-col justify-center overflow-hidden rounded-3xl border border-emerald-500/10 bg-emerald-500/5 p-4">
                <div className="absolute inset-0 bg-emerald-500/10 opacity-0 transition-opacity duration-500 group-hover/pulse:opacity-100" />
                <div className="relative z-10 mb-2 flex items-center gap-2">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                  </span>
                  <span className="text-[9px] font-bold uppercase tracking-widest text-emerald-400">
                    Live Pulse
                  </span>
                </div>
                <div className="relative z-10 line-clamp-2 font-serif text-xs italic text-emerald-100/70">
                  "A shift in cognitive alignment detected across your network."
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
