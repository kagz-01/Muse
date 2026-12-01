import { describe, expect, it, vi } from "vitest";
import { queryDB } from "./db";
import {
  clearDemoCookie,
  getSessionUser,
  setDemoCookie,
} from "./auth";

vi.mock("./db", () => ({
  executeDB: vi.fn(),
  queryDB: vi.fn(),
}));

describe("session helpers", () => {
  it("recognizes a demo session without a database lookup", async () => {
    const request = new Request("http://localhost/api/auth/session", {
      headers: { cookie: "muse_demo_session=1" },
    });

    await expect(getSessionUser(request)).resolves.toBe("__demo__");
  });

  it("uses the demo session when guest access is enabled and no cookie exists", async () => {
    const request = new Request("http://localhost/api/auth/session");

    await expect(getSessionUser(request)).resolves.toBe("__demo__");
  });

  it("surfaces database errors for registered-session lookups", async () => {
    vi.mocked(queryDB).mockRejectedValue(new Error("database unavailable"));
    const request = new Request("http://localhost/api/auth/session", {
      headers: { cookie: "muse_session=registered-session" },
    });

    await expect(getSessionUser(request)).rejects.toThrow("database unavailable");
  });

  it("sets and clears the HTTP-only demo cookie", () => {
    const headers = new Headers();

    setDemoCookie(headers);
    expect(headers.get("set-cookie")).toContain(
      "muse_demo_session=1; Max-Age=7200; Path=/; HttpOnly; SameSite=Lax",
    );

    const clearedHeaders = new Headers();
    clearDemoCookie(clearedHeaders);
    expect(clearedHeaders.get("set-cookie")).toContain(
      "muse_demo_session=; Max-Age=0",
    );
  });
});
