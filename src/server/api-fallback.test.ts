import { describe, expect, it } from "vitest";
import { normalizeApiFallback } from "./api-fallback";

describe("API route fallback responses", () => {
  it("turns HTML app fallbacks for API requests into JSON 404 responses", async () => {
    const request = new Request("https://muse.test/api/auth/login");
    const response = normalizeApiFallback(
      request,
      new Response("<html></html>", {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }),
    );

    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toContain("application/json");
    await expect(response.json()).resolves.toEqual({
      error: "API endpoint not found for this method or path.",
    });
  });

  it("preserves API responses and non-API HTML responses", () => {
    const apiJson = new Response("{}", {
      headers: { "Content-Type": "application/json" },
    });
    const pageHtml = new Response("<html></html>", {
      headers: { "Content-Type": "text/html" },
    });

    expect(
      normalizeApiFallback(
        new Request("https://muse.test/api/auth/session"),
        apiJson,
      ),
    ).toBe(apiJson);
    expect(
      normalizeApiFallback(new Request("https://muse.test/auth"), pageHtml),
    ).toBe(pageHtml);
  });

  it("preserves explicit API error responses", () => {
    const response = new Response("<html>Not found</html>", { status: 404 });

    expect(
      normalizeApiFallback(
        new Request("https://muse.test/api/unknown"),
        response,
      ),
    ).toBe(response);
  });
});
