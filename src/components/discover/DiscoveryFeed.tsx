import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Eye,
  Filter,
  Heart,
  LoaderCircle,
  Share2,
  Sparkles,
  TrendingUp,
  User,
  Zap,
} from "lucide-react";
import type { MuseJournalEntry } from "../../server/journal";
import { readDemoArray, toDemoJournalEntry } from "../../utils/demo-storage";
import {
  deriveInterests,
  getRecommendations,
  type DiscoveryTab,
} from "./discovery-algorithm";

type FeedTab = DiscoveryTab;

type PublicPost = {
  id: string;
  content: string;
  authorName: string;
  authorAvatar: string;
  mood: string;
  customMood?: string;
  isSynthesis: boolean;
  tags: string[];
  timestamp: string;
  alignCount: number;
  challengeCount: number;
  viewCount: number;
  isFavorited: boolean;
  isArchived?: boolean;
  isVaulted?: boolean;
};

type DiscoveryData = {
  posts: PublicPost[];
  journalEntries: MuseJournalEntry[];
};

const MOODS = [
  "inspired",
  "reflective",
  "grateful",
  "focused",
  "alive",
  "charged",
];

const moodColors: Record<string, string> = {
  reflective: "text-indigo-300",
  grounded: "text-green-300",
  charged: "text-cyan-300",
  anxious: "text-red-300",
  custom: "text-white/80",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePublicPost(value: unknown): PublicPost | null {
  if (!isRecord(value) || typeof value.id !== "string" ||
    typeof value.content !== "string") return null;
  const author = isRecord(value.author) ? value.author : {};
  const tags = Array.isArray(value.tags)
    ? value.tags.filter((tag): tag is string => typeof tag === "string")
    : [];
  return {
    id: value.id,
    content: value.content,
    authorName: typeof author.name === "string" ? author.name : "Anonymous",
    authorAvatar: typeof author.avatar === "string" ? author.avatar : "",
    mood: typeof author.aura === "string"
      ? author.aura
      : typeof value.mood === "string" ? value.mood : "reflective",
    customMood: typeof value.customMood === "string"
      ? value.customMood
      : undefined,
    isSynthesis: value.isSynthesis === true,
    tags,
    timestamp: typeof value.timestamp === "string" ? value.timestamp : "",
    alignCount: typeof value.alignCount === "number" ? value.alignCount : 0,
    challengeCount: typeof value.challengeCount === "number"
      ? value.challengeCount
      : 0,
    viewCount: typeof value.viewCount === "number" ? value.viewCount : 0,
    isFavorited: value.isFavorited === true,
  };
}

function postFromLocalEntry(
  entry: MuseJournalEntry,
  isVaulted: boolean,
): PublicPost {
  return {
    id: entry.id,
    content: entry.rawThought,
    authorName: "You",
    authorAvatar: "",
    mood: entry.mood || "reflective",
    customMood: entry.customMood,
    isSynthesis: entry.type === "synthesis" ||
      Boolean(entry.synthesizedContext),
    tags: entry.tags,
    timestamp: String(entry.createdAt ?? ""),
    alignCount: 0,
    challengeCount: 0,
    viewCount: 0,
    isFavorited: entry.isFavorited,
    isArchived: entry.isArchived,
    isVaulted,
  };
}

function postTime(post: PublicPost): number {
  const value = new Date(post.timestamp).getTime();
  return Number.isFinite(value) ? value : 0;
}

async function readJson(response: Response, label: string): Promise<unknown> {
  if (!response.ok) {
    throw new Error(await response.text() || `Unable to load ${label}.`);
  }
  return response.json();
}

export default function DiscoveryFeed() {
  const [data, setData] = useState<DiscoveryData | null>(null);
  const [activeTab, setActiveTab] = useState<FeedTab>("for-you");
  const [selectedMood, setSelectedMood] = useState<string | null>(null);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const [sessionResponse, streamResponse, journalResponse] = await Promise.all([
          fetch("/api/auth/session", { credentials: "same-origin", signal: controller.signal }),
          fetch("/api/community/stream", { credentials: "same-origin", signal: controller.signal }),
          fetch("/api/journal", { credentials: "same-origin", signal: controller.signal }),
        ]);
        if ([sessionResponse, streamResponse, journalResponse].some((response) =>
          response.status === 401
        )) {
          globalThis.location.replace("/auth?mode=login");
          return;
        }
        const [sessionValue, streamValue, journalValue]: [unknown, unknown, unknown] =
          await Promise.all([
            readJson(sessionResponse, "session"),
            readJson(streamResponse, "community stream"),
            readJson(journalResponse, "journal"),
          ]);
        if (!isRecord(sessionValue) || !isRecord(streamValue) ||
          !Array.isArray(streamValue.stream) || !Array.isArray(journalValue)) {
          throw new Error("The discovery response is invalid.");
        }
        const posts = streamValue.stream.map(parsePublicPost);
        if (posts.some((post) => post === null)) {
          throw new Error("The public stream contains an invalid entry.");
        }
        const isDemo = sessionValue.isDemo === true;
        const mappedEntries = journalValue.map((entry) =>
          toDemoJournalEntry(entry, "")
        );
        if (mappedEntries.some((entry) => entry === null)) {
          throw new Error("The journal list contains an invalid entry.");
        }
        const journalEntries = mappedEntries
          .filter((entry): entry is MuseJournalEntry => entry !== null);
        const localRecords = isDemo ? readDemoArray("muse_journal_v2") : [];
        const vaultedEntryIds = new Set(
          localRecords
            .filter((record) =>
              isRecord(record.vault) && record.vault.isVaulted === true
            )
            .map((record) => record.id)
            .filter((id): id is string => typeof id === "string"),
        );
        const localEntries = localRecords
          .map((entry) => toDemoJournalEntry(entry, "demo-user"))
          .filter((entry): entry is MuseJournalEntry => entry !== null);
        const mergedEntries = new Map<string, MuseJournalEntry>();
        for (const entry of [...journalEntries, ...localEntries]) {
          mergedEntries.set(entry.id, entry);
        }
        const localPublicPosts = localEntries
          .filter((entry) =>
            entry.isPublic && !entry.isArchived &&
            !vaultedEntryIds.has(entry.id)
          )
          .map((entry) =>
            postFromLocalEntry(entry, vaultedEntryIds.has(entry.id))
          );
        const mergedPosts = new Map<string, PublicPost>();
        for (const post of [
          ...posts.filter((entry): entry is PublicPost => entry !== null),
          ...localPublicPosts,
        ]) {
          mergedPosts.set(post.id, post);
        }
        if (!controller.signal.aborted) {
          setData({
            posts: [...mergedPosts.values()],
            journalEntries: [...mergedEntries.values()],
          });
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

  const interests = useMemo(
    () => deriveInterests((data?.journalEntries ?? []).filter((entry) => !entry.isPublic)),
    [data],
  );
  const recommendations = useMemo(() => {
    if (!data) return [];
    const userEntryIds = new Set(data.journalEntries.map((entry) => entry.id));
    return getRecommendations(
      data.posts,
      interests,
      activeTab,
      selectedMood,
      selectedTag,
      userEntryIds,
    );
  }, [activeTab, data, interests, selectedMood, selectedTag]);

  const tags = useMemo(() => {
    return interests.tags.slice(0, 8);
  }, [interests.tags]);

  const tabs: { id: FeedTab; label: string }[] = [
    { id: "for-you", label: "For You" },
    { id: "trending", label: "Trending" },
    { id: "moods", label: "By Mood" },
    { id: "tags", label: "By Tag" },
  ];

  const chooseTab = (tab: FeedTab) => {
    setActiveTab(tab);
    setSelectedMood(null);
    setSelectedTag(null);
  };

  if (isLoading) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center text-sm text-[var(--muse-muted)]">
        <LoaderCircle size={18} className="mr-2 animate-spin" /> Loading discovery...
      </main>
    );
  }

  if (!data) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-10 text-[var(--muse-text)]">
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5 text-sm text-red-200">
          {error || "Discovery could not be loaded."}
        </p>
        <a href="/discover" className="mt-4 inline-block text-sm underline">Try again</a>
      </main>
    );
  }

  const publicFavorites = data.posts.filter((post) => post.isFavorited).length;

  return (
    <main className="mx-auto min-h-screen max-w-7xl space-y-8 px-6 py-8 pb-28 text-[var(--muse-text)] md:px-10">
      {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{error}</p>}

      <section className="relative overflow-hidden rounded-3xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-8 shadow-xl md:p-12">
        <div className="relative">
          <div className="mb-6 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-canvas-primary">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-cyan-500 to-purple-600 text-white">
              <Sparkles size={20} />
            </span>
            Discovery Feed
          </div>
          <h1 className="mb-2 text-3xl font-bold md:text-4xl">Explore &amp; Connect</h1>
          <p className="max-w-2xl font-serif text-lg italic text-[var(--muse-muted)]">
            Discover insights from your community. Personalized to your interests, curated for your growth.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-4 border-t border-[var(--muse-border)] pt-6">
            <div><p className="text-sm text-[var(--muse-muted)]">Recommendations</p><p className="mt-1 text-2xl font-bold text-cyan-400">{recommendations.length}</p></div>
            <div><p className="text-sm text-[var(--muse-muted)]">Your Interests</p><p className="mt-1 text-2xl font-bold text-purple-400">{interests.moods.length}</p></div>
            <div><p className="text-sm text-[var(--muse-muted)]">Community</p><p className="mt-1 text-2xl font-bold text-emerald-400">{data.posts.length}</p></div>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Filter size={18} className="text-canvas-primary" /> Filters
        </div>
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <button key={tab.id} type="button" aria-pressed={activeTab === tab.id} onClick={() => chooseTab(tab.id)} className={`rounded-full px-4 py-2 font-semibold transition ${activeTab === tab.id ? "bg-gradient-to-r from-cyan-500 to-purple-600 text-white shadow-lg" : "border border-[var(--muse-border)] bg-[var(--muse-surface)] text-[var(--muse-muted)] hover:text-[var(--muse-text)]"}`}>
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "moods" && (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muse-muted)]">Select Mood</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={selectedMood === null} onClick={() => setSelectedMood(null)} className="rounded-full border border-[var(--muse-border)] px-3 py-1 text-sm">All Moods</button>
              {MOODS.map((mood) => <button key={mood} type="button" aria-pressed={selectedMood === mood} onClick={() => setSelectedMood(mood)} className="rounded-full border border-[var(--muse-border)] px-3 py-1 text-sm capitalize">{mood}</button>)}
            </div>
          </div>
        )}
        {activeTab === "tags" && (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muse-muted)]">Select Tag</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={selectedTag === null} onClick={() => setSelectedTag(null)} className="rounded-full border border-[var(--muse-border)] px-3 py-1 text-sm">All Tags</button>
              {tags.map((tag) => <button key={tag} type="button" aria-pressed={selectedTag === tag} onClick={() => setSelectedTag(tag)} className="rounded-full border border-[var(--muse-border)] px-3 py-1 text-sm">#{tag}</button>)}
            </div>
          </div>
        )}
      </section>

      {recommendations.length > 0 ? (
        <section className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {recommendations.map((post) => (
            <div key={post.id} className="group relative">
              {post.reason && (
                <span className="absolute -top-3 left-4 z-10 flex items-center gap-1 rounded-full bg-gradient-to-r from-cyan-500 to-purple-600 px-3 py-1 text-xs font-semibold text-white shadow-lg">
                  <TrendingUp size={12} />
                  {post.reason}
                </span>
              )}
              {post.recommendationScore && (
                <span className="absolute right-4 top-4 z-10 rounded-full bg-black/50 px-3 py-1 text-xs font-bold text-white backdrop-blur">
                  {Math.round(post.recommendationScore)}%
                </span>
              )}
              <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6 transition-all duration-300 hover:border-white/20">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--muse-surface-soft)]">
                      {post.authorAvatar
                        ? <img src={post.authorAvatar} alt="" className="h-full w-full object-cover" />
                        : <User size={18} className="text-[var(--muse-muted)]" />}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{post.authorName}</p>
                      <p className="text-xs text-[var(--muse-muted)]">{postTime(post) ? new Date(postTime(post)).toLocaleDateString() : "Recently"}</p>
                    </div>
                  </div>
                  {post.isSynthesis && (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/20">
                      <Zap size={16} className="text-amber-400" />
                    </span>
                  )}
                </div>
                <span className={`mb-3 w-fit rounded-full bg-white/10 px-3 py-1 text-xs font-semibold capitalize ${moodColors[post.mood] ?? "text-indigo-300"}`}>
                  {post.customMood || post.mood}
                </span>
                <h2 className="mb-2 line-clamp-2 text-lg font-semibold">{post.content.split("\n")[0].slice(0, 50)}</h2>
                <p className="mb-4 line-clamp-3 flex-1 text-sm text-[var(--muse-muted)]">{post.content.length > 150 ? `${post.content.slice(0, 150)}...` : post.content}</p>
                {post.tags.length > 0 && <div className="mb-4 flex flex-wrap gap-1">{post.tags.slice(0, 3).map((tag) => <span key={tag} className="rounded-full bg-[var(--muse-surface-soft)] px-2 py-1 text-xs text-[var(--muse-muted)]">#{tag}</span>)}{post.tags.length > 3 && <span className="px-2 py-1 text-xs text-[var(--muse-muted)]">+{post.tags.length - 3}</span>}</div>}
                <div className="mb-4 flex items-center justify-between border-t border-white/10 py-4 text-xs text-[var(--muse-muted)]">
                  <div className="flex gap-4">
                    <span className="flex items-center gap-1"><Eye size={14} /> {post.viewCount}</span>
                    <span className="flex items-center gap-1"><Heart size={14} className={post.isFavorited ? "fill-red-500 text-red-500" : ""} /> {post.isFavorited ? 1 : 0}</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className={`flex-1 flex items-center justify-center gap-1 rounded-lg px-3 py-2 transition-all ${
                      post.isFavorited
                        ? "bg-red-500/20 text-red-400 hover:bg-red-500/30"
                        : "bg-white/10 text-white/60 hover:bg-white/20"
                    }`}
                  >
                    <Heart size={14} className={post.isFavorited ? "fill-current" : ""} />
                    <span className="text-xs font-medium">Like</span>
                  </button>
                  <button
                    type="button"
                    className="flex-1 flex items-center justify-center gap-1 rounded-lg bg-white/10 px-3 py-2 text-white/60 transition-all hover:bg-white/20 hover:text-white"
                  >
                    <Share2 size={14} />
                    <span className="text-xs font-medium">Share</span>
                  </button>
                  <a
                    href={`/journal/${encodeURIComponent(post.id)}`}
                    className="flex-1 flex items-center justify-center gap-1 rounded-lg bg-canvas-primary/20 px-3 py-2 text-canvas-primary transition-all hover:bg-canvas-primary/30"
                  >
                    <ArrowRight size={14} />
                    <span className="text-xs font-medium">Read</span>
                  </a>
                </div>
              </article>
            </div>
          ))}
        </section>
      ) : (
        <section className="py-16 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[var(--muse-surface-soft)]">
            <Sparkles size={32} className="text-[var(--muse-muted)]" />
          </div>
          <p className="text-lg text-[var(--muse-text)]">No recommendations yet</p>
          <p className="text-sm text-[var(--muse-muted)]">Check back soon as you explore more content.</p>
        </section>
      )}

      <section className="grid gap-4 border-t border-[var(--muse-border)] pt-8 md:grid-cols-2">
        <div className="rounded-xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--muse-muted)]">Your Preferences</p>
          <p className="text-sm"><span className="font-semibold text-canvas-primary">Moods:</span> {interests.moods.slice(0, 3).join(", ") || "Not determined"}</p>
          <p className="mt-2 text-sm"><span className="font-semibold text-canvas-primary">Tags:</span> {interests.tags.slice(0, 3).join(", ") || "Not determined"}</p>
          <p className="mt-2 text-sm"><span className="font-semibold text-canvas-primary">Exploration Level:</span> {Math.round(interests.exploration * 100)}%</p>
        </div>
        <div className="rounded-xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--muse-muted)]">Discovery Stats</p>
          <p className="flex items-center gap-2 text-sm text-[var(--muse-muted)]"><Eye size={16} className="text-emerald-400" /> {data.posts.length} public entries</p>
          <p className="mt-2 flex items-center gap-2 text-sm text-[var(--muse-muted)]"><Heart size={16} className="text-rose-400" /> {publicFavorites} aligned entries</p>
          <p className="mt-2 flex items-center gap-2 text-sm text-[var(--muse-muted)]"><TrendingUp size={16} className="text-cyan-400" /> {Math.round(interests.synthesisRate * 100)}% synthesis rate</p>
        </div>
      </section>
    </main>
  );
}
