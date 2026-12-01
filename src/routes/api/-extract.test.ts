import { afterEach, describe, expect, it, vi } from "vitest";
import { extractMetadataResponse } from "./extract";

vi.mock("node:dns/promises", () => ({
  lookup: vi.fn(async () => [{ address: "93.184.216.34", family: 4 }]),
}));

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

  it("rejects private and local target URLs before fetching", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    for (const url of [
      "http://127.0.0.1/secret",
      "http://localhost/secret",
      "http://169.254.169.254/latest/meta-data",
      "file:///etc/passwd",
    ]) {
      const response = await extractMetadataResponse(
        new Request(`https://muse.test/api/extract?url=${encodeURIComponent(url)}`),
      );
      expect(response.status).toBe(200);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects redirects to private or local addresses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(null, {
          status: 302,
          headers: { location: "http://127.0.0.1/admin" },
        }),
      ),
    );

    const response = await extractMetadataResponse(
      new Request("https://muse.test/api/extract?url=https%3A%2F%2Fexample.test%2Fpost"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      title: "External Artifact",
      summary: expect.stringContaining("Private or local addresses"),
      source: "Unknown",
    });
  });
});
