import { useEffect, useState, type ReactNode } from "react";
import {
  Award,
  Calendar,
  TrendingUp,
  Users,
  Zap,
} from "lucide-react";

type PublicProfileStats = {
  publicEntries: number;
  currentStreak: number;
  longestStreak: number;
  communityViews: number | null;
  totalSynthesis: number | null;
  topMoods: Array<{ name: string; count: number }>;
  topTags: Array<{ name: string; count: number }>;
  recentSynthesis: Array<{
    id: string;
    title: string;
    createdAt: string;
    views: number;
  }>;
};

type PublicProfile = {
  userId: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  joinedAt: string;
  showThreads: boolean;
  stats: PublicProfileStats | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readCount(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}

function parseProfile(value: unknown): PublicProfile | null {
  if (
    !isRecord(value) ||
    typeof value.userId !== "string" ||
    typeof value.username !== "string" ||
    typeof value.displayName !== "string" ||
    typeof value.bio !== "string" ||
    typeof value.avatarUrl !== "string" ||
    typeof value.joinedAt !== "string" ||
    typeof value.showThreads !== "boolean"
  ) return null;

  if (value.stats === null) {
    return {
      userId: value.userId,
      username: value.username,
      displayName: value.displayName,
      bio: value.bio,
      avatarUrl: value.avatarUrl,
      joinedAt: value.joinedAt,
      showThreads: value.showThreads,
      stats: null,
    };
  }

  if (!isRecord(value.stats)) return null;
  const stats = value.stats;
  const publicEntries = readCount(stats.publicEntries);
  const currentStreak = readCount(stats.currentStreak);
  const longestStreak = readCount(stats.longestStreak);
  const communityViews = stats.communityViews === null
    ? null
    : readCount(stats.communityViews);
  const totalSynthesis = stats.totalSynthesis === null
    ? null
    : readCount(stats.totalSynthesis);
  if (
    publicEntries === null ||
    currentStreak === null ||
    longestStreak === null ||
    communityViews === null && stats.communityViews !== null ||
    totalSynthesis === null && stats.totalSynthesis !== null ||
    !Array.isArray(stats.topMoods) ||
    !Array.isArray(stats.topTags) ||
    !Array.isArray(stats.recentSynthesis)
  ) return null;

  const readItems = (
    items: unknown[],
  ): Array<{ name: string; count: number }> | null => {
    const parsed: Array<{ name: string; count: number }> = [];
    for (const item of items) {
      if (!isRecord(item) || typeof item.name !== "string") return null;
      const amount = readCount(item.count);
      if (amount === null) return null;
      parsed.push({ name: item.name, count: amount });
    }
    return parsed;
  };
  const topMoods = readItems(stats.topMoods);
  const topTags = readItems(stats.topTags);
  if (!topMoods || !topTags) return null;

  const recentSynthesis: PublicProfileStats["recentSynthesis"] = [];
  for (const item of stats.recentSynthesis) {
    if (
      !isRecord(item) ||
      typeof item.id !== "string" ||
      typeof item.title !== "string" ||
      typeof item.createdAt !== "string"
    ) return null;
    const views = readCount(item.views);
    if (views === null) return null;
    recentSynthesis.push({
      id: item.id,
      title: item.title,
      createdAt: item.createdAt,
      views,
    });
  }

  return {
    userId: value.userId,
    username: value.username,
    displayName: value.displayName,
    bio: value.bio,
    avatarUrl: value.avatarUrl,
    joinedAt: value.joinedAt,
    showThreads: value.showThreads,
    stats: {
      publicEntries,
      currentStreak,
      longestStreak,
      communityViews,
      totalSynthesis,
      topMoods,
      topTags,
      recentSynthesis,
    },
  };
}

const moodColors: Record<string, string> = {
  reflective: "bg-indigo-500/20 text-indigo-300",
  grounded: "bg-emerald-500/20 text-emerald-300",
  anxious: "bg-red-500/20 text-red-300",
  grateful: "bg-rose-500/20 text-rose-300",
  melancholic: "bg-slate-500/20 text-slate-300",
  charged: "bg-yellow-500/20 text-yellow-300",
  empty: "bg-gray-500/20 text-gray-300",
  alive: "bg-cyan-500/20 text-cyan-300",
  inspired: "bg-purple-500/20 text-purple-300",
  nostalgic: "bg-pink-500/20 text-pink-300",
  focused: "bg-blue-500/20 text-blue-300",
  tender: "bg-orange-500/20 text-orange-300",
};

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function PublicProfilePage({ userId }: { userId: string }) {
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setProfile(null);

    void (async () => {
      try {
        const response = await fetch(
          `/api/profile/${encodeURIComponent(userId)}`,
          { credentials: "same-origin", signal: controller.signal },
        );
        if (!response.ok) {
          if (response.status === 401) {
            globalThis.location.replace("/auth?mode=login");
            return;
          }
          if (response.status === 404) {
            throw new Error("This profile is not available.");
          }
          throw new Error(await response.text() || "Unable to load this profile.");
        }
        const result = parseProfile(await response.json());
        if (!result) throw new Error("The profile service returned invalid data.");
        setProfile(result);
      } catch (profileError) {
        if (controller.signal.aborted) return;
        console.error("Unable to load public profile.", profileError);
        setError(
          profileError instanceof Error
            ? profileError.message
            : "Unable to load this profile.",
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [userId]);

  const card = "rounded-2xl border border-white/10 bg-slate-900/50 p-6 backdrop-blur-xl";
  const stats = profile?.stats;
  const maxMoodCount = Math.max(1, ...(stats?.topMoods.map((mood) => mood.count) ?? []));
  const maxTagCount = Math.max(1, ...(stats?.topTags.map((tag) => tag.count) ?? []));

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 pb-12 text-white">
      <div className="h-32 border-b border-white/10 bg-gradient-to-r from-canvas-primary/20 to-purple-600/20" />
      <div className="mx-auto max-w-5xl px-6 -mt-16">
        {loading ? (
          <div role="status" className={`${card} animate-pulse text-center text-white/60`}>
            Loading profile...
          </div>
        ) : error ? (
          <div role="alert" className={`${card} text-center`}>
            <p className="text-white/70">{error}</p>
            <a href="/connections" className="mt-4 inline-block text-sm text-canvas-primary">
              Return to Connections
            </a>
          </div>
        ) : profile ? (
          <>
            <section className={`${card} mb-8 rounded-3xl p-8`}>
              <div className="flex flex-col items-start gap-8 md:flex-row">
                <div className="flex flex-col items-center gap-4 text-center">
                  {profile.avatarUrl
                    ? (
                      <img
                        src={profile.avatarUrl}
                        alt={`${profile.displayName}'s profile`}
                        className="h-24 w-24 rounded-full border border-white/15 object-cover shadow-2xl"
                      />
                    )
                    : (
                      <div className="flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-canvas-primary to-purple-600 text-3xl font-bold shadow-2xl">
                        {profile.displayName.charAt(0).toUpperCase()}
                      </div>
                    )}
                  <div>
                    <h1 className="text-2xl font-bold">{profile.displayName}</h1>
                    <p className="mt-1 text-sm text-white/50">@{profile.username}</p>
                    {profile.bio && (
                      <p className="mt-3 max-w-sm text-sm text-white/70">{profile.bio}</p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <span className="rounded-full bg-canvas-primary/20 px-3 py-1 text-xs font-semibold text-canvas-primary">
                      Muse Member
                    </span>
                    <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
                      Community Member
                    </span>
                  </div>
                </div>

                {stats && (
                  <div className="grid flex-1 grid-cols-2 gap-4 md:grid-cols-3">
                    <StatBox icon={<Zap size={18} />} label="Current Streak" value={stats.currentStreak} unit="days" />
                    <StatBox icon={<Award size={18} />} label="Longest Streak" value={stats.longestStreak} unit="days" />
                    <StatBox icon={<TrendingUp size={18} />} label="Public Entries" value={stats.publicEntries} unit="posts" />
                    {stats.communityViews !== null && (
                      <StatBox icon={<Users size={18} />} label="Community Views" value={stats.communityViews} unit="views" />
                    )}
                    {stats.totalSynthesis !== null && (
                      <StatBox icon={<Zap size={18} />} label="Total Synthesis" value={stats.totalSynthesis} unit="created" />
                    )}
                    <StatBox icon={<Calendar size={18} />} label="Member Since" value={formatDate(profile.joinedAt)} />
                  </div>
                )}
              </div>
            </section>

            {stats ? (
              <>
                <div className="mb-8 grid gap-6 md:grid-cols-2">
                  <section className={card}>
                    <h2 className="mb-4 flex items-center gap-2 text-lg font-bold">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-canvas-primary/20">
                        <Zap size={16} className="text-canvas-primary" />
                      </span>
                      Top Moods
                    </h2>
                    {stats.topMoods.length === 0
                      ? <p className="text-sm text-white/50">No public mood data yet.</p>
                      : (
                        <div className="space-y-3">
                          {stats.topMoods.map((mood) => (
                            <div key={mood.name} className="flex items-center justify-between">
                              <span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${moodColors[mood.name] ?? "bg-white/10 text-white/70"}`}>
                                {mood.name}
                              </span>
                              <div className="flex items-center gap-2">
                                <div className="h-2 w-32 overflow-hidden rounded-full bg-white/10">
                                  <div className="h-full rounded-full bg-gradient-to-r from-canvas-primary to-purple-600 transition-all" style={{ width: `${mood.count / maxMoodCount * 100}%` }} />
                                </div>
                                <span className="w-6 text-right text-xs text-white/60">{mood.count}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                  </section>

                  <section className={card}>
                    <h2 className="mb-4 flex items-center gap-2 text-lg font-bold">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-canvas-primary/20">
                        <TrendingUp size={16} className="text-canvas-primary" />
                      </span>
                      Top Tags
                    </h2>
                    {stats.topTags.length === 0
                      ? <p className="text-sm text-white/50">No public tags yet.</p>
                      : (
                        <div className="space-y-3">
                          {stats.topTags.map((tag) => (
                            <div key={tag.name} className="flex items-center justify-between gap-3">
                              <span className="text-sm capitalize text-white/80">#{tag.name}</span>
                              <div className="flex items-center gap-2">
                                <div className="h-2 w-32 overflow-hidden rounded-full bg-white/10">
                                  <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-500 transition-all" style={{ width: `${tag.count / maxTagCount * 100}%` }} />
                                </div>
                                <span className="w-6 text-right text-xs text-white/60">{tag.count}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                  </section>
                </div>

                {profile.showThreads && (
                  <section className={card}>
                    <h2 className="mb-4 flex items-center gap-2 text-lg font-bold">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/20">
                        <Zap size={16} className="text-amber-400" />
                      </span>
                      Recent Synthesis
                    </h2>
                    {stats.recentSynthesis.length === 0
                      ? <p className="text-sm text-white/50">No public synthesis yet.</p>
                      : (
                        <div className="space-y-3">
                          {stats.recentSynthesis.map((thread) => (
                            <a
                              href={`/threads/${encodeURIComponent(thread.id)}`}
                              key={thread.id}
                              className="group flex w-full items-start justify-between rounded-xl border border-white/10 bg-white/5 p-4 text-left transition-all hover:border-white/20 hover:bg-white/10"
                            >
                              <div>
                                <h3 className="font-semibold transition-colors group-hover:text-canvas-primary">
                                  {thread.title}
                                </h3>
                                <p className="mt-1 text-xs text-white/50">
                                  {formatDate(thread.createdAt)}
                                </p>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="text-xs font-semibold text-white/80">{thread.views}</p>
                                <p className="text-xs text-white/50">views</p>
                              </div>
                            </a>
                          ))}
                        </div>
                      )}
                  </section>
                )}
              </>
            ) : (
              <p className={`${card} text-center text-sm text-white/60`}>
                Public insights are hidden for this profile.
              </p>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}

function StatBox({
  icon,
  label,
  value,
  unit,
}: {
  icon: ReactNode;
  label: string;
  value: number | string;
  unit?: string;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-3">
      <div className="mb-2 flex items-center gap-2">
        <span className="text-canvas-primary">{icon}</span>
        <p className="text-xs text-white/60">{label}</p>
      </div>
      <p className="text-xl font-bold">
        {value}
        {unit && <span className="ml-1 text-xs text-white/50">{unit}</span>}
      </p>
    </div>
  );
}
