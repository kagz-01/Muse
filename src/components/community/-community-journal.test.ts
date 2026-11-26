import { describe, expect, it } from "vitest";
import {
  filterCommunityEntries,
  getTrendingCommunityEntries,
  parseDemoCommunityFeed,
  type CommunityEntry,
} from "./CommunityJournalPage";

function entry(id: string, overrides: Partial<CommunityEntry> = {}): CommunityEntry {
  return {
    id,
    authorName: "Muse Member",
    authorAvatar: "",
    mood: "reflective",
    content: `Reflection ${id}`,
    timestamp: "2026-11-26T12:00:00.000Z",
    tags: [],
    isFavorited: false,
    isSynthesis: false,
    viewCount: 0,
    ...overrides,
  };
}

describe("community journal ranking", () => {
  it("uses only public, non-archived, non-vault demo journal entries", () => {
    const now = new Date("2026-11-26T14:00:00.000Z").getTime();
    const feed = parseDemoCommunityFeed([
      {
        id: "public-entry",
        body: "A public thought",
        mood: "reflective",
        tags: ["growth"],
        isPublic: true,
        isFavorited: true,
        createdAt: now - 60 * 60 * 1000,
        viewCount: 17,
        synthesis: { patterns: ["growth"] },
      },
      {
        id: "reflection-entry",
        body: "A reflection with context",
        mood: "grounded",
        isPublic: true,
        type: "reflection",
        createdAt: now - 2 * 60 * 60 * 1000,
        synthesis: { patterns: ["ritual"] },
      },
      { id: "private-entry", isPublic: false },
      { id: "archived-entry", isPublic: true, isArchived: true },
      { id: "vault-entry", isPublic: true, vault: { isVaulted: true } },
    ], now);

    expect(feed).toMatchObject({
      totalCount: 2,
      weekCount: 2,
      totalViews: 17,
      entries: [{
        id: "public-entry",
        isSynthesis: true,
        isFavorited: true,
      }, {
        id: "reflection-entry",
        isSynthesis: false,
      }],
    });
  });

  it("ranks recent synthesis and engagement above an otherwise equal reflection", () => {
    const now = new Date("2026-11-26T14:00:00.000Z").getTime();
    const recent = entry("recent", { timestamp: new Date(now).toISOString() });
    const favorited = entry("favorited", {
      timestamp: new Date(now - 60 * 60 * 1000).toISOString(),
      isFavorited: true,
    });
    const synthesis = entry("synthesis", {
      timestamp: new Date(now - 60 * 60 * 1000).toISOString(),
      isSynthesis: true,
    });

    expect(
      getTrendingCommunityEntries([recent, favorited, synthesis], now)
        .map(({ id }) => id),
    ).toEqual(["synthesis", "favorited", "recent"]);
  });

  it("limits the feed to the requested number without mutating its input", () => {
    const entries = Array.from({ length: 14 }, (_, index) =>
      entry(`entry-${index}`, {
        timestamp: new Date(1_000 + index).toISOString(),
      })
    );

    expect(getTrendingCommunityEntries(entries, 2_000, 12)).toHaveLength(12);
    expect(entries).toHaveLength(14);
  });

  it("supports Fresh, Popular, and Synthesis community categories", () => {
    const now = Date.parse("2026-11-26T14:00:00.000Z");
    const entries = [
      entry("old-synthesis", {
        timestamp: new Date(now - 4 * 3600_000).toISOString(),
        isSynthesis: true,
      }),
      entry("popular", {
        timestamp: new Date(now - 3600_000).toISOString(),
        viewCount: 100,
        isFavorited: true,
      }),
      entry("fresh", { timestamp: new Date(now).toISOString() }),
    ];

    expect(filterCommunityEntries(entries, "fresh", now).map(({ id }) => id))
      .toEqual(["fresh", "popular", "old-synthesis"]);
    expect(filterCommunityEntries(entries, "popular", now).map(({ id }) => id)[0])
      .toBe("popular");
    expect(filterCommunityEntries(entries, "synthesis", now).map(({ id }) => id))
      .toEqual(["old-synthesis"]);
  });
});
