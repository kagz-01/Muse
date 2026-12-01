import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { queryDB } from "../../server/db";
import { getMirrorResponse } from "./mirror";

vi.mock("../../server/auth", () => ({
  getSessionUser: vi.fn(),
  isDemoUser: vi.fn((userId: string | null) => userId === "__demo__"),
}));
vi.mock("../../server/db", () => ({
  queryDB: vi.fn(),
}));

function request(): Request {
  return new Request("https://muse.test/api/mirror");
}

describe("mirror API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requires a session", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);

    const response = await getMirrorResponse(request());

    expect(response.status).toBe(401);
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("returns Fresh-compatible demo response fields without querying the database", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");

    const response = await getMirrorResponse(request());

    expect(await response.json()).toMatchObject({
      stats: { views: 1250, follows: 156 },
      followerCount: 156,
      followingCount: 89,
      isLoading: false,
      error: null,
      activity: [],
    });
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("returns recent registered-user journal and thread activity", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("user-1");
    vi.mocked(isDemoUser).mockReturnValue(false);
    vi.mocked(queryDB)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        resonance_metrics: { views: 4 },
        dialogue_layers: ["layer-1"],
        is_favorited: false,
        updated_at: "2026-03-02T12:00:00.000Z",
        title: "A thread",
      }])
      .mockResolvedValueOnce([{
        id: "journal-1",
        is_favorited: true,
        created_at: "2026-03-01T12:00:00.000Z",
        updated_at: "2026-03-01T12:00:00.000Z",
        raw_thought: "A recent reflection",
      }])
      .mockResolvedValueOnce([{ count: "2" }])
      .mockResolvedValueOnce([{ id: "connection-1" }]);

    const response = await getMirrorResponse(request());

    expect(await response.json()).toMatchObject({
      stats: {
        views: 7,
        likes: 1,
        comments: 1,
        collaborations: 1,
        follows: 1,
        circleJoins: 2,
      },
      activity: [
        { id: "mirror-thread-A thread", target: "A thread" },
        {
          id: "mirror-journal-journal-1",
          target: "A recent reflection",
        },
      ],
      followerCount: 1,
      followingCount: 1,
      isLoading: false,
      error: null,
    });
  });
});
