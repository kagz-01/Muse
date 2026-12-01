import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser, isDemoUser } from "../../../server/auth";
import { queryDB } from "../../../server/db";
import { getCommunityStreamResponse } from "./stream";

vi.mock("../../../server/auth", () => ({
  getSessionUser: vi.fn(),
  isDemoUser: vi.fn(),
}));

vi.mock("../../../server/db", () => ({
  queryDB: vi.fn(),
}));

describe("community stream API", () => {
  beforeEach(() => {
    vi.mocked(getSessionUser).mockReset();
    vi.mocked(isDemoUser).mockReset();
    vi.mocked(queryDB).mockReset();
    vi.mocked(getSessionUser).mockResolvedValue("user-1");
    vi.mocked(isDemoUser).mockReturnValue(false);
    vi.mocked(queryDB).mockResolvedValue([]);
  });

  it("returns Fresh-compatible demo thoughts without querying the database", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");
    vi.mocked(isDemoUser).mockReturnValue(true);

    const response = await getCommunityStreamResponse(
      new Request("https://muse.test/api/community/stream"),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.stream).toHaveLength(3);
    expect(body.stream[0]).toMatchObject({
      id: "demo-s1",
      author: { name: "Amara Osei" },
      alignCount: 47,
      viewCount: 0,
    });
    expect(body).toMatchObject({
      totalCount: 3,
      totalViews: 0,
    });
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("requires a session to list the community stream", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);

    const response = await getCommunityStreamResponse(
      new Request("https://muse.test/api/community/stream"),
    );

    expect(response.status).toBe(401);
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("limits registered-user stream entries by account visibility and accepted connections", async () => {
    vi.mocked(queryDB).mockResolvedValue([{
      id: "entry-1",
      content: "Public thought",
      tags: ["reflection"],
      mood: "reflective",
      is_synthesis: true,
      is_favorited: true,
      timestamp: new Date("2025-01-08T00:00:00.000Z"),
      author_name: "Muse Member",
      author_avatar: "https://example.test/avatar.png",
      total_count: "1",
      week_count: "1",
    }]);

    const response = await getCommunityStreamResponse(
      new Request("https://muse.test/api/community/stream"),
    );

    expect(response.status).toBe(200);
    expect(queryDB).toHaveBeenCalledOnce();
    const streamQuery = String(vi.mocked(queryDB).mock.calls[0]?.[0]);
    expect(streamQuery).toMatch(
      /COALESCE\(\s*u\.preferences->'privacySecurity'->>'accountVisibility',\s*'public'\s*\)\s*=\s*'public'/,
    );
    expect(streamQuery).toContain("e.status = 'accepted'");
    expect(streamQuery).toContain("j.is_archived = false");
    expect(vi.mocked(queryDB).mock.calls[0]?.[1]).toBe("user-1");
    await expect(response.json()).resolves.toMatchObject({
      totalCount: 1,
      weekCount: 1,
      totalViews: 0,
      stream: [{
        id: "entry-1",
        author: { name: "Muse Member", avatar: "https://example.test/avatar.png" },
        isSynthesis: true,
        isFavorited: true,
        viewCount: 0,
      }],
    });
  });

  it("reports zero totals for an empty registered-user stream", async () => {
    const response = await getCommunityStreamResponse(
      new Request("https://muse.test/api/community/stream"),
    );

    await expect(response.json()).resolves.toMatchObject({
      stream: [],
      totalCount: 0,
      weekCount: 0,
      totalViews: 0,
    });
  });
});
