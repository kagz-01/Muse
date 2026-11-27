import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser } from "../../server/auth";
import { queryDB } from "../../server/db";
import { getThreadResponse } from "./threads.$id";

vi.mock("../../server/auth", () => ({
  getSessionUser: vi.fn(),
}));
vi.mock("../../server/db", () => ({
  queryDB: vi.fn(),
}));

describe("thread detail API", () => {
  beforeEach(() => {
    vi.mocked(getSessionUser).mockReset().mockResolvedValue("collaborator-1");
    vi.mocked(queryDB).mockReset();
  });

  it("allows room collaborators to load threads listed for their shared room", async () => {
    vi.mocked(queryDB).mockResolvedValueOnce([{
      id: "thread-1",
      room_id: "room-1",
      user_id: "owner-1",
      title: "Shared thread",
      artifact_ids: [],
    }]);

    const response = await getThreadResponse(
      new Request("https://muse.test/api/threads/thread-1"),
      "thread-1",
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      id: "thread-1",
      roomId: "room-1",
      title: "Shared thread",
    });
    expect(vi.mocked(queryDB).mock.calls[0]?.[0]).toContain(
      "rc.user_id = $2",
    );
    expect(vi.mocked(queryDB).mock.calls[0]?.slice(1)).toEqual([
      "thread-1",
      "collaborator-1",
    ]);
  });
});
