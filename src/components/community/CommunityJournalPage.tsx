import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Eye,
  Flame,
  Heart,
  LoaderCircle,
  Share2,
  Sparkles,
  TrendingUp,
  Zap,
} from "lucide-react";
import { readDemoArray, toDemoJournalEntry } from "../../utils/demo-storage";

export type CommunityEntry = {
  id: string;
  authorName: string;
  authorAvatar: string;
  mood: string;
  content: string;
  timestamp: string;
  tags: string[];
  isFavorited: boolean;
  isSynthesis: boolean;
  viewCount: number;
};

type CommunityFeedData = {
  entries: CommunityEntry[];
  totalCount: number;
  weekCount: number;
  totalViews: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readCount(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}

function parseFeed(value: unknown): CommunityFeedData | null {
  if (!isRecord(value) || !Array.isArray(value.stream)) return null;

  const totalCount = readCount(value.totalCount);
  const weekCount = readCount(value.weekCount);
  const totalViews = readCount(value.totalViews);
  if (totalCount === null || weekCount === null || totalViews === null) return null;

  const entries: CommunityEntry[] = [];
  for (const rawEntry of value.stream) {
    if (!isRecord(rawEntry) || typeof rawEntry.id !== "string" ||
      typeof rawEntry.content !== "string" ||
      typeof rawEntry.timestamp !== "string" ||
      typeof rawEntry.isFavorited !== "boolean" ||
      typeof rawEntry.isSynthesis !== "boolean" ||
      !Array.isArray(rawEntry.tags) ||
      !rawEntry.tags.every((tag) => typeof tag === "string")) return null;

    const author = isRecord(rawEntry.author) ? rawEntry.author : null;
    if (!author) return null;
    const timestamp = new Date(rawEntry.timestamp);
    const viewCount = readCount(rawEntry.viewCount);
    if (
      typeof author.name !== "string" ||
      typeof author.avatar !== "string" ||
      typeof author.aura !== "string" ||
      !Number.isFinite(timestamp.getTime()) ||
      viewCount === null
    ) return null;

    entries.push({
      id: rawEntry.id,
      authorName: author.name,
      authorAvatar: author.avatar,
      mood: author.aura,
      content: rawEntry.content,
      timestamp: timestamp.toISOString(),
      tags: rawEntry.tags,
      isFavorited: rawEntry.isFavorited,
      isSynthesis: rawEntry.isSynthesis,
      viewCount,
    });
  }

  return { entries, totalCount, weekCount, totalViews };
}

export function parseDemoCommunityFeed(
  records: unknown[],
  now = Date.now(),
): CommunityFeedData {
  const parsedEntries = records.map((record) => {
    if (!isRecord(record)) throw new Error("Saved demo journal data is invalid.");
    const isVaulted = isRecord(record.vault) &&
      record.vault.isVaulted === true;
    if (record.isPublic !== true || record.isArchived === true || isVaulted) {
      return null;
    }

    const entry = toDemoJournalEntry(record, "demo-user");
    if (!entry) throw new Error("Saved demo journal data is invalid.");
    if (!entry.createdAt) {
      throw new Error("A public demo journal entry is missing its date.");
    }
    const timestamp = new Date(entry.createdAt);
    if (!Number.isFinite(timestamp.getTime())) {
      throw new Error("A public demo journal entry has an invalid date.");
    }
    const viewCount = record.viewCount === undefined
      ? 0
      : readCount(record.viewCount);
    if (viewCount === null) {
      throw new Error("A public demo journal entry has an invalid view count.");
    }

    return {
      id: entry.id,
      authorName: "You",
      authorAvatar: "",
      mood: entry.mood || "reflective",
      content: entry.rawThought,
      timestamp: timestamp.toISOString(),
      tags: entry.tags ?? [],
      isFavorited: entry.isFavorited,
      isSynthesis: typeof record.type === "string"
        ? record.type === "synthesis"
        : Boolean(entry.synthesizedContext),
      viewCount,
    };
  });
  const entries = parsedEntries.filter(
    (entry): entry is CommunityEntry => entry !== null,
  );

  return {
    entries,
    totalCount: entries.length,
    weekCount: entries.filter(
      (entry) => now - new Date(entry.timestamp).getTime() < 7 * 86400000,
    ).length,
    totalViews: entries.reduce((sum, entry) => sum + entry.viewCount, 0),
  };
}

function readDemoFeed(): CommunityFeedData {
  const records = readDemoArray("muse_journal_v2");
  return parseDemoCommunityFeed(records);
}

function trendScore(entry: CommunityEntry, now: number): number {
  const views = Math.min(30, entry.viewCount * 2);
  const engagement = (entry.isFavorited ? 20 : 0) + entry.tags.length * 5;
  const ageHours = Math.max(0, (now - new Date(entry.timestamp).getTime()) / 3600000);
  const recency = Math.max(0, 100 * Math.exp(-ageHours / 24));
  const synthesis = entry.isSynthesis ? 30 : 0;
  return views + engagement + recency + synthesis;
}

export function getTrendingCommunityEntries(
  entries: CommunityEntry[],
  now = Date.now(),
  limit = 12,
): CommunityEntry[] {
  return [...entries]
    .sort((a, b) =>
      trendScore(b, now) - trendScore(a, now) ||
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    )
    .slice(0, limit);
}

export type CommunityCategory = "trending" | "fresh" | "popular" | "synthesis";

export function filterCommunityEntries(
  entries: CommunityEntry[],
  category: CommunityCategory,
  now = Date.now(),
): CommunityEntry[] {
  if (category === "fresh") {
    return [...entries].sort((a, b) =>
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }
  if (category === "popular") {
    return [...entries].sort((a, b) =>
      (b.viewCount + (b.isFavorited ? 1 : 0)) -
        (a.viewCount + (a.isFavorited ? 1 : 0)) ||
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }
  if (category === "synthesis") {
    return [...entries]
      .filter((entry) => entry.isSynthesis)
      .sort((a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );
  }
  return getTrendingCommunityEntries(entries, now, entries.length);
}

const moodColors: Record<string, string> = {
  reflective: "text-indigo-300",
  grounded: "text-green-300",
  charged: "text-cyan-300",
  anxious: "text-red-300",
  custom: "text-white/80",
};

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString();
}

export default function CommunityJournalPage() {
  const [feed, setFeed] = useState<CommunityFeedData | null>(null);
  const [visibleCount, setVisibleCount] = useState(12);
  const [category, setCategory] = useState<CommunityCategory>("trending");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const [sessionResponse, streamResponse] = await Promise.all([
          fetch("/api/auth/session", {
            credentials: "same-origin",
            signal: controller.signal,
          }),
          fetch("/api/community/stream", {
            credentials: "same-origin",
            signal: controller.signal,
          }),
        ]);
        if (sessionResponse.status === 401 || streamResponse.status === 401) {
          globalThis.location.replace("/auth?mode=login");
          return;
        }
        if (!sessionResponse.ok) {
          throw new Error(await sessionResponse.text() || "Unable to load the session.");
        }
        if (!streamResponse.ok) {
          throw new Error(await streamResponse.text() || "Unable to load the community feed.");
        }
        const session: unknown = await sessionResponse.json();
        if (!isRecord(session)) throw new Error("The session response is invalid.");
        const stream = parseFeed(await streamResponse.json());
        if (!stream) throw new Error("The community feed returned invalid data.");
        const result = session.isDemo === true ? readDemoFeed() : stream;
        if (!controller.signal.aborted) setFeed(result);
      } catch (loadError) {
        if (controller.signal.aborted) return;
        console.error("Unable to load the community journal.", loadError);
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load the community feed.",
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, []);

  const trendingEntries = useMemo(() => {
    if (!feed) return [];
    return filterCommunityEntries(
      feed.entries,
      category,
      Date.now(),
    );
  }, [category, feed]);

  const card = "rounded-2xl border border-white/10 bg-slate-900/50 p-6";

  return (
    <div className="min-h-screen bg-gradient-to-b from-white/5 via-transparent to-white/5 pb-28 text-white">
      <section className="relative overflow-hidden px-6 py-16 md:px-10 md:py-24">
        <div className="absolute inset-0 overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-r from-canvas-primary/20 via-transparent to-purple-500/20" />
          <div className="absolute right-0 top-20 h-96 w-96 rounded-full bg-canvas-primary/10 opacity-40 blur-3xl" />
          <div className="absolute bottom-0 left-0 h-96 w-96 rounded-full bg-purple-500/10 opacity-40 blur-3xl" />
        </div>
        <div className="pointer-events-none absolute inset-0 opacity-20">
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: "radial-gradient(circle, white 1px, transparent 1px)",
              backgroundSize: "50px 50px",
            }}
          />
        </div>

        <div className="relative z-10 mx-auto max-w-6xl">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 backdrop-blur-sm">
            <Sparkles size={16} className="text-canvas-primary" />
            <span className="text-sm font-medium text-canvas-primary">Community Feed</span>
          </div>
          <h1 className="mb-4 text-4xl font-bold leading-tight md:text-6xl">
            Discover Insights
          </h1>
          <p className="max-w-2xl font-serif text-lg italic leading-relaxed text-white/60">
            Explore trending reflections, emerging patterns, and shared wisdom
            from the Muse community
          </p>

          <div className="mt-12 grid grid-cols-2 gap-4 md:grid-cols-4">
            {[
              ["Public Entries", feed?.totalCount ?? 0],
              ["Total Views", feed?.totalViews ?? 0],
              ["This Week", feed?.weekCount ?? 0],
              ["Trending", trendingEntries.length],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
                <p className="mb-2 text-sm text-white/60">{label}</p>
                <p className="text-3xl font-bold">{loading ? "—" : value}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <nav
        aria-label="Community feed categories"
        className="sticky top-[120px] z-40 border-b border-white/10 bg-gradient-to-b from-white/10 to-transparent px-6 py-4 backdrop-blur-sm md:px-10"
      >
        <div className="mx-auto flex max-w-6xl gap-3 overflow-x-auto pb-2">
          {([
            ["trending", "Trending", Flame],
            ["fresh", "Fresh", Sparkles],
            ["popular", "Popular", TrendingUp],
            ["synthesis", "Synthesis", Zap],
          ] as const).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              aria-pressed={category === value}
              onClick={() => {
                setCategory(value);
                setVisibleCount(12);
              }}
              className={`whitespace-nowrap rounded-full px-4 py-2 font-medium transition-all ${
                category === value
                  ? "bg-canvas-primary text-white"
                  : "bg-white/10 text-white/80 hover:bg-white/20"
              }`}
            >
              <Icon size={14} className="mr-2 inline" /> {label}
            </button>
          ))}
        </div>
      </nav>

      <section className="px-6 py-12 md:px-10">
        <div className="mx-auto max-w-6xl">
          <h2 className="mb-8 text-2xl font-bold">
            {category === "trending" ? "✨ Trending Now"
              : category === "fresh" ? "✨ Fresh Reflections"
              : category === "popular" ? "✨ Popular Reflections"
              : "✨ Syntheses"}
          </h2>
          {loading ? (
            <div role="status" className="flex min-h-48 items-center justify-center text-white/60">
              <LoaderCircle size={18} className="mr-2 animate-spin" />
              Loading community reflections...
            </div>
          ) : error ? (
            <p role="alert" className={`${card} text-center text-red-200`}>{error}</p>
          ) : trendingEntries.length === 0 ? (
            <div className={`${card} py-12 text-center text-white/60`}>
              No public entries yet
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {trendingEntries.slice(0, visibleCount).map((entry) => (
                  <CommunityEntryCard key={entry.id} entry={entry} />
                ))}
              </div>
              {visibleCount < trendingEntries.length && (
                <div className="flex justify-center pt-6">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((count) => count + 12)}
                    className="rounded-xl bg-canvas-primary/20 px-8 py-3 font-semibold text-canvas-primary transition-all hover:bg-canvas-primary/30"
                  >
                    Load More
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function CommunityEntryCard({ entry }: { entry: CommunityEntry }) {
  const moodStyle = moodColors[entry.mood] ?? "text-indigo-300";
  const preview = entry.content.length > 150
    ? `${entry.content.slice(0, 150)}...`
    : entry.content;

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900/50 p-6 transition-all duration-300 hover:border-white/20 hover:bg-slate-900/80">
      <a
        href={`/journal/${encodeURIComponent(entry.id)}`}
        className="flex flex-1 flex-col rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-canvas-primary"
        aria-label={`Read ${entry.authorName}'s reflection`}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/5">
              {entry.authorAvatar
                ? <img src={entry.authorAvatar} alt="" className="h-full w-full object-cover" />
                : <span aria-hidden="true" className="text-sm font-semibold text-white/70">{entry.authorName.charAt(0).toUpperCase()}</span>}
            </div>
            <div className="min-w-0">
              <p className="truncate font-medium text-white">{entry.authorName}</p>
              <p className="text-xs text-white/50">{formatDate(entry.timestamp)}</p>
            </div>
          </div>
          {entry.isSynthesis && (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/20">
              <Zap size={16} className="text-amber-400" />
            </span>
          )}
        </div>

        <span className={`mb-3 w-fit rounded-full bg-white/10 px-3 py-1 text-xs font-semibold ${moodStyle}`}>
          {entry.mood}
        </span>
        <h3 className="mb-2 line-clamp-2 text-lg font-semibold text-white">
          {entry.content.split("\n")[0].slice(0, 50)}
        </h3>
        <p className="mb-4 line-clamp-3 flex-1 text-sm text-white/70">{preview}</p>
        {entry.tags.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-1">
            {entry.tags.slice(0, 3).map((tag) => (
              <span key={tag} className="rounded-full bg-white/5 px-2 py-1 text-xs text-white/60">
                #{tag}
              </span>
            ))}
            {entry.tags.length > 3 && (
              <span className="px-2 py-1 text-xs text-white/60">+{entry.tags.length - 3}</span>
            )}
          </div>
        )}
        <div className="mb-4 flex items-center justify-between border-t border-white/10 py-4">
          <div className="flex gap-4 text-xs text-white/60">
            <span className="flex items-center gap-1"><Eye size={14} />{entry.viewCount}</span>
            <span className="flex items-center gap-1">
              <Heart size={14} className={entry.isFavorited ? "fill-red-500 text-red-500" : ""} />
              {entry.isFavorited ? 1 : 0}
            </span>
          </div>
          <span className="text-xs font-medium text-canvas-primary">Read reflection</span>
        </div>
      </a>

      <div className="flex gap-2">
        <button
          type="button"
          className={`flex-1 rounded-lg px-3 py-2 transition-all ${
            entry.isFavorited
              ? "bg-red-500/20 text-red-400 hover:bg-red-500/30"
              : "bg-white/10 text-white/60 hover:bg-white/20"
          }`}
        >
          <span className="flex items-center justify-center gap-1">
            <Heart size={14} className={entry.isFavorited ? "fill-current" : ""} />
            <span className="text-xs font-medium">Like</span>
          </span>
        </button>
        <button
          type="button"
          className="flex-1 rounded-lg bg-white/10 px-3 py-2 text-white/60 transition-all hover:bg-white/20 hover:text-white"
        >
          <span className="flex items-center justify-center gap-1">
            <Share2 size={14} />
            <span className="text-xs font-medium">Share</span>
          </span>
        </button>
        <a
          href={`/journal/${encodeURIComponent(entry.id)}`}
          className="flex-1 rounded-lg bg-canvas-primary/20 px-3 py-2 text-canvas-primary transition-all hover:bg-canvas-primary/30"
        >
          <span className="flex items-center justify-center gap-1">
            <ArrowRight size={14} />
            <span className="text-xs font-medium">Read</span>
          </span>
        </a>
      </div>
    </article>
  );
}
