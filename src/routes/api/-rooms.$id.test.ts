import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { queryDB, withTransaction } from "../../server/db";
import { DEMO_ROOMS } from "../../server/rooms";
import {
  deleteRoomResponse,
  getRoomResponse,
  putRoomResponse,
} from "./rooms.$id";

vi.mock("../../server/auth", () => ({
  getSessionUser: vi.fn(),
  isDemoUser: vi.fn(),
}));
vi.mock("../../server/db", () => ({
  queryDB: vi.fn(),
  withTransaction: vi.fn(),
}));

const transactionQuery = vi.fn();

describe("room detail API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSessionUser).mockResolvedValue("user-1");
    vi.mocked(isDemoUser).mockReturnValue(false);
    vi.mocked(queryDB).mockResolvedValue([]);
    transactionQuery.mockReset().mockResolvedValue({ rows: [], rowCount: 0 });
    vi.mocked(withTransaction).mockReset().mockImplementation(
      async (operation) =>
        await operation({ query: transactionQuery } as never),
    );
  });

  it("requires a session to load a room", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);

    const response = await getRoomResponse(
      new Request("https://muse.test/api/rooms/room-1"),
      "room-1",
    );

    expect(response.status).toBe(401);
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("loads demo room details without a database query", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");
    vi.mocked(isDemoUser).mockReturnValue(true);

    const response = await getRoomResponse(
      new Request("https://muse.test/api/rooms/demo-r1"),
      DEMO_ROOMS[0]!.id,
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(DEMO_ROOMS[0]);
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("maps registered room details and limits the query to accessible rooms", async () => {
    vi.mocked(queryDB).mockResolvedValue([{
      id: "room-1",
      title: "Shared room",
      item_count: 2,
    }]);

    const response = await getRoomResponse(
      new Request("https://muse.test/api/rooms/room-1"),
      "room-1",
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      id: "room-1",
      name: "Shared room",
      count: 2,
    });
    expect(queryDB).toHaveBeenCalledWith(
      expect.stringContaining("rc.user_id = $2"),
      "room-1",
      "user-1",
    );
  });

  it("rejects empty room updates without issuing a database query", async () => {
    const response = await putRoomResponse(
      new Request("https://muse.test/api/rooms/room-1", {
        method: "PUT",
        body: JSON.stringify({ unknownField: "ignored" }),
      }),
      "room-1",
    );

    expect(response.status).toBe(400);
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("updates only validated room fields for the authenticated owner", async () => {
    vi.mocked(queryDB).mockResolvedValue([{
      id: "room-1",
      title: "Room",
      description: "Updated",
      is_public: true,
      item_count: 0,
    }]);

    const response = await putRoomResponse(
      new Request("https://muse.test/api/rooms/room-1", {
        method: "PUT",
        body: JSON.stringify({
          description: "Updated",
          isPublic: true,
          unknownField: "ignored",
        }),
      }),
      "room-1",
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      room: {
        id: "room-1",
        description: "Updated",
        isPublic: true,
      },
    });
    expect(queryDB).toHaveBeenCalledWith(
      expect.stringContaining("description = $1, is_public = $2"),
      "Updated",
      true,
      "room-1",
      "user-1",
    );
  });

  it("blocks demo room deletion without opening a transaction", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");
    vi.mocked(isDemoUser).mockReturnValue(true);

    const response = await deleteRoomResponse(
      new Request("https://muse.test/api/rooms/room-1", { method: "DELETE" }),
      "room-1",
    );

    expect(response.status).toBe(403);
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it("returns not found when the room is not owned by the caller", async () => {
    const response = await deleteRoomResponse(
      new Request("https://muse.test/api/rooms/room-1", { method: "DELETE" }),
      "room-1",
    );

    expect(response.status).toBe(404);
    expect(transactionQuery).toHaveBeenCalledOnce();
    expect(transactionQuery).toHaveBeenCalledWith(
      expect.stringContaining("FOR UPDATE"),
      ["room-1", "user-1"],
    );
  });

  it("deletes owned room content in a transaction", async () => {
    transactionQuery
      .mockResolvedValueOnce({ rows: [{ id: "room-1" }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 });

    const response = await deleteRoomResponse(
      new Request("https://muse.test/api/rooms/room-1", { method: "DELETE" }),
      "room-1",
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true });
    expect(withTransaction).toHaveBeenCalledOnce();
    expect(transactionQuery).toHaveBeenCalledTimes(4);
    expect(transactionQuery).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("DELETE FROM journal_entries"),
      ["user-1", "room-1"],
    );
    expect(transactionQuery).toHaveBeenNthCalledWith(
      4,
      expect.stringContaining("DELETE FROM rooms"),
      ["room-1", "user-1"],
    );
  });
});
