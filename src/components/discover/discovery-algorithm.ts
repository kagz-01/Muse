export type DiscoveryPost = {
  id: string;
  mood: string;
  tags: string[];
  timestamp: string;
  viewCount: number;
  isFavorited: boolean;
  isArchived?: boolean;
  isVaulted?: boolean;
};

export type DiscoveryInterests = {
  moods: string[];
  tags: string[];
  synthesisRate: number;
  exploration: number;
};

export type DiscoveryTab = "for-you" | "trending" | "moods" | "tags";

export type RecommendedPost<T extends DiscoveryPost> = T & {
  recommendationScore?: number;
  reason?: string;
};

type JournalInterestEntry = {
  mood: string | null;
  tags: string[];
  synthesizedContext: unknown;
};

const DEFAULT_MOOD_GROUPS = ["inspired", "reflective", "grateful", "focused", "alive"];
const DEFAULT_TAG_GROUPS = ["growth", "learning", "reflection", "synthesis"];
const DAY_MS = 86_400_000;

function timestamp(post: DiscoveryPost): number {
  const parsed = new Date(post.timestamp).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function popularityOrder<T extends DiscoveryPost>(posts: T[]): T[] {
  return [...posts].sort((a, b) =>
    b.viewCount - a.viewCount || timestamp(b) - timestamp(a)
  );
}

export function deriveInterests(entries: JournalInterestEntry[]): DiscoveryInterests {
  if (entries.length === 0) {
    return { moods: [], tags: [], synthesisRate: 0.1, exploration: 0.5 };
  }

  const moodCounts = new Map<string, number>();
  const tagCounts = new Map<string, number>();
  for (const entry of entries) {
    if (entry.mood) moodCounts.set(entry.mood, (moodCounts.get(entry.mood) ?? 0) + 1);
    for (const tag of entry.tags) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
  }

  const moods = [...moodCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([mood]) => mood);
  const tags = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([tag]) => tag);

  return {
    moods,
    tags,
    synthesisRate: entries.filter((entry) => Boolean(entry.synthesizedContext)).length /
      entries.length,
    exploration: Math.min(
      1,
      (moodCounts.size / 12) * 0.5 + (tagCounts.size / 50) * 0.5,
    ),
  };
}

export function recommendationScore(
  post: DiscoveryPost,
  interests: DiscoveryInterests,
  now = Date.now(),
): number {
  const moodRelevance = interests.moods.includes(post.mood) ? 30 : 0;
  const tagMatches = post.tags.filter((tag) => interests.tags.includes(tag)).length;
  const relevance = Math.min(100, moodRelevance + Math.min(tagMatches * 10, 70));
  const novelty = Math.min(
    100,
    (interests.moods.includes(post.mood) ? 20 : 60) +
      (post.tags.length > 3 ? 30 : 10),
  );
  const engagement = Math.min(100, post.viewCount / 10);
  const ageDays = Math.max(0, (now - timestamp(post)) / DAY_MS);
  const freshness = Math.max(0, 100 * Math.pow(0.5, ageDays / 7));

  return relevance * 0.35 + novelty * 0.25 + engagement * 0.2 + freshness * 0.2;
}

export function getRecommendations<T extends DiscoveryPost>(
  posts: T[],
  interests: DiscoveryInterests,
  tab: DiscoveryTab,
  selectedMood: string | null,
  selectedTag: string | null,
  userEntryIds: ReadonlySet<string>,
  now = Date.now(),
): RecommendedPost<T>[] {
  const publicPosts = posts.filter((post) =>
    !post.isArchived && !post.isVaulted
  );

  if (tab === "for-you") {
    return publicPosts
      .filter((post) => !userEntryIds.has(post.id))
      .map((post) => ({
        ...post,
        recommendationScore: recommendationScore(post, interests, now),
      }))
      .sort((a, b) => (b.recommendationScore ?? 0) - (a.recommendationScore ?? 0))
      .slice(0, 20);
  }

  if (tab === "trending") {
    const cutoff = now - 7 * DAY_MS;
    return publicPosts
      .filter((post) => timestamp(post) > cutoff)
      .sort((a, b) =>
        (b.viewCount * 2 + (b.isFavorited ? 50 : 0)) -
          (a.viewCount * 2 + (a.isFavorited ? 50 : 0))
      )
      .slice(0, 15)
      .map((post) => ({
        ...post,
        reason: "Trending this week",
        recommendationScore: post.viewCount + (post.isFavorited ? 50 : 0),
      }));
  }

  if (tab === "moods") {
    const groups = selectedMood ? [selectedMood] : DEFAULT_MOOD_GROUPS;
    return groups
      .flatMap((mood) =>
        popularityOrder(publicPosts.filter((post) => post.mood === mood))
          .slice(0, selectedMood ? 20 : 3)
          .map((post) => ({ ...post, reason: `Popular in ${mood} mood` }))
      )
      .slice(0, 20);
  }

  const groups = selectedTag ? [selectedTag] : DEFAULT_TAG_GROUPS;
  return groups
    .flatMap((tag) =>
      popularityOrder(publicPosts.filter((post) => post.tags.includes(tag)))
        .slice(0, selectedTag ? 20 : 3)
        .map((post) => ({ ...post, reason: `Active in #${tag}` }))
    )
    .slice(0, 20);
}
