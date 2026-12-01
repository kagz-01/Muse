import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  comparePassword,
  createSession,
} from "../../../server/auth";
import { queryDB } from "../../../server/db";
import { postLoginResponse } from "./login";

vi.mock("../../../server/auth", () => ({
  comparePassword: vi.fn(),
  createSession: vi.fn(),
  setSessionCookie: vi.fn((headers: Headers, sessionId: string) => {
    headers.set("set-cookie", `muse_session=${sessionId}`);
  }),
}));

vi.mock("../../../server/db", () => ({
  queryDB: vi.fn(),
}));

function loginRequest(): Request {
  const form = new FormData();
  form.set("email", "person@example.com");
  form.set("password", "correct-password");
  return new Request("https://muse.test/api/auth/login", {
    method: "POST",
    body: form,
  });
}

describe("login API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(comparePassword).mockResolvedValue(true);
    vi.mocked(createSession).mockResolvedValue("session-id");
    vi.mocked(queryDB).mockImplementation(async (query: string) => {
      if (query.includes("SELECT id, password_hash")) {
        return [{ id: "user-id", password_hash: "password-hash" }] as never[];
      }
      if (query.includes("SELECT enabled_at FROM user_two_factor")) {
        return [{ enabled_at: new Date() }] as never[];
      }
      return [] as never[];
    });
  });

  it("issues a challenge without creating a session for 2FA-enabled accounts", async () => {
    const response = await postLoginResponse(loginRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      twoFactorRequired: true,
      challengeId: expect.any(String),
    });
    expect(response.headers.has("set-cookie")).toBe(false);
    expect(createSession).not.toHaveBeenCalled();
    expect(queryDB).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO user_login_challenges"),
      expect.any(String),
      "user-id",
    );
  });

  it("preserves direct session creation when 2FA is not enabled", async () => {
    vi.mocked(queryDB).mockImplementation(async (query: string) => {
      if (query.includes("SELECT id, password_hash")) {
        return [{ id: "user-id", password_hash: "password-hash" }] as never[];
      }
      return [] as never[];
    });

    const response = await postLoginResponse(loginRequest());

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/dashboard");
    expect(response.headers.get("set-cookie")).toContain("muse_session=session-id");
    expect(createSession).toHaveBeenCalledWith("user-id");
  });
});
