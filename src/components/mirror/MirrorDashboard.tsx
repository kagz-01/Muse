import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  BookOpen,
  Brain,
  Clock3,
  Layers,
  Radar,
  ScanFace,
  Sparkles,
  Star,
  Zap,
} from "lucide-react";
import { ACTIVE_THEMES } from "../connections/active-themes";
import type { MuseJournalEntry } from "../../server/journal";
import type { MuseThread } from "../../server/threads";
import { readDemoArray, toDemoJournalEntry, toDemoThread } from "../../utils/demo-storage";

type MirrorActivity = {
  id: string;
  type: "follow" | "like" | "comment" | "join_circle" | "collaborate" | "view";
  actor: string;
  actorAvatar: string;
  target?: string;
  timestamp: string | Date;
};

type MirrorResponse = {
  stats: Record<string, number>;
  activity: MirrorActivity[];
};

type ProfileResponse = {
  id?: string;
  resonance_score?: number;
  resonanceScore?: number;
};

type MirrorData = {
  entries: MuseJournalEntry[];
  threads: MuseThread[];
  profile: ProfileResponse;
  activity: MirrorActivity[];
  stats: Record<string, number>;
};

const MOOD_COLORS = [
  "#a78bfa",
  "#60a5fa",
  "#34d399",
  "#f472b6",
  "#fbbf24",
  "#fb7185",
];

async function requestJson<T>(path: string): Promise<T> {
  const response = await fetch(path, { credentials: "same-origin" });
  if (!response.ok) {
    throw new Error(`${path} responded with ${response.status}`);
  }
  return response.json() as Promise<T>;
}

function getWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function getTimestamp(value: string | Date | null | undefined): number {
  if (!value) return 0;
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function getActivityDescription(activity: MirrorActivity): string {
  switch (activity.type) {
    case "follow":
      return `${activity.actor} started following you`;
    case "like":
      return `${activity.actor} liked "${activity.target ?? "your content"}"`;
    case "comment":
      return `${activity.actor} commented on "${activity.target ?? "your content"}"`;
    case "join_circle":
      return `${activity.actor} joined ${activity.target ?? "a circle"}`;
    case "collaborate":
      return `${activity.actor} collaborated with you on "${activity.target ?? "a project"}"`;
    case "view":
      return `${activity.actor} viewed your content`;
  }
}

function timeAgo(value: string | Date): string {
  const minutes = Math.max(0, Math.floor((Date.now() - getTimestamp(value)) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function MirrorDonut({
  data,
  title,
}: {
  data: { label: string; value: number; color: string }[];
  title: string;
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  let offset = 0;
  const segments = data.map((item) => {
    const start = offset;
    offset += total > 0 ? (item.value / total) * 100 : 0;
    return `${item.color} ${start}% ${offset}%`;
  });

  return (
    <div className="flex min-h-72 flex-col justify-between rounded-[2rem] border border-white/5 bg-[#0d0d0d] p-6 shadow-2xl sm:flex-row sm:items-center sm:gap-6">
      <div className="flex-1">
        {title && (
          <h3 className="mb-5 text-[10px] font-bold uppercase tracking-[0.3em] text-gray-400">
            {title}
          </h3>
        )}
        <div className="space-y-3">
          {data.map((item) => (
            <div key={item.label} className="flex items-center justify-between gap-4 text-sm">
              <span className="flex items-center gap-3 text-gray-400">
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: item.color }} />
                {item.label}
              </span>
              <span className="font-semibold text-white">{item.value}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="mx-auto mt-6 flex h-40 w-40 shrink-0 items-center justify-center rounded-full sm:mx-0 sm:mt-0"
        style={{
          background: segments.length
            ? `conic-gradient(${segments.join(", ")})`
            : "conic-gradient(#292929 0% 100%)",
        }}
        role="img"
        aria-label={`${title}: ${data.map((item) => `${item.label} ${item.value}`).join(", ")}`}
      >
        <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#0d0d0d] text-center">
          <span className="text-xs uppercase tracking-widest text-gray-500">
            {total.toLocaleString()}
            <span className="mt-1 block text-[9px]">total</span>
          </span>
        </div>
      </div>
    </div>
  );
}

function ActivityHeatmap({ entries }: { entries: MuseJournalEntry[] }) {
  const days = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Array.from({ length: 31 }, (_, index) => {
      const date = new Date(today);
      date.setDate(today.getDate() - (30 - index));
      const start = date.getTime();
      const end = start + 24 * 60 * 60 * 1000;
      const count = entries.reduce((sum, entry) => {
        const timestamp = getTimestamp(entry.createdAt);
        return timestamp >= start && timestamp < end
          ? sum + getWords(entry.rawThought)
          : sum;
      }, 0);
      return { date, count };
    });
  }, [entries]);

  const maxCount = Math.max(...days.map((day) => day.count), 1);
  const weeks: typeof days[] = [];
  for (let index = 0; index < days.length; index += 7) {
    weeks.push(days.slice(index, index + 7));
  }

  return (
    <div className="rounded-2xl border border-white/5 bg-[#0d0d0d] p-5 sm:p-6">
      <h3 className="mb-5 flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-gray-400">
        <Activity size={15} className="text-violet-400" />
        31-Day Activity
      </h3>
      <div className="space-y-1.5 overflow-x-auto pb-2">
        {weeks.map((week, weekIndex) => (
          <div className="flex min-w-max gap-1.5" key={weekIndex}>
            {week.map(({ date, count }) => {
              const intensity = count === 0 ? 0 : Math.min(4, Math.ceil((count / maxCount) * 4));
              const classes = [
                "border-white/10 bg-white/5 opacity-50",
                "border-cyan-500/40 bg-cyan-400/20",
                "border-cyan-500/60 bg-cyan-400/40",
                "border-cyan-400/80 bg-cyan-400/70",
                "border-white bg-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.65)]",
              ];
              return (
                <div
                  key={date.toISOString()}
                  title={`${date.toLocaleDateString()}: ${count.toLocaleString()} words`}
                  className={`h-5 w-5 rounded border transition-transform hover:scale-125 ${classes[intensity]}`}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-4 text-xs text-gray-500">
        <span>Low</span>
        <div className="flex gap-1">
          {[0, 1, 2, 3, 4].map((level) => (
            <span
              key={level}
              className={`h-3 w-3 rounded-sm border ${[
                "border-white/10 bg-white/5",
                "border-cyan-500/40 bg-cyan-400/20",
                "border-cyan-500/60 bg-cyan-400/40",
                "border-cyan-400/80 bg-cyan-400/70",
                "border-white bg-cyan-300",
              ][level]}`}
            />
          ))}
        </div>
        <span>High</span>
      </div>
    </div>
  );
}

export default function MirrorDashboard() {
  const [data, setData] = useState<MirrorData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [mirror, entries, threads, profile] = await Promise.all([
          requestJson<MirrorResponse>("/api/mirror"),
          requestJson<MuseJournalEntry[]>("/api/journal"),
          requestJson<MuseThread[]>("/api/threads"),
          requestJson<ProfileResponse>("/api/profile"),
        ]);
        let journalEntries = entries;
        let cognitiveThreads = threads;
        if (profile.id === "__demo__") {
          journalEntries = readDemoArray("muse_journal_v2")
            .map((entry) => toDemoJournalEntry(entry, "__demo__"))
            .filter((entry): entry is MuseJournalEntry => entry !== null);
          cognitiveThreads = readDemoArray("muse_threads_v2")
            .map(toDemoThread)
            .filter((thread): thread is MuseThread => thread !== null);
        }
        if (!active) return;
        setData({
          entries: journalEntries,
          threads: cognitiveThreads,
          profile,
          activity: mirror.activity ?? [],
          stats: mirror.stats ?? {},
        });
      } catch (loadError) {
        if (!active) return;
        setError(loadError instanceof Error ? loadError.message : "Failed to load Mirror");
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const entries = data?.entries ?? [];
  const threads = data?.threads ?? [];
  const moodStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of entries) {
      const mood = entry.mood?.trim() || "Unspecified";
      counts.set(mood, (counts.get(mood) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([label, value], index) => ({ label, value, color: MOOD_COLORS[index % MOOD_COLORS.length] }))
      .sort((a, b) => b.value - a.value);
  }, [entries]);
  const topMood = moodStats[0];
  const topThemes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of entries) {
      for (const tag of entry.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    for (const thread of threads) {
      if (thread.theme) counts.set(thread.theme, (counts.get(thread.theme) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([theme]) => theme).slice(0, 8);
  }, [entries, threads]);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  today.setDate(today.getDate() - 30);
  const totalWords = entries.reduce((sum, entry) => {
    const timestamp = getTimestamp(entry.createdAt);
    return timestamp >= today.getTime() ? sum + getWords(entry.rawThought) : sum;
  }, 0);
  const totalFavorites = entries.filter((entry) => entry.isFavorited).length;
  const totalPublic = entries.filter((entry) => entry.isPublic).length;
  const totalSyntheses = threads.length;
  const scoreValue = Number(data?.profile.resonance_score ?? data?.profile.resonanceScore ?? 0);
  const resonanceScore = Number.isFinite(scoreValue) ? scoreValue : 0;
  const signalWidth = Math.min(100, Math.max(0, resonanceScore));
  const activeTheme = ACTIVE_THEMES[0] ?? null;
  const moodWordCounts = entries.reduce<Record<string, number>>((counts, entry) => {
    const mood = entry.mood?.trim() || "Unspecified";
    counts[mood] = (counts[mood] ?? 0) + getWords(entry.rawThought);
    return counts;
  }, {});
  const contentDistribution = [
    { label: "Reflections", value: entries.length, color: "#60a5fa" },
    { label: "Syntheses", value: totalSyntheses, color: "#a78bfa" },
    { label: "Public", value: totalPublic, color: "#f472b6" },
  ];
  const now = Date.now();
  const week = 7 * 24 * 60 * 60 * 1000;
  const thisWeekEntries = entries.filter((entry) => getTimestamp(entry.createdAt) >= now - week);
  const priorWeekEntries = entries.filter((entry) => {
    const timestamp = getTimestamp(entry.createdAt);
    return timestamp >= now - 2 * week && timestamp < now - week;
  });
  const thisWeekThreads = threads.filter((thread) => getTimestamp(thread.updatedAt) >= now - week);
  const priorWeekThreads = threads.filter((thread) => {
    const timestamp = getTimestamp(thread.updatedAt);
    return timestamp >= now - 2 * week && timestamp < now - week;
  });
  const reflectionDelta = thisWeekEntries.length - priorWeekEntries.length;
  const synthesisDelta = thisWeekThreads.length - priorWeekThreads.length;
  const moodBalanceScore = moodStats.length
    ? Math.max(18, Math.round((1 - moodStats[0].value / entries.length) * 100))
    : 50;
  const timeOfDayCounts = entries.reduce<Record<string, number>>((counts, entry) => {
    const hour = new Date(getTimestamp(entry.createdAt)).getHours();
    const period = hour >= 5 && hour < 12
      ? "Morning"
      : hour >= 12 && hour < 17
      ? "Afternoon"
      : hour >= 17 && hour < 21
      ? "Evening"
      : "Night";
    counts[period] = (counts[period] ?? 0) + 1;
    return counts;
  }, {});
  const peakTime = Object.entries(timeOfDayCounts).sort((a, b) => b[1] - a[1])[0];
  const focusLens = [
    { label: "Reflections", title: "Written entries", value: `${entries.length} total`, icon: BookOpen },
    { label: "Syntheses", title: "AI Extractions", value: `${totalSyntheses} threads`, icon: Zap },
    { label: "Highest mood", title: topMood?.label ?? "Balanced", value: `${topMood?.value ?? 0} entries`, icon: Sparkles },
    { label: "Peak time", title: peakTime?.[0] ?? "Anytime", value: `${peakTime?.[1] ?? 0} entries`, icon: Clock3 },
  ];
  const mirrorInsights = [
    `Steady cadence: ${thisWeekEntries.length} reflections this week (${reflectionDelta >= 0 ? "+" : ""}${reflectionDelta}).`,
    `${topMood?.label ?? "Your leading mood"} leads with ${(topMood ? moodWordCounts[topMood.label] : 0).toLocaleString()} words written in that state.`,
    `You've captured ${totalSyntheses} cognitive threads over time.`,
  ];

  if (error) {
    return (
      <main className="min-h-screen bg-[#0a0a0a] px-4 py-10 text-white sm:px-8">
        <div className="mx-auto max-w-4xl">
          <a href="/dashboard" className="text-xs uppercase tracking-widest text-gray-500">← Muse</a>
          <div className="mt-10 flex items-start gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-rose-300">
            <AlertCircle size={20} className="mt-0.5 shrink-0" />
            <div>
              <h1 className="font-semibold">Mirror could not load</h1>
              <p className="mt-1 text-sm">{error}</p>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#0a0a0a] pb-24 pt-4 text-white">
      <div
        className="pointer-events-none absolute -top-56 left-1/2 h-[42rem] w-[42rem] -translate-x-1/2 rounded-full opacity-15 blur-[130px]"
        style={{ background: activeTheme ? "var(--muse-accent)" : resonanceScore >= 80 ? "#a855f7" : "#374151" }}
      />
      <div className="relative z-10 mx-auto w-full max-w-[1500px] space-y-14">
        <section className="flex min-h-[38vh] flex-col items-center justify-center gap-10 px-4 text-center lg:flex-row lg:px-8 lg:text-left">
          <div className="z-10 flex-1 space-y-6">
            <a href="/dashboard" className="text-xs uppercase tracking-widest text-gray-500">← Muse</a>
            <h2 className="flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-[0.4em] text-gray-500 lg:justify-start">
              <ScanFace size={14} className="text-gray-400" />
              Live Cognitive Mirror
            </h2>
            <h1 className="text-6xl font-bold leading-[0.9] tracking-tighter sm:text-7xl md:text-8xl">
              Level {resonanceScore >= 80 ? 3 : resonanceScore >= 40 ? 2 : 1}
              <br />
              <span className="font-serif font-light italic text-gray-400">Resonance.</span>
            </h1>
            <p className="mx-auto max-w-md font-serif text-lg italic leading-relaxed text-gray-500 lg:mx-0">
              {activeTheme
                ? `The mirror is currently tuning into "${activeTheme}". Your network is reflecting the theme's pulse.`
                : topMood
                ? `The mirror shows your most frequent mood as ${topMood.label}. Your reflections are building a private signal.`
                : "This mirror is tuning your mood, reflection patterns, and creative cadence into a single private signal."}
            </p>
            <div className="mt-8 grid gap-3 text-left sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: "Reflections", value: entries.length, icon: BookOpen, color: "text-emerald-400" },
                { label: "Total Words", value: totalWords.toLocaleString(), icon: BookOpen, color: "text-cyan-400" },
                { label: "Deep Insights", value: totalFavorites, icon: Star, color: "text-violet-400" },
                { label: "Syntheses", value: totalSyntheses, icon: Zap, color: "text-orange-400" },
              ].map((metric) => (
                <div key={metric.label} className="flex items-center gap-3 rounded-3xl border border-white/5 bg-white/[0.03] p-4">
                  <metric.icon size={18} className={metric.color} />
                  <div>
                    <div className="text-2xl font-semibold">{metric.value}</div>
                    <div className="text-[10px] uppercase tracking-[0.25em] text-gray-500">{metric.label}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="flex h-[330px] w-full flex-1 items-center justify-center sm:h-[400px]">
            <div className="relative flex h-64 w-64 items-center justify-center sm:h-80 sm:w-80">
              <div
                className={`absolute inset-0 rounded-full bg-gradient-to-tr from-cyan-500 via-emerald-500 to-indigo-500 blur-3xl transition-all ${
                  activeTheme ? "scale-110 animate-pulse opacity-80" : "opacity-30"
                }`}
              />
              <div className="relative z-10 flex h-44 w-44 flex-col items-center justify-center rounded-full border border-white/10 bg-[#050505]/80 shadow-[inset_0_0_40px_rgba(255,255,255,0.05)] backdrop-blur-2xl sm:h-48 sm:w-48">
                <span className="mb-2 text-[10px] font-bold uppercase tracking-[0.3em] text-gray-500">Resonance</span>
                <span className="text-6xl font-bold tracking-tighter">
                  {resonanceScore}<span className="text-2xl text-gray-500">%</span>
                </span>
              </div>
              <div className="absolute -top-2 left-1/2 rounded-full border border-white/10 bg-[#050505] p-3">
                <Layers size={15} className="text-indigo-400" />
              </div>
              <div className="absolute bottom-3 right-4 rounded-full border border-white/10 bg-[#050505] p-3">
                <Brain size={15} className="text-emerald-400" />
              </div>
            </div>
          </div>
        </section>

        {!data ? (
          <div className="flex flex-col items-center py-16 text-gray-500" role="status">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-violet-500/30 border-t-violet-500" />
            <p className="mt-4 text-[10px] font-bold uppercase tracking-widest">Calibrating Resonance...</p>
          </div>
        ) : (
          <>
            <section className="grid gap-4 px-4 pt-2 md:grid-cols-2 xl:grid-cols-4 md:px-8">
              {focusLens.map((lens) => (
                <div key={lens.label} className="flex items-center gap-4 rounded-[2rem] border border-white/5 bg-white/[0.02] p-5 shadow-xl">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/5">
                    <lens.icon size={20} className="text-cyan-400" />
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.3em] text-gray-500">{lens.label}</p>
                    <p className="text-lg font-semibold leading-tight">{lens.value}</p>
                    <p className="mt-1 text-xs text-gray-400">{lens.title}</p>
                  </div>
                </div>
              ))}
            </section>

            <section className="grid gap-6 px-4 pt-4 lg:grid-cols-[1.3fr_0.95fr] md:px-8">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <MirrorDonut data={moodStats.slice(0, 4)} title="Mood × Output" />
                  <div className="mt-4 rounded-3xl border border-white/5 bg-[#111418] p-4 text-sm">
                    <div className="font-semibold">{topMood?.label ?? "Balanced"} + {(topMood ? moodWordCounts[topMood.label] : 0).toLocaleString()} words</div>
                    <div className="mt-2 text-gray-400">Balance score {moodBalanceScore}%</div>
                  </div>
                </div>
                <MirrorDonut data={contentDistribution} title="Content Mix" />
              </div>
              <div className="space-y-4">
                <div className="rounded-[2rem] border border-white/5 bg-white/[0.02] p-6 shadow-xl">
                  <div className="mb-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.3em] text-gray-500">Signal health</p>
                      <p className="mt-2 text-lg font-semibold">{resonanceScore}%</p>
                    </div>
                    <div className="text-right text-sm text-gray-400">{totalWords > 2500 ? "Strong word momentum" : "Steady reflective cadence"}</div>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-white/5">
                    <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400" style={{ width: `${signalWidth}%` }} />
                  </div>
                </div>
                <div className="rounded-[2rem] border border-white/5 bg-white/[0.02] p-6 shadow-xl">
                  <p className="mb-4 text-[10px] uppercase tracking-[0.3em] text-gray-500">Mirror insights</p>
                  <ul className="space-y-3 text-sm text-gray-300">
                    {mirrorInsights.map((insight) => (
                      <li key={insight} className="flex items-start gap-3">
                        <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-cyan-400" />
                        <span>{insight}</span>
                      </li>
                    ))}
                    <li className="flex items-start gap-3">
                      <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-cyan-400" />
                      <span>This week’s syntheses changed by {synthesisDelta >= 0 ? "+" : ""}{synthesisDelta}.</span>
                    </li>
                  </ul>
                  <div className="mt-6 text-[10px] uppercase tracking-[0.3em] text-gray-500">Next actions</div>
                  <div className="mt-3 grid gap-3">
                    {["Log a new private reflection.", "Review your latest synthesis.", "Tune into your strongest themes."].map((suggestion) => (
                      <div key={suggestion} className="rounded-2xl border border-white/5 bg-white/[0.01] p-3 text-sm text-gray-300">{suggestion}</div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            <section className="grid gap-8 border-t border-white/5 px-4 pt-10 lg:grid-cols-[1.2fr_0.8fr] md:px-8">
              <div>
                <h2 className="mb-6 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.3em] text-gray-500">
                  <Activity size={14} className="text-amber-400" />
                  Cognitive Density (Heatmap)
                </h2>
                <ActivityHeatmap entries={entries} />
                <div className="mt-10">
                  <h2 className="mb-6 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.3em] text-gray-500">
                    <Radar size={14} className="text-purple-400" />
                    Cognitive Aura Profile
                  </h2>
                  <div className="rounded-[2.5rem] border border-white/5 bg-white/[0.02] p-6 shadow-xl">
                    <div className="grid gap-3 sm:grid-cols-2">
                      {(topThemes.length ? topThemes.slice(0, 6) : ["Focus", "Clarity", "Momentum", "Reach", "Depth"]).map((theme, index) => (
                        <div key={theme} className="flex items-center gap-3 rounded-2xl bg-white/[0.03] p-3">
                          <span className="h-2.5 w-2.5 rounded-full bg-violet-400" style={{ opacity: Math.max(0.35, 1 - index * 0.12) }} />
                          <span className="text-sm text-gray-300">{theme}</span>
                          <span className="ml-auto text-xs text-gray-500">{Math.max(50, 100 - index * 12)}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="mt-10">
                  <h2 className="mb-6 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.3em] text-gray-500">
                    <Layers size={14} className="text-blue-400" />
                    Content Synthesis Distribution
                  </h2>
                  <MirrorDonut data={contentDistribution} title="" />
                </div>
              </div>
              <div>
                <h2 className="mb-6 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.3em] text-gray-500">
                  <Clock3 size={14} className="text-rose-400" />
                  Live Event Stream
                </h2>
                <div className="space-y-3 rounded-[2.5rem] border border-white/5 bg-white/[0.02] p-4 shadow-xl sm:p-6">
                  {data.activity.slice(0, 6).map((activity) => (
                    <div key={activity.id} className="flex items-center gap-3 rounded-2xl border border-white/5 bg-white/[0.02] p-3">
                      <img src={activity.actorAvatar} alt="" className="h-10 w-10 rounded-full border border-white/10" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-gray-300">{getActivityDescription(activity)}</p>
                        <p className="mt-1 text-xs text-gray-500">{timeAgo(activity.timestamp)}</p>
                      </div>
                    </div>
                  ))}
                  {data.activity.length === 0 && (
                    <div className="py-12 text-center text-sm text-gray-500">
                      <Sparkles size={32} className="mx-auto mb-3 opacity-50" />
                      No activity yet. Start engaging with the community.
                    </div>
                  )}
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
