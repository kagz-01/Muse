import { afterEach, describe, expect, it, vi } from "vitest";
import { extractMetadataResponse } from "./extract";

describe("metadata extraction API", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses Twitter description and image metadata when Open Graph values are absent", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          `<html>
            <head>
              <title>Fallback title</title>
              <meta name="twitter:description" content="A Twitter summary">
              <meta name="twitter:image" content="https://cdn.example.test/card.png">
            </head>
          </html>`,
          { status: 200 },
        ),
      ),
    );

    const response = await extractMetadataResponse(
      new Request("https://muse.test/api/extract?url=https%3A%2F%2Fexample.test%2Fpost"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      title: "Fallback title",
      summary: "A Twitter summary",
      image: "https://cdn.example.test/card.png",
      source: "example.test",
      type: "Article",
    });
  });

  it("rejects a request without a URL", async () => {
    const response = await extractMetadataResponse(
      new Request("https://muse.test/api/extract"),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "URL is required" });
  });
});
