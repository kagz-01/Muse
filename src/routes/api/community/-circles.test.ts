import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PoolClient } from "pg";
import { getSessionUser, isDemoUser } from "../../../server/auth";
import { queryDB, withTransaction } from "../../../server/db";
import {
  getCommunityCirclesResponse,
  postCommunityCircleResponse,
} from "./circles";

vi.mock("../../../server/auth", () => ({
  getSessionUser: vi.fn(),
  isDemoUser: vi.fn(),
}));

vi.mock("../../../server/db", () => ({
  queryDB: vi.fn(),
  withTransaction: vi.fn(),
}));

describe("community circles API", () => {
  beforeEach(() => {
    vi.mocked(getSessionUser).mockReset();
    vi.mocked(isDemoUser).mockReset();
    vi.mocked(queryDB).mockReset();
    vi.mocked(withTransaction).mockReset();
    vi.mocked(getSessionUser).mockResolvedValue("user-1");
    vi.mocked(isDemoUser).mockReturnValue(false);
    vi.mocked(queryDB).mockResolvedValue([]);
  });

  it("returns Fresh-compatible demo circles without querying the database", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");
    vi.mocked(isDemoUser).mockReturnValue(true);

    const response = await getCommunityCirclesResponse(
      new Request("https://muse.test/api/community/circles"),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.circles).toHaveLength(2);
    expect(body.circles[0]).toMatchObject({
      id: "demo-c1",
      name: "Deep Work Collective",
      memberCount: 14,
    });
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("requires a session to list circles", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);

    const response = await getCommunityCirclesResponse(
      new Request("https://muse.test/api/community/circles"),
    );

    expect(response.status).toBe(401);
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("blocks demo circle creation and rejects incomplete requests", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");
    vi.mocked(isDemoUser).mockReturnValue(true);
    const demoResponse = await postCommunityCircleResponse(
      new Request("https://muse.test/api/community/circles", {
        method: "POST",
        body: JSON.stringify({ name: "Test", description: "Test", theme: "Test" }),
      }),
    );
    expect(demoResponse.status).toBe(403);

    vi.mocked(isDemoUser).mockReturnValue(false);
    const invalidResponse = await postCommunityCircleResponse(
      new Request("https://muse.test/api/community/circles", {
        method: "POST",
        body: JSON.stringify({ name: "No description" }),
      }),
    );
    expect(invalidResponse.status).toBe(400);
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it("creates a circle and founder membership in one transaction", async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: "circle-1" }] })
      .mockResolvedValueOnce({ rows: [] });
    const client = { query } as unknown as PoolClient;
    vi.mocked(withTransaction).mockImplementation(async (operation) =>
      operation(client)
    );

    const response = await postCommunityCircleResponse(
      new Request("https://muse.test/api/community/circles", {
        method: "POST",
        body: JSON.stringify({
          name: "  Thinking Together  ",
          description: "  Shared reflection  ",
          theme: "  Reflection  ",
        }),
      }),
    );

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      success: true,
      circleId: "circle-1",
    });
    expect(withTransaction).toHaveBeenCalledOnce();
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[0]?.[0]).toContain("to_jsonb($4::text)");
    expect(query.mock.calls[0]?.[1]).toEqual([
      "Thinking Together",
      "Shared reflection",
      "Reflection",
      "Circle founded.",
      "user-1",
    ]);
    expect(query.mock.calls[1]?.[1]).toEqual(["circle-1", "user-1"]);
  });
});
