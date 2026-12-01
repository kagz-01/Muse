import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { queryDB } from "../../server/db";
import { getCircleMembersResponse } from "./circles.$id.members";
import { getCircleMembershipResponse } from "./circles.$id.membership";

vi.mock("../../server/auth", () => ({
  getSessionUser: vi.fn(),
  isDemoUser: vi.fn(),
}));

vi.mock("../../server/db", () => ({
  queryDB: vi.fn(),
}));

const request = new Request("https://muse.test/api/circles/demo-c1");

describe("circle membership read APIs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSessionUser).mockResolvedValue("user-1");
    vi.mocked(isDemoUser).mockReturnValue(false);
    vi.mocked(queryDB).mockResolvedValue([]);
  });

  it("returns empty demo membership data without querying the database", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");
    vi.mocked(isDemoUser).mockReturnValue(true);

    const members = await getCircleMembersResponse(request, "demo-c1");
    const membership = await getCircleMembershipResponse(request, "demo-c1");

    expect(members.status).toBe(200);
    await expect(members.json()).resolves.toEqual([]);
    expect(membership.status).toBe(200);
    await expect(membership.json()).resolves.toEqual({
      isMember: false,
      role: null,
    });
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("requires a session before reading circle membership", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);

    const members = await getCircleMembersResponse(request, "circle-1");
    const membership = await getCircleMembershipResponse(request, "circle-1");

    expect(members.status).toBe(401);
    expect(membership.status).toBe(401);
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("returns registered member records and the caller's role", async () => {
    vi.mocked(queryDB)
      .mockResolvedValueOnce([{
        id: "member-1",
        username: "member",
        role: "founder",
      }] as never[])
      .mockResolvedValueOnce([{ role: "founder" }] as never[]);

    const members = await getCircleMembersResponse(request, "circle-1");
    const membership = await getCircleMembershipResponse(request, "circle-1");

    expect(members.status).toBe(200);
    await expect(members.json()).resolves.toEqual([{
      id: "member-1",
      username: "member",
      role: "founder",
    }]);
    expect(membership.status).toBe(200);
    await expect(membership.json()).resolves.toEqual({
      isMember: true,
      role: "founder",
    });
    expect(queryDB).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("WHERE cm.circle_id = $1"),
      "circle-1",
    );
    expect(queryDB).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("circle_id = $1 AND user_id = $2"),
      "circle-1",
      "user-1",
    );
  });
});
