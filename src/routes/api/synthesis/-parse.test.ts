import { describe, expect, it } from "vitest";
import { postSynthesisParseResponse } from "./parse";

function requestWith(body: unknown): Request {
  return new Request("https://muse.test/api/synthesis/parse", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

describe("synthesis link parsing API", () => {
  it("returns Fresh's metadata for a supported domain", async () => {
    const url = "https://github.com/example/project";
    const response = await postSynthesisParseResponse(requestWith({ url }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      title: "GitHub: The Complete Developer Platform",
      description:
        "GitHub is the complete developer platform to build, scale, and deliver secure software.",
      url,
      source: "github.com",
      type: "article",
      image:
        "https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png",
    });
  });

  it("keeps unknown URLs unknown instead of inferring metadata from extensions", async () => {
    const url = "https://example.test/document.pdf";
    const response = await postSynthesisParseResponse(requestWith({ url }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      title: "example.test",
      description: "Link content",
      url,
      source: "example.test",
      type: "unknown",
    });
  });

  it("rejects missing and malformed URLs", async () => {
    const missing = await postSynthesisParseResponse(requestWith({}));
    const malformed = await postSynthesisParseResponse(
      requestWith({ url: "not a URL" }),
    );

    expect(missing.status).toBe(400);
    await expect(missing.json()).resolves.toEqual({ error: "URL required" });
    expect(malformed.status).toBe(400);
    await expect(malformed.json()).resolves.toEqual({
      error: "Invalid URL provided",
    });
  });
});
