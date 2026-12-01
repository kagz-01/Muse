import { describe, expect, it } from "vitest";
import { postDemoResponse } from "./demo";

describe("demo session API", () => {
  it("starts a demo session and redirects to the dashboard", () => {
    const response = postDemoResponse();

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/dashboard");
    expect(response.headers.get("set-cookie")).toContain(
      "muse_demo_session=1; Max-Age=7200; Path=/; HttpOnly; SameSite=Lax",
    );
  });
});
