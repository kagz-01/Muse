import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { socraticResponse } from "./socratic";

describe("Socratic API", () => {
  beforeEach(() => {
    vi.stubEnv("GROQ_API_KEY", "test-key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("requires recentText", async () => {
    const response = await socraticResponse(
      new Request("https://muse.test/api/ai/socratic", {
        method: "POST",
        body: JSON.stringify({ userName: "Muse" }),
      }),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Missing recentText",
    });
  });

  it("uses the supplied user and context to generate a Socratic question", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          choices: [{ message: { content: '"Why does this matter?"' } }],
        }),
      ),
    );

    const response = await socraticResponse(
      new Request("https://muse.test/api/ai/socratic", {
        method: "POST",
        body: JSON.stringify({
          userName: "Ada",
          recentText: "I keep returning to this idea.",
          contextItems: [{ title: "Earlier note", note: "A related thought" }],
        }),
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      question: "Why does this matter?",
    });

    const requestBody = JSON.parse(
      String(vi.mocked(fetch).mock.calls[0]?.[1]?.body),
    );
    expect(requestBody.messages[1].content).toContain("(Ada)");
    expect(requestBody.messages[1].content).toContain("I keep returning to this idea.");
    expect(requestBody.messages[1].content).toContain(
      "- Earlier note: A related thought",
    );
  });

  it("reports missing Groq configuration rather than using a deterministic substitute", async () => {
    vi.stubEnv("GROQ_API_KEY", "");
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await socraticResponse(
      new Request("https://muse.test/api/ai/socratic", {
        method: "POST",
        body: JSON.stringify({ recentText: "A thought" }),
      }),
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toMatchObject({
      error: "Failed to generate socratic question",
      details: "GROQ_API_KEY is not configured in the environment.",
    });
  });

  it("rejects malformed context items", async () => {
    const response = await socraticResponse(
      new Request("https://muse.test/api/ai/socratic", {
        method: "POST",
        body: JSON.stringify({
          recentText: "A thought",
          contextItems: [{ note: "Missing title" }],
        }),
      }),
    );

    expect(response.status).toBe(400);
  });
});
