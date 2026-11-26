import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser, isDemoUser } from "../../../server/auth";
import { queryDB } from "../../../server/db";
import { getCommunityCollaboratorsResponse } from "./collaborators";

vi.mock("../../../server/auth", () => ({
  getSessionUser: vi.fn(),
  isDemoUser: vi.fn(),
}));

vi.mock("../../../server/db", () => ({
  queryDB: vi.fn(),
}));

describe("community collaborators API", () => {
  beforeEach(() => {
    vi.mocked(getSessionUser).mockReset();
    vi.mocked(isDemoUser).mockReset();
    vi.mocked(queryDB).mockReset();
    vi.mocked(getSessionUser).mockResolvedValue("user-1");
    vi.mocked(isDemoUser).mockReturnValue(false);
    vi.mocked(queryDB).mockResolvedValue([]);
  });

  it("returns Fresh-compatible demo collaborators without querying the database", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");
    vi.mocked(isDemoUser).mockReturnValue(true);

    const response = await getCommunityCollaboratorsResponse(
      new Request("https://muse.test/api/community/collaborators"),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.collaborators).toHaveLength(3);
    expect(body.collaborators[0]).toMatchObject({
      id: "demo-col1",
      name: "Amara Osei",
      matchPercentage: 94,
    });
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("requires a session to list collaborators", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);

    const response = await getCommunityCollaboratorsResponse(
      new Request("https://muse.test/api/community/collaborators"),
    );

    expect(response.status).toBe(401);
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("only returns public profiles or accepted connections", async () => {
    vi.mocked(queryDB).mockResolvedValue([{
      id: "user-2",
      username: "public-member",
      avatar_url: "https://example.test/avatar.png",
    }]);

    const response = await getCommunityCollaboratorsResponse(
      new Request("https://muse.test/api/community/collaborators"),
    );

    expect(response.status).toBe(200);
    expect(queryDB).toHaveBeenCalledOnce();
    expect(vi.mocked(queryDB).mock.calls[0]?.[0]).toContain(
      "u.preferences->'privacySecurity'->>'accountVisibility' = 'public'",
    );
    expect(vi.mocked(queryDB).mock.calls[0]?.[0]).toContain("e.status = 'accepted'");
    expect(vi.mocked(queryDB).mock.calls[0]?.[1]).toBe("user-1");
    await expect(response.json()).resolves.toMatchObject({
      collaborators: [{
        id: "user-2",
        name: "public-member",
        avatar: "https://example.test/avatar.png",
      }],
    });
  });
});
