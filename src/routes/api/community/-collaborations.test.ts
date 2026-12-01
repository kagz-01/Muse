import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser, isDemoUser } from "../../../server/auth";
import { queryDB } from "../../../server/db";
import { completeWithGroq } from "../../../server/groq";
import { getCommunityCollaborationsResponse } from "./collaborations";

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

describe("community collaborations API", () => {
  beforeEach(() => {
    vi.mocked(getSessionUser).mockReset().mockResolvedValue("user-1");
    vi.mocked(isDemoUser).mockReset().mockReturnValue(false);
    vi.mocked(queryDB).mockReset().mockResolvedValue([]);
    vi.mocked(completeWithGroq).mockReset();
    vi.stubEnv("GROQ_API_KEY", "");
  });

  it("returns both Fresh demo collaboration sparks without database access", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");
    vi.mocked(isDemoUser).mockReturnValue(true);

    const response = await getCommunityCollaborationsResponse(
      new Request("https://muse.test/api/community/collaborations"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      collaborations: [
        {
          id: "collab-demo-1",
          circleName: "Local Politics Watch",
          actionLabel: "Open collaboration",
        },
        {
          id: "collab-demo-2",
          circleName: "Modern Romance & Relationships",
          actionLabel: "Propose ritual",
        },
      ],
    });
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("uses only the current user's public items to generate collaboration copy", async () => {
    vi.stubEnv("GROQ_API_KEY", "test-key");
    vi.mocked(queryDB).mockResolvedValueOnce([{
      id: "circle-1",
      name: "Deep Work Collective",
      theme: "Focus",
      member_count: 40,
    }]).mockResolvedValueOnce([{
      title: "Attention",
      note: "Focus and intentional work",
    }]);
    vi.mocked(completeWithGroq).mockResolvedValue(
      "You both explore how focus shapes meaningful work.",
    );

    const response = await getCommunityCollaborationsResponse(
      new Request("https://muse.test/api/community/collaborations"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      collaborations: [{
        title: "Start a shared inquiry in Deep Work Collective",
        description: "You both explore how focus shapes meaningful work.",
        participants: 40,
        urgency: "Medium",
      }],
    });
    expect(vi.mocked(queryDB).mock.calls[1]?.[0]).toContain(
      "user_id = $1 AND is_public = true",
    );
    expect(vi.mocked(queryDB).mock.calls[1]?.[1]).toBe("user-1");
    expect(completeWithGroq).toHaveBeenCalledOnce();
  });
});
