import { describe, expect, it } from "vitest";
import {
  deriveInterests,
  getRecommendations,
  recommendationScore,
  type DiscoveryPost,
} from "./discovery-algorithm";

const NOW = Date.parse("2025-01-08T00:00:00.000Z");

function post(overrides: Partial<DiscoveryPost> = {}): DiscoveryPost {
  return {
    id: "post",
    mood: "reflective",
    tags: [],
    timestamp: new Date(NOW).toISOString(),
    viewCount: 0,
    isFavorited: false,
    ...overrides,
  };
}

describe("discovery algorithm", () => {
  it("uses Fresh's defaults for a user with no journal entries", () => {
    expect(deriveInterests([])).toEqual({
      moods: [],
      tags: [],
      synthesisRate: 0.1,
      exploration: 0.5,
    });
  });

  it("scores relevance, novelty, engagement, and freshness with Fresh's weights", () => {
    const interests = deriveInterests([]);
    const result = recommendationScore(
      post({
        mood: "charged",
        tags: ["a", "b", "c", "d"],
        viewCount: 1000,
      }),
      interests,
      NOW,
    );

    expect(result).toBe(62.5);
  });

  it("excludes user entries from For You and limits Trending to the last week", () => {
    const posts = [
      post({ id: "owned", timestamp: new Date(NOW).toISOString() }),
      post({ id: "old", timestamp: new Date(NOW - 8 * 86_400_000).toISOString() }),
      post({ id: "recent", isFavorited: true, timestamp: new Date(NOW).toISOString() }),
    ];
    const interests = deriveInterests([]);
    const userIds = new Set(["owned"]);

    expect(getRecommendations(posts, interests, "for-you", null, null, userIds, NOW)
      .map((entry) => entry.id)).toEqual(["recent", "old"]);
    expect(getRecommendations(posts, interests, "trending", null, null, userIds, NOW)
      .map((entry) => entry.id)).toEqual(["recent", "owned"]);
  });

  it("shows grouped default mood recommendations in popularity order", () => {
    const posts = [
      post({ id: "low", mood: "inspired", viewCount: 1 }),
      post({ id: "high", mood: "inspired", viewCount: 10 }),
      post({ id: "other", mood: "charged", viewCount: 100 }),
    ];

    expect(getRecommendations(posts, deriveInterests([]), "moods", null, null, new Set(), NOW)
      .map((entry) => entry.id)).toEqual(["high", "low"]);
  });

  it("filters selected tags and orders matching entries by popularity", () => {
    const posts = [
      post({ id: "low", tags: ["growth"], viewCount: 1 }),
      post({ id: "other", tags: ["learning"], viewCount: 100 }),
      post({ id: "high", tags: ["growth"], viewCount: 10 }),
    ];

    expect(getRecommendations(posts, deriveInterests([]), "tags", null, "growth", new Set(), NOW)
      .map((entry) => entry.id)).toEqual(["high", "low"]);
  });

  it("excludes archived and vaulted entries from every discovery tab", () => {
    const posts = [
      post({ id: "archived", isArchived: true, tags: ["growth"] }),
      post({ id: "vaulted", isVaulted: true, tags: ["growth"] }),
      post({ id: "public", tags: ["growth"] }),
    ];
    const interests = deriveInterests([]);

    expect(
      (["for-you", "trending", "moods", "tags"] as const).map((tab) =>
        getRecommendations(
          posts,
          interests,
          tab,
          tab === "moods" ? "reflective" : null,
          tab === "tags" ? "growth" : null,
          new Set(),
          NOW,
        ).map((entry) => entry.id)
      ),
    ).toEqual([["public"], ["public"], ["public"], ["public"]]);
  });
});
