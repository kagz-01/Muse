import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { executeDB, queryDB } from "../../../server/db";
import { postForgotPasswordResponse } from "./forgot-password";

vi.mock("../../../server/db", () => ({
  executeDB: vi.fn(),
  queryDB: vi.fn(),
}));

describe("forgot password API", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(queryDB).mockResolvedValue([] as never[]);
  });

  it("rejects a non-string email before querying the database", async () => {
    const response = await postForgotPasswordResponse(
      new Request("https://muse.test/api/auth/forgot-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: 123 }),
      }),
    );

    expect(response.status).toBe(400);
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("returns the generic response when no matching account exists", async () => {
    const response = await postForgotPasswordResponse(
      new Request("https://muse.test/api/auth/forgot-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "missing@example.test" }),
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.text()).resolves.toBe(
      "Reset link sent if email exists.",
    );
    expect(executeDB).not.toHaveBeenCalled();
  });

  it("uses the same response for an existing account", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.mocked(queryDB).mockResolvedValue([{
      id: "synthetic-user",
      username: "synthetic",
    }] as never[]);

    const response = await postForgotPasswordResponse(
      new Request("https://muse.test/api/auth/forgot-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "person@example.test" }),
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.text()).resolves.toBe(
      "Reset link sent if email exists.",
    );
    expect(executeDB).toHaveBeenCalledOnce();
  });
});
