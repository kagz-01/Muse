import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { queryDB, withTransaction } from "../../server/db";
import { deleteThreadResponse, getThreadResponse } from "./threads.$id";

vi.mock("../../server/auth", () => ({
  getSessionUser: vi.fn(),
  isDemoUser: vi.fn((userId: string | null) => userId === "__demo__"),
}));
vi.mock("../../server/db", () => ({
  queryDB: vi.fn(),
  withTransaction: vi.fn(),
}));

describe("thread detail API", () => {
  beforeEach(() => {
    vi.mocked(getSessionUser).mockReset().mockResolvedValue("collaborator-1");
    vi.mocked(isDemoUser).mockReset().mockReturnValue(false);
    vi.mocked(queryDB).mockReset();
    vi.mocked(withTransaction).mockReset();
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

  it("returns not found for demo thread details without querying the database", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");
    vi.mocked(isDemoUser).mockReturnValue(true);

    const response = await getThreadResponse(
      new Request("https://muse.test/api/threads/thread-1"),
      "thread-1",
    );

    expect(response.status).toBe(404);
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("deletes a thread and its linked journal entries in one transaction", async () => {
    const transactionQuery = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: "thread-1" }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 });
    vi.mocked(withTransaction).mockImplementation(async (operation) =>
      await operation({ query: transactionQuery } as never)
    );

    const response = await deleteThreadResponse(
      new Request("https://muse.test/api/threads/thread-1", {
        method: "DELETE",
      }),
      "thread-1",
    );

    expect(response.status).toBe(200);
    expect(withTransaction).toHaveBeenCalledOnce();
    expect(transactionQuery).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("FOR UPDATE OF t"),
      ["thread-1", "collaborator-1"],
    );
    expect(transactionQuery).toHaveBeenNthCalledWith(
      2,
      "DELETE FROM journal_entries WHERE thread_id = $1",
      ["thread-1"],
    );
    expect(transactionQuery).toHaveBeenNthCalledWith(
      3,
      "DELETE FROM threads WHERE id = $1",
      ["thread-1"],
    );
  });

  it("reports a failed transactional thread deletion", async () => {
    const transactionQuery = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: "thread-1" }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockRejectedValueOnce(new Error("database unavailable"));
    vi.mocked(withTransaction).mockImplementation(async (operation) =>
      await operation({ query: transactionQuery } as never)
    );

    const response = await deleteThreadResponse(
      new Request("https://muse.test/api/threads/thread-1", {
        method: "DELETE",
      }),
      "thread-1",
    );

    expect(response.status).toBe(500);
    expect(transactionQuery).toHaveBeenCalledTimes(3);
    expect(withTransaction).toHaveBeenCalledOnce();
  });
});
