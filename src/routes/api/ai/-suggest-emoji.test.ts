import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser } from "../../../server/auth";
import { suggestEmojiResponse } from "./suggest-emoji";

vi.mock("../../../server/auth", () => ({
  getSessionUser: vi.fn(),
}));

describe("emoji suggestion API", () => {
  beforeEach(() => {
    vi.mocked(getSessionUser).mockReset();
    vi.mocked(getSessionUser).mockResolvedValue("user-1");
    vi.stubEnv("GROQ_API_KEY", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("requires an authenticated session", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);

    const response = await suggestEmojiResponse(
      new Request("https://muse.test/api/ai/suggest-emoji", {
        method: "POST",
        body: JSON.stringify({ sentence: "A new idea" }),
      }),
    );

    expect(response.status).toBe(401);
  });

  it("returns Fresh's fallback suggestions when Groq is not configured", async () => {
    const response = await suggestEmojiResponse(
      new Request("https://muse.test/api/ai/suggest-emoji", {
        method: "POST",
        body: JSON.stringify({ sentence: "A new idea" }),
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      emojis: ["✨", "🧠", "🌱"],
    });
  });

  it("returns three validated Groq suggestions", async () => {
    vi.stubEnv("GROQ_API_KEY", "test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          choices: [{ message: { content: '{"emojis":["💡","🌱","✨"]}' } }],
        }),
      ),
    );

    const response = await suggestEmojiResponse(
      new Request("https://muse.test/api/ai/suggest-emoji", {
        method: "POST",
        body: JSON.stringify({ sentence: "A new idea" }),
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      emojis: ["💡", "🌱", "✨"],
    });
  });

  it("rejects model output that includes non-emoji text", async () => {
    vi.stubEnv("GROQ_API_KEY", "test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          choices: [{
            message: { content: '{"emojis":["💡","growth","✨"]}' },
          }],
        }),
      ),
    );
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await suggestEmojiResponse(
      new Request("https://muse.test/api/ai/suggest-emoji", {
        method: "POST",
        body: JSON.stringify({ sentence: "A new idea" }),
      }),
    );

    expect(response.status).toBe(500);
  });

  it("surfaces upstream errors instead of returning fallback suggestions", async () => {
    vi.stubEnv("GROQ_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await suggestEmojiResponse(
      new Request("https://muse.test/api/ai/suggest-emoji", {
        method: "POST",
        body: JSON.stringify({ sentence: "A new idea" }),
      }),
    );

    expect(response.status).toBe(500);
  });
});
