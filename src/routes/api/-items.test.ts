import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { queryDB } from "../../server/db";
import { postItemResponse } from "./items";

vi.mock("../../server/auth", () => ({
  getSessionUser: vi.fn(),
  isDemoUser: vi.fn((userId: string | null) => userId === "__demo__"),
}));
vi.mock("../../server/db", () => ({
  queryDB: vi.fn(),
}));

describe("room item creation API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSessionUser).mockResolvedValue("user-1");
    vi.mocked(isDemoUser).mockReturnValue(false);
    vi.mocked(queryDB).mockResolvedValue([]);
  });

  it("creates an item after confirming room ownership or collaboration", async () => {
    vi.mocked(queryDB)
      .mockResolvedValueOnce([{ id: "room-1" }] as never)
      .mockResolvedValueOnce([{
        id: "item-1",
        room_id: "room-1",
        user_id: "user-1",
        title: "A useful signal",
        source_url: "https://example.test/article",
        note: null,
        is_public: false,
        stored_content: null,
        data_provenance: { platform: "Web" },
      }] as never);

    const response = await postItemResponse(
      new Request("https://muse.test/api/items", {
        method: "POST",
        body: JSON.stringify({
          roomId: "room-1",
          title: "  A useful signal  ",
          sourceUrl: "https://example.test/article",
        }),
      }),
    );

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      item: {
        id: "item-1",
        roomId: "room-1",
        title: "A useful signal",
      },
    });
    expect(queryDB).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("SELECT r.id FROM rooms r"),
      "room-1",
      "user-1",
    );
    expect(queryDB).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("INSERT INTO items"),
      "room-1",
      "user-1",
      "A useful signal",
      "https://example.test/article",
      null,
      false,
      null,
      expect.stringContaining('"platform":"Web"'),
    );
  });

  it("does not insert an item when the caller lacks room access", async () => {
    const response = await postItemResponse(
      new Request("https://muse.test/api/items", {
        method: "POST",
        body: JSON.stringify({
          roomId: "room-1",
          title: "A useful signal",
        }),
      }),
    );

    expect(response.status).toBe(403);
    expect(queryDB).toHaveBeenCalledTimes(1);
  });
});
