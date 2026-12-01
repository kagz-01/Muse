import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { queryDB } from "../../server/db";
import { publicProfileResponse } from "./profile.$userId";

vi.mock("../../server/auth", () => ({
  getSessionUser: vi.fn(),
  isDemoUser: vi.fn((userId: string) => userId === "__demo__"),
}));

vi.mock("../../server/db", () => ({
  queryDB: vi.fn(),
}));

const viewerId = "22222222-2222-4222-8222-222222222222";
const targetId = "11111111-1111-4111-8111-111111111111";

function profile(overrides: Record<string, unknown> = {}) {
  return {
    id: targetId,
    username: "public-user",
    name: "Public User",
    bio: "A public bio",
    avatar_url: "https://example.test/avatar.png",
    created_at: new Date("2025-01-01T00:00:00.000Z"),
    current_streak: 12,
    longest_streak: 45,
    account_visibility: "public",
    show_profile: "true",
    show_insights: "true",
    show_threads: "true",
    is_connected: false,
    ...overrides,
  };
}

function request(): Request {
  return new Request(`https://muse.test/api/profile/${targetId}`);
}

describe("public profile API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSessionUser).mockResolvedValue(viewerId);
    vi.mocked(isDemoUser).mockReturnValue(false);
    vi.mocked(queryDB).mockImplementation(async (sql: string) => {
      if (sql.includes("FROM users u")) return [profile()] as never[];
      if (sql.includes("GROUP BY LOWER(BTRIM(mood))")) {
        return [{ mood: "reflective", count: "2" }] as never[];
      }
      if (sql.includes("GROUP BY LOWER(BTRIM(tags_table.tag))")) {
        return [{ tag: "learning", count: "4" }] as never[];
      }
      if (sql.includes("COUNT(*)::int AS count")) return [{ count: "3" }] as never[];
      if (sql.includes("FROM threads")) {
        return [{
          id: "thread-id",
          title: "Public synthesis",
          created_at: new Date("2025-03-01T00:00:00.000Z"),
          views: "14",
          total_synthesis: "2",
          community_views: "28",
        }] as never[];
      }
      return [] as never[];
    });
  });

  it("returns only aggregates derived from public records", async () => {
    const response = await publicProfileResponse(request(), targetId);

    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result).toMatchObject({
      userId: targetId,
      displayName: "Public User",
      stats: {
        publicEntries: 3,
        currentStreak: 12,
        longestStreak: 45,
        communityViews: 28,
        totalSynthesis: 2,
        topMoods: [{ name: "reflective", count: 2 }],
        topTags: [{ name: "learning", count: 4 }],
        recentSynthesis: [{ title: "Public synthesis", views: 14 }],
      },
    });
    expect(result).not.toHaveProperty("email");
    const queries = vi.mocked(queryDB).mock.calls.map(([sql]) => String(sql));
    expect(queries.some((sql) =>
      sql.includes("is_public = true") && sql.includes("is_archived = false")
    )).toBe(true);
    expect(queries.some((sql) =>
      sql.includes("FROM threads") && sql.includes("is_vault = false")
    )).toBe(true);
  });

  it("does not reveal a private profile without an accepted connection", async () => {
    vi.mocked(queryDB).mockImplementation(async (sql: string) => {
      if (sql.includes("FROM users u")) {
        return [profile({ account_visibility: "private" })] as never[];
      }
      return [] as never[];
    });

    const response = await publicProfileResponse(request(), targetId);

    expect(response.status).toBe(404);
    expect(queryDB).toHaveBeenCalledTimes(1);
    expect(String(vi.mocked(queryDB).mock.calls[0]?.[0]))
      .toContain("e.status = 'accepted'");
  });

  it("does not reveal a profile when public display is disabled", async () => {
    vi.mocked(queryDB).mockImplementation(async (sql: string) => {
      if (sql.includes("FROM users u")) {
        return [profile({ show_profile: "false" })] as never[];
      }
      return [] as never[];
    });

    const response = await publicProfileResponse(request(), targetId);

    expect(response.status).toBe(404);
    expect(queryDB).toHaveBeenCalledTimes(1);
  });

  it("allows an accepted connection and respects hidden insight/thread settings", async () => {
    vi.mocked(queryDB).mockImplementation(async (sql: string) => {
      if (sql.includes("FROM users u")) {
        return [profile({
          account_visibility: "connections",
          is_connected: true,
          show_insights: "false",
        })] as never[];
      }
      return [] as never[];
    });

    const response = await publicProfileResponse(request(), targetId);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      showThreads: true,
      stats: null,
    });
    expect(queryDB).toHaveBeenCalledTimes(1);
  });

  it("does not query or expose threads when the profile hides them", async () => {
    vi.mocked(queryDB).mockImplementation(async (sql: string) => {
      if (sql.includes("FROM users u")) {
        return [profile({
          account_visibility: "public",
          show_threads: "false",
        })] as never[];
      }
      if (sql.includes("GROUP BY LOWER(BTRIM(mood))")) {
        return [{ mood: "reflective", count: "2" }] as never[];
      }
      if (sql.includes("GROUP BY LOWER(BTRIM(tags_table.tag))")) {
        return [{ tag: "learning", count: "4" }] as never[];
      }
      if (sql.includes("COUNT(*)::int AS count")) return [{ count: "3" }] as never[];
      return [] as never[];
    });

    const response = await publicProfileResponse(request(), targetId);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      showThreads: false,
      stats: {
        totalSynthesis: null,
        communityViews: null,
        recentSynthesis: [],
      },
    });
    expect(
      vi.mocked(queryDB).mock.calls.some(([sql]) =>
        String(sql).includes("FROM threads")
      ),
    ).toBe(false);
  });

  it("rejects unauthenticated and malformed profile requests", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);
    expect((await publicProfileResponse(request(), targetId)).status).toBe(401);

    vi.mocked(getSessionUser).mockResolvedValue(viewerId);
    expect((await publicProfileResponse(request(), "not-a-uuid")).status).toBe(400);
    expect(queryDB).not.toHaveBeenCalled();
  });
});
