import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { queryDB } from "../../server/db";
import { completeWithGroq } from "../../server/groq";
import { createParallelSynthesisResponse } from "./threads.parallel";

vi.mock("../../server/auth", () => ({
  getSessionUser: vi.fn(),
  isDemoUser: vi.fn(),
}));

vi.mock("../../server/db", () => ({
  queryDB: vi.fn(),
}));

vi.mock("../../server/groq", () => ({
  completeWithGroq: vi.fn(),
}));

function request(body: unknown): Request {
  return new Request("https://muse.test/api/threads/parallel", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("parallel synthesis API", () => {
  beforeEach(() => {
    vi.mocked(getSessionUser).mockReset().mockResolvedValue("user-1");
    vi.mocked(isDemoUser).mockReset().mockReturnValue(false);
    vi.mocked(queryDB).mockReset();
    vi.mocked(completeWithGroq).mockReset();
  });

  it("rejects demo sessions before querying or synthesizing", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");
    vi.mocked(isDemoUser).mockReturnValue(true);

    const response = await createParallelSynthesisResponse(
      request({ partnerId: "partner-1" }),
    );

    expect(response.status).toBe(403);
    expect(queryDB).not.toHaveBeenCalled();
    expect(completeWithGroq).not.toHaveBeenCalled();
  });

  it("requires an accepted connection before using public data", async () => {
    vi.mocked(queryDB).mockResolvedValueOnce([
      { id: "user-1", name: "A" },
      { id: "partner-1", name: "B" },
    ]).mockResolvedValueOnce([]);

    const response = await createParallelSynthesisResponse(
      request({ partnerId: "partner-1" }),
    );

    expect(response.status).toBe(403);
    expect(queryDB).toHaveBeenCalledTimes(2);
    expect(completeWithGroq).not.toHaveBeenCalled();
  });

  it("synthesizes only after an accepted connection and stores the blueprint", async () => {
    const blueprint = {
      theme: "Shared curiosity",
      summary: "Both users explore how systems shape everyday choices.",
      socratic_questions: ["What do our systems make easier to overlook?"],
    };
    vi.mocked(queryDB).mockResolvedValueOnce([
      { id: "user-1", name: "A" },
      { id: "partner-1", name: "B" },
    ]).mockResolvedValueOnce([{ id: "link-1" }])
      .mockResolvedValueOnce([{ title: "Public A", note: "A note", type: "note" }])
      .mockResolvedValueOnce([{ title: "Public B", note: "B note", type: "note" }])
      .mockResolvedValueOnce([{ id: "thread-1", ai_blueprint: blueprint }]);
    vi.mocked(completeWithGroq).mockResolvedValue(JSON.stringify(blueprint));

    const response = await createParallelSynthesisResponse(
      request({ partnerId: "partner-1" }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      thread: { id: "thread-1", ai_blueprint: blueprint },
    });
    expect(vi.mocked(queryDB).mock.calls[2]?.[0]).toContain(
      "user_id = $1 AND is_public = true",
    );
    expect(vi.mocked(queryDB).mock.calls[3]?.[0]).toContain(
      "user_id = $1 AND is_public = true",
    );
    expect(completeWithGroq).toHaveBeenCalledOnce();
    expect(vi.mocked(queryDB).mock.calls[4]?.[0]).toContain(
      "INSERT INTO threads (user_id, partner_id",
    );
  });

  it("does not call Groq when neither user has public items", async () => {
    vi.mocked(queryDB).mockResolvedValueOnce([
      { id: "user-1", name: "A" },
      { id: "partner-1", name: "B" },
    ]).mockResolvedValueOnce([{ id: "link-1" }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    const response = await createParallelSynthesisResponse(
      request({ partnerId: "partner-1" }),
    );

    expect(response.status).toBe(400);
    expect(completeWithGroq).not.toHaveBeenCalled();
  });
});
