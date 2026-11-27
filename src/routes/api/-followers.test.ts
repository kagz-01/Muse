import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { executeDB, queryDB } from "../../server/db";
import { getFollowersResponse } from "./followers";
import { postFollowResponse } from "./followers.follow";
import { getFollowStatusResponse } from "./followers.status";
import { postUnfollowResponse } from "./followers.unfollow";

vi.mock("../../server/auth", () => ({
  getSessionUser: vi.fn(),
  isDemoUser: vi.fn(),
}));
vi.mock("../../server/db", () => ({
  executeDB: vi.fn(),
  queryDB: vi.fn(),
}));

function request(
  url: string,
  method = "GET",
  body?: unknown,
): Request {
  return new Request(url, {
    method,
    ...(body === undefined
      ? {}
      : {
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
  });
}

describe("follower APIs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSessionUser).mockResolvedValue("user-1");
    vi.mocked(isDemoUser).mockReturnValue(false);
    vi.mocked(queryDB).mockResolvedValue([]);
    vi.mocked(executeDB).mockResolvedValue({
      command: "INSERT",
      fields: [],
      oid: 0,
      rowCount: 1,
      rows: [],
    });
  });

  it("requires authentication to list followers", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);

    const response = await getFollowersResponse(
      request("https://muse.test/api/followers"),
    );

    expect(response.status).toBe(401);
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("returns empty demo lists and counts without querying the database", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");
    vi.mocked(isDemoUser).mockReturnValue(true);

    const response = await getFollowersResponse(
      request("https://muse.test/api/followers"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      followers: [],
      following: [],
      followerCount: 0,
      followingCount: 0,
    });
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("maps registered follower profiles and counts", async () => {
    vi.mocked(queryDB)
      .mockResolvedValueOnce([{
        id: "follower-1",
        username: "follower",
        name: "Follower",
        avatar_url: "https://muse.test/avatar.png",
        bio: "A public bio",
        resonance_score: 42,
      }] as never[])
      .mockResolvedValueOnce([{
        id: "following-1",
        username: "following",
        name: "Following",
        avatar_url: null,
        bio: null,
        resonance_score: 5,
      }] as never[]);

    const response = await getFollowersResponse(
      request("https://muse.test/api/followers"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      followers: [{
        id: "follower-1",
        username: "follower",
        name: "Follower",
        avatarUrl: "https://muse.test/avatar.png",
        bio: "A public bio",
        resonanceScore: 42,
      }],
      following: [{
        id: "following-1",
        username: "following",
        name: "Following",
        resonanceScore: 5,
      }],
      followerCount: 1,
      followingCount: 1,
    });
  });

  it("rejects self-follows before writing", async () => {
    const response = await postFollowResponse(
      request(
        "https://muse.test/api/followers/follow",
        "POST",
        { targetUserId: "user-1" },
      ),
    );

    expect(response.status).toBe(400);
    expect(executeDB).not.toHaveBeenCalled();
  });

  it("creates an idempotent follow for a registered user", async () => {
    const response = await postFollowResponse(
      request(
        "https://muse.test/api/followers/follow",
        "POST",
        { targetUserId: "target-1" },
      ),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      success: true,
      action: "followed",
    });
    expect(executeDB).toHaveBeenCalledWith(
      expect.stringContaining("ON CONFLICT DO NOTHING"),
      "user-1",
      "target-1",
    );
  });

  it("blocks demo follow mutations before database access", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");
    vi.mocked(isDemoUser).mockReturnValue(true);

    const response = await postFollowResponse(
      request(
        "https://muse.test/api/followers/follow",
        "POST",
        { targetUserId: "target-1" },
      ),
    );

    expect(response.status).toBe(403);
    expect(executeDB).not.toHaveBeenCalled();
  });

  it("uses the session identity for follow-status checks", async () => {
    vi.mocked(queryDB).mockResolvedValue([{ "?column?": 1 }] as never[]);

    const response = await getFollowStatusResponse(
      request(
        "https://muse.test/api/followers/status?userId=attacker&targetUserId=target-1",
      ),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ isFollowing: true });
    expect(queryDB).toHaveBeenCalledWith(
      expect.stringContaining("follower_id = $1 AND followee_id = $2"),
      "user-1",
      "target-1",
    );
  });

  it("returns false for demo follow status without querying the database", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");
    vi.mocked(isDemoUser).mockReturnValue(true);

    const response = await getFollowStatusResponse(
      request(
        "https://muse.test/api/followers/status?targetUserId=target-1",
      ),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ isFollowing: false });
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("deletes a follow relation for the authenticated user", async () => {
    const response = await postUnfollowResponse(
      request(
        "https://muse.test/api/followers/unfollow",
        "POST",
        { targetUserId: "target-1" },
      ),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      success: true,
      action: "unfollowed",
    });
    expect(executeDB).toHaveBeenCalledWith(
      "DELETE FROM follows WHERE follower_id = $1 AND followee_id = $2",
      "user-1",
      "target-1",
    );
  });
});
