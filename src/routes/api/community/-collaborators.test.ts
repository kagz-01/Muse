import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser, isDemoUser } from "../../../server/auth";
import { queryDB } from "../../../server/db";
import { completeWithGroq } from "../../../server/groq";
import { getCommunityCollaboratorsResponse } from "./collaborators";

vi.mock("../../../server/auth", () => ({
  getSessionUser: vi.fn(),
  isDemoUser: vi.fn(),
}));

vi.mock("../../../server/db", () => ({
  queryDB: vi.fn(),
}));

vi.mock("../../../server/groq", () => ({
  completeWithGroq: vi.fn(),
}));

describe("community collaborators API", () => {
  beforeEach(() => {
    vi.mocked(getSessionUser).mockReset();
    vi.mocked(isDemoUser).mockReset();
    vi.mocked(queryDB).mockReset();
    vi.mocked(completeWithGroq).mockReset();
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
    vi.mocked(queryDB).mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        id: "user-2",
        username: "public-member",
        avatar_url: "https://example.test/avatar.png",
      }])
      .mockResolvedValueOnce([]);

    const response = await getCommunityCollaboratorsResponse(
      new Request("https://muse.test/api/community/collaborators"),
    );

    expect(response.status).toBe(200);
    expect(queryDB).toHaveBeenCalledTimes(3);
    expect(vi.mocked(queryDB).mock.calls[1]?.[0]).toContain(
      "u.preferences->'privacySecurity'->>'accountVisibility' = 'public'",
    );
    expect(vi.mocked(queryDB).mock.calls[1]?.[0]).toContain("e.status = 'accepted'");
    expect(vi.mocked(queryDB).mock.calls[1]?.[1]).toBe("user-1");
    expect(vi.mocked(queryDB).mock.calls[2]?.[0]).toContain(
      "user_id = ANY($1::uuid[]) AND is_public = true",
    );
    await expect(response.json()).resolves.toMatchObject({
      collaborators: [{
        id: "user-2",
        name: "public-member",
        avatar: "https://example.test/avatar.png",
      }],
    });
  });

  it("derives registered-user match details from public item overlap", async () => {
    vi.mocked(queryDB).mockResolvedValueOnce([
      { title: "Attention patterns", note: "Explore attention" },
    ]).mockResolvedValueOnce([{
      id: "user-2",
      username: "public-member",
      avatar_url: null,
    }]).mockResolvedValueOnce([{
      user_id: "user-2",
      title: "Attention",
      note: "Attention shapes our work.",
    }]);
    vi.mocked(completeWithGroq).mockResolvedValueOnce(JSON.stringify({
      auraColor: "#34d399",
      intelligenceProfile: "Socratic Observer",
      bio: "They trace how attention shapes the choices we make.",
    })).mockResolvedValueOnce(
      "You both explore how attention shapes daily work.",
    );

    const response = await getCommunityCollaboratorsResponse(
      new Request("https://muse.test/api/community/collaborators"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      collaborators: [{
        id: "user-2",
        role: "Socratic Observer",
        bio: "They trace how attention shapes the choices we make.",
        sharedThemes: ["Attention"],
        aura: "#34d399",
        matchPercentage: 55,
        matchReason: "You both explore how attention shapes daily work.",
      }],
    });
    expect(completeWithGroq).toHaveBeenCalledTimes(2);
  });

  it("uses a neutral base match without public data rather than fabricating a score", async () => {
    vi.mocked(queryDB).mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        id: "user-2",
        username: "public-member",
        avatar_url: null,
      }])
      .mockResolvedValueOnce([]);

    const response = await getCommunityCollaboratorsResponse(
      new Request("https://muse.test/api/community/collaborators"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      collaborators: [{
        matchPercentage: 50,
        sharedThemes: ["Exploration"],
        role: "Wanderer",
        bio: "Exploring the void, waiting to leave a mark.",
      }],
    });
    expect(completeWithGroq).not.toHaveBeenCalled();
  });
});
