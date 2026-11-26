import { describe, expect, it } from "vitest";
import { postLogoutResponse } from "./logout";

describe("logout API", () => {
  it("clears both session cookies for a demo session", async () => {
    const request = new Request("https://muse.test/api/auth/logout", {
      method: "POST",
      headers: { cookie: "muse_demo_session=1" },
    });

    const response = await postLogoutResponse(request);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true });
    expect(response.headers.get("set-cookie")).toContain("muse_session=; Max-Age=0");
    expect(response.headers.get("set-cookie")).toContain("muse_demo_session=; Max-Age=0");
  });
});
