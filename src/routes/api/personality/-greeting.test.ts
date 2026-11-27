import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser } from "../../../server/auth";
import { completeWithGroq } from "../../../server/groq";
import { getGreetingResponse, postGreetingResponse } from "./greeting";

vi.mock("../../../server/auth", () => ({
  getSessionUser: vi.fn(),
}));
vi.mock("../../../server/groq", () => ({
  completeWithGroq: vi.fn(),
}));

function greetingRequest(
  method: string,
  body?: string,
): Request {
  return new Request("https://muse.test/api/personality/greeting", {
    method,
    ...(body === undefined
      ? {}
      : {
        headers: { "content-type": "application/json" },
        body,
      }),
  });
}

describe("personality greeting API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("GROQ_API_KEY", "test-key");
    vi.mocked(getSessionUser).mockResolvedValue("user-1");
    vi.mocked(completeWithGroq).mockResolvedValue("A thoughtful greeting.");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("reports whether the GET requester has a session", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);

    const response = await getGreetingResponse(greetingRequest("GET"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ user: false });
  });

  it("requires a session for personalized greetings", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);

    const response = await postGreetingResponse(
      greetingRequest("POST", JSON.stringify({ period: "morning" })),
    );

    expect(response.status).toBe(401);
    expect(completeWithGroq).not.toHaveBeenCalled();
  });

  it("rejects malformed or unsupported greeting payloads", async () => {
    const malformed = await postGreetingResponse(
      greetingRequest("POST", "{"),
    );
    const unsupportedPeriod = await postGreetingResponse(
      greetingRequest("POST", JSON.stringify({ period: "midnight" })),
    );

    expect(malformed.status).toBe(400);
    expect(unsupportedPeriod.status).toBe(400);
    expect(completeWithGroq).not.toHaveBeenCalled();
  });

  it("sends the validated context to Groq and cleans its response", async () => {
    vi.mocked(completeWithGroq).mockResolvedValue(
      '"A useful greeting. A second thought. A third sentence."',
    );
    const response = await postGreetingResponse(
      greetingRequest("POST", JSON.stringify({
        context: "dashboard",
        period: "afternoon",
        streak: -3,
        resonanceScore: 40,
        entries: 2,
        rooms: 1,
        threads: 0,
      })),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      greeting: "A useful greeting. A second thought.",
    });
    const messages = vi.mocked(completeWithGroq).mock.calls[0]?.[0];
    expect(JSON.parse(messages?.[1]?.content ?? "{}")).toMatchObject({
      context: "dashboard",
      period: "afternoon",
      streak: 0,
      resonanceScore: 40,
    });
  });

  it("uses the local fallback when Groq is not configured", async () => {
    vi.stubEnv("GROQ_API_KEY", "");

    const response = await postGreetingResponse(
      greetingRequest("POST", JSON.stringify({
        period: "morning",
        streak: 0,
        resonanceScore: 0,
        entries: 0,
        rooms: 0,
        threads: 0,
      })),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      greeting: expect.any(String),
    });
    expect(completeWithGroq).not.toHaveBeenCalled();
  });

  it("surfaces Groq failures as a gateway error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(completeWithGroq).mockRejectedValue(new Error("upstream failed"));

    const response = await postGreetingResponse(
      greetingRequest("POST", JSON.stringify({
        period: "evening",
        streak: 0,
        resonanceScore: 0,
        entries: 1,
        rooms: 0,
        threads: 0,
      })),
    );

    expect(response.status).toBe(502);
    expect(await response.text()).toContain("Unable to generate");
  });
});
