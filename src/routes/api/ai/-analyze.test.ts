import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser } from "../../../server/auth";
import { analyzeReflectionResponse } from "./analyze";

vi.mock("../../../server/auth", () => ({
  getSessionUser: vi.fn(),
}));

const validAnalysis = {
  question: "What assumption is shaping this reflection?",
  patterns: [{
    name: "Ethical tension",
    category: "theme",
    confidence: 83,
  }],
  blueprints: [{
    name: "Technology and responsibility",
    score: 76,
    reason: "The reflection weighs progress against its effects on people.",
  }],
  recommendations: [{
    type: "question",
    title: "Examine the trade-off",
    message: "Which value would you protect if the two goals conflict?",
    priority: "medium",
  }],
};

function request(body: unknown): Request {
  return new Request("https://muse.test/api/ai/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("reflection analysis API", () => {
  beforeEach(() => {
    vi.mocked(getSessionUser).mockReset();
    vi.mocked(getSessionUser).mockResolvedValue("user-1");
    vi.stubEnv("GROQ_API_KEY", "test-key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("requires an authenticated session", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);

    const response = await analyzeReflectionResponse(
      request({ recentText: "A reflection" }),
    );

    expect(response.status).toBe(401);
  });

  it("rejects empty or oversized reflections before calling the model", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const empty = await analyzeReflectionResponse(request({ recentText: "  " }));
    const tooLong = await analyzeReflectionResponse(
      request({ recentText: "x".repeat(10_001) }),
    );

    expect(empty.status).toBe(400);
    expect(tooLong.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns validated patterns, blueprint suggestions, and recommendations", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          choices: [{ message: { content: JSON.stringify(validAnalysis) } }],
        }),
      ),
    );

    const response = await analyzeReflectionResponse(
      request({ recentText: "I am concerned about balancing innovation and care." }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(validAnalysis);
    const requestBody = JSON.parse(
      String(vi.mocked(fetch).mock.calls[0]?.[1]?.body),
    );
    expect(requestBody.response_format).toEqual({ type: "json_object" });
    expect(requestBody.messages[1].content).toContain(
      "balancing innovation and care",
    );
    expect(requestBody.messages[0].content).toContain(
      "Do not claim knowledge of their past writing",
    );
  });

  it("rejects malformed model output instead of displaying invented defaults", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          choices: [{
            message: {
              content: JSON.stringify({
                ...validAnalysis,
                patterns: [{ name: "Unknown", category: "invalid", confidence: 140 }],
              }),
            },
          }],
        }),
      ),
    );

    const response = await analyzeReflectionResponse(
      request({ recentText: "A reflection with a possible theme." }),
    );

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({
      error: "The AI service returned an invalid analysis response.",
    });
  });
});
