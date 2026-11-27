import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashPassword } from "../../../server/auth";
import { executeDB, queryDB } from "../../../server/db";
import { postResetPasswordResponse } from "./reset-password";

vi.mock("../../../server/auth", () => ({
  hashPassword: vi.fn(),
}));

vi.mock("../../../server/db", () => ({
  executeDB: vi.fn(),
  queryDB: vi.fn(),
}));

function resetPasswordRequest(body: object): Request {
  return new Request("https://muse.test/api/auth/reset-password", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("reset password API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(queryDB).mockResolvedValue([]);
    vi.mocked(hashPassword).mockResolvedValue("password-hash");
  });

  it("rejects incomplete input before querying the database", async () => {
    const response = await postResetPasswordResponse(
      resetPasswordRequest({
        email: "person@example.test",
        newPassword: "new-password",
      }),
    );

    expect(response.status).toBe(400);
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("rejects invalid tokens without updating the account", async () => {
    const response = await postResetPasswordResponse(
      resetPasswordRequest({
        email: "person@example.test",
        token: "invalid-token",
        newPassword: "new-password",
      }),
    );

    expect(response.status).toBe(400);
    await expect(response.text()).resolves.toBe(
      "Invalid or expired reset token.",
    );
    expect(executeDB).not.toHaveBeenCalled();
  });

  it("updates the password and clears an accepted reset token", async () => {
    vi.mocked(queryDB).mockResolvedValue([{
      id: "user-id",
      reset_token_expires_at: new Date(Date.now() + 60_000),
    }]);

    const response = await postResetPasswordResponse(
      resetPasswordRequest({
        email: "person@example.test",
        token: "valid-token",
        newPassword: "new-password",
      }),
    );

    expect(response.status).toBe(200);
    expect(executeDB).toHaveBeenCalledWith(
      expect.stringContaining("reset_token_hash = NULL"),
      "password-hash",
      "user-id",
    );
  });
});
