import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser } from "../../../server/auth";
import { executeDB, queryDB } from "../../../server/db";
import { getSocialResponse, postSocialResponse } from "./social";

vi.mock("../../../server/auth", () => ({
  getSessionUser: vi.fn(),
  isDemoUser: (userId: string | null) => userId === "__demo__",
}));
vi.mock("../../../server/db", () => ({
  executeDB: vi.fn(),
  queryDB: vi.fn(),
}));

describe("social API", () => {
  beforeEach(() => {
    vi.mocked(getSessionUser).mockReset();
    vi.mocked(executeDB).mockReset();
    vi.mocked(queryDB).mockReset();
    vi.mocked(getSessionUser).mockResolvedValue("user-1");
  });

  it("returns partner identity and streak fields for accepted entanglements", async () => {
    vi.mocked(queryDB).mockResolvedValue([
      {
        partner_id: "partner-1",
        partner_name: "Muse",
        partner_handle: "muse",
        partner_streak: 8,
      },
    ]);

    const response = await getSocialResponse(
      new Request("https://muse.test/api/user/social?action=entanglements"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      entanglements: [{
        partner_id: "partner-1",
        partner_name: "Muse",
        partner_handle: "muse",
        partner_streak: 8,
      }],
    });
    expect(queryDB).toHaveBeenCalledWith(
      expect.stringContaining("ua.current_streak"),
      "user-1",
    );
  });

  it("returns inbound pending streak requests", async () => {
    vi.mocked(queryDB).mockResolvedValue([
      {
        id: "request-1",
        requester_id: "user-2",
        name: "Muse",
        username: "muse",
        request_message: "I resonated with your systems reflection.",
      },
    ]);

    const response = await getSocialResponse(
      new Request("https://muse.test/api/user/social?action=requests"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      requests: [{
        id: "request-1",
        requester_id: "user-2",
        name: "Muse",
        username: "muse",
        request_message: "I resonated with your systems reflection.",
      }],
    });
    expect(queryDB).toHaveBeenCalledWith(
      expect.stringContaining("e.addressee_id = $1 AND e.status = 'pending'"),
      "user-1",
    );
    expect(queryDB).toHaveBeenCalledWith(
      expect.stringContaining("e.request_message"),
      "user-1",
    );
  });

  it("returns a partner's public sparks with the current user's reaction", async () => {
    vi.mocked(queryDB).mockImplementation(async (sql: string) =>
      sql.includes("FROM entanglements")
        ? [{ id: "entanglement-1" }]
        : [{
          id: "item-1",
          content: "A public thought",
          type: "network",
          created_at: "2026-01-02T03:04:05.000Z",
          my_reaction: "🔥",
        }]
    );

    const response = await getSocialResponse(
      new Request(
        "https://muse.test/api/user/social?action=partner_sparks&partnerId=partner-1",
      ),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      sparks: [{
        id: "item-1",
        content: "A public thought",
        type: "network",
        created_at: "2026-01-02T03:04:05.000Z",
        my_reaction: "🔥",
      }],
    });
    expect(queryDB).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("sr.user_id = $2"),
      "partner-1",
      "user-1",
    );
    expect(queryDB).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("i.shared_with_user_id = $2"),
      "partner-1",
      "user-1",
    );
  });

  it("allows an accepted recipient to react to a partner-only spark", async () => {
    vi.mocked(queryDB).mockResolvedValue([{ id: "item-1" }]);

    const response = await postSocialResponse(
      new Request("https://muse.test/api/user/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "react",
          itemId: "item-1",
          emoji: "🔥",
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(queryDB).toHaveBeenCalledWith(
      expect.stringContaining("i.shared_with_user_id = $2"),
      "item-1",
      "user-1",
    );
    expect(queryDB).toHaveBeenCalledWith(
      expect.stringContaining("e.status = 'accepted'"),
      "item-1",
      "user-1",
    );
    expect(executeDB).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO spark_reactions"),
      "item-1",
      "user-1",
      "🔥",
    );
  });

  it("accepts an inbound streak request for the current user", async () => {
    const response = await postSocialResponse(
      new Request("https://muse.test/api/user/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "respond_request",
          requestId: "request-1",
          accept: true,
        }),
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      success: true,
      status: "accepted",
    });
    expect(executeDB).toHaveBeenCalledWith(
      expect.stringContaining("WHERE id = $2 AND addressee_id = $3"),
      "accepted",
      "request-1",
      "user-1",
    );
  });

  it("sends a connection request with its recipient-visible citation", async () => {
    const response = await postSocialResponse(
      new Request("https://muse.test/api/user/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_request",
          addresseeId: "user-2",
          message: "I resonated with your systems reflection.",
        }),
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true });
    expect(executeDB).toHaveBeenCalledWith(
      expect.stringContaining("request_message"),
      "user-1",
      "user-2",
      "I resonated with your systems reflection.",
    );
  });

  it("rejects blank and oversized connection request citations", async () => {
    const blank = await postSocialResponse(
      new Request("https://muse.test/api/user/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_request",
          addresseeId: "user-2",
          message: "   ",
        }),
      }),
    );
    const oversized = await postSocialResponse(
      new Request("https://muse.test/api/user/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_request",
          addresseeId: "user-2",
          message: "x".repeat(2_001),
        }),
      }),
    );

    expect(blank.status).toBe(400);
    expect(oversized.status).toBe(400);
    expect(executeDB).not.toHaveBeenCalled();
  });

  it("blocks comments on items the user cannot access", async () => {
    vi.mocked(queryDB).mockResolvedValue([]);

    const response = await postSocialResponse(
      new Request("https://muse.test/api/user/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "comment",
          itemId: "item-1",
          content: "A comment",
        }),
      }),
    );

    expect(response.status).toBe(403);
    expect(queryDB).toHaveBeenCalledWith(
      expect.stringContaining("room_collaborators"),
      "item-1",
      "user-1",
    );
    expect(executeDB).not.toHaveBeenCalled();
  });

  it("allows collaborators to comment on room items", async () => {
    vi.mocked(queryDB).mockResolvedValue([{ id: "item-1" }]);

    const response = await postSocialResponse(
      new Request("https://muse.test/api/user/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "comment",
          itemId: "item-1",
          content: "  A useful connection  ",
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(executeDB).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO spark_comments"),
      "item-1",
      "user-1",
      "A useful connection",
    );
  });

  it("keeps social mutations disabled for demo sessions", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");

    const response = await postSocialResponse(
      new Request("https://muse.test/api/user/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send_request", addresseeId: "user-2" }),
      }),
    );

    expect(response.status).toBe(403);
    expect(executeDB).not.toHaveBeenCalled();
  });
});
