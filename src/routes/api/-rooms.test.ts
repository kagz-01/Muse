import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { queryDB } from "../../server/db";
import { DEMO_ROOMS } from "../../server/rooms";
import { getRoomsResponse, postRoomsResponse } from "./rooms";

vi.mock("../../server/auth", () => ({
  getSessionUser: vi.fn(),
  isDemoUser: vi.fn(),
}));
vi.mock("../../server/db", () => ({
  queryDB: vi.fn(),
}));

describe("rooms API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSessionUser).mockResolvedValue("user-1");
    vi.mocked(isDemoUser).mockReturnValue(false);
    vi.mocked(queryDB).mockResolvedValue([]);
  });

  it("returns unauthorized when listing rooms without a session", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);

    const response = await getRoomsResponse(
      new Request("https://muse.test/api/rooms"),
    );

    expect(response.status).toBe(401);
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("returns demo rooms without querying the database", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");
    vi.mocked(isDemoUser).mockReturnValue(true);

    const response = await getRoomsResponse(
      new Request("https://muse.test/api/rooms"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(DEMO_ROOMS);
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("maps registered room rows into the shared room response", async () => {
    vi.mocked(queryDB).mockResolvedValue([{
      id: "room-1",
      title: "Thinking",
      item_count: 3,
      updated_at: "2026-01-01T00:00:00.000Z",
    }]);

    const response = await getRoomsResponse(
      new Request("https://muse.test/api/rooms"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject([{
      id: "room-1",
      name: "Thinking",
      count: 3,
    }]);
    expect(queryDB).toHaveBeenCalledWith(
      expect.stringContaining("LEFT JOIN room_collaborators"),
      "user-1",
    );
  });

  it("blocks demo room creation before reading the request body", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");
    vi.mocked(isDemoUser).mockReturnValue(true);

    const response = await postRoomsResponse(
      new Request("https://muse.test/api/rooms", {
        method: "POST",
        body: "not-json",
      }),
    );

    expect(response.status).toBe(403);
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("rejects an invalid room name without inserting a room", async () => {
    const response = await postRoomsResponse(
      new Request("https://muse.test/api/rooms", {
        method: "POST",
        body: JSON.stringify({ name: " " }),
      }),
    );

    expect(response.status).toBe(400);
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("creates a registered room using the Fresh-compatible response shape", async () => {
    vi.mocked(queryDB).mockResolvedValue([{
      id: "room-1",
      title: "New Room",
      item_count: 0,
    }]);

    const response = await postRoomsResponse(
      new Request("https://muse.test/api/rooms", {
        method: "POST",
        body: JSON.stringify({ name: "  New Room  " }),
      }),
    );

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      room: {
        id: "room-1",
        name: "New Room",
      },
    });
    expect(queryDB).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO rooms"),
      "user-1",
      "New Room",
      "",
      null,
      null,
      "medium",
      null,
      "indigo",
      null,
      null,
      false,
      [],
      true,
      [],
      { views: 0, wovenCount: 0 },
      null,
      false,
    );
  });
});
