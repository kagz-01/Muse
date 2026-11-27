import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearSessionCookie,
  comparePassword,
  getSessionUser,
  hashPassword,
} from "../../../server/auth";
import { executeDB, queryDB } from "../../../server/db";
import { changePasswordResponse } from "./change-password";
import { deleteAccountResponse } from "./delete";

vi.mock("../../../server/auth", () => ({
  clearSessionCookie: vi.fn(),
  comparePassword: vi.fn(),
  getSessionUser: vi.fn(),
  hashPassword: vi.fn(),
}));
vi.mock("../../../server/db", () => ({
  executeDB: vi.fn(),
  queryDB: vi.fn(),
}));

describe("account action APIs", () => {
  beforeEach(() => {
    vi.mocked(clearSessionCookie).mockReset();
    vi.mocked(comparePassword).mockReset();
    vi.mocked(getSessionUser).mockReset();
    vi.mocked(hashPassword).mockReset();
    vi.mocked(executeDB).mockReset();
    vi.mocked(queryDB).mockReset();
  });

  it("requires authentication before account deletion", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);

    const response = await deleteAccountResponse(
      new Request("https://muse.test/api/user/delete", { method: "DELETE" }),
    );

    expect(response.status).toBe(401);
    expect(executeDB).not.toHaveBeenCalled();
  });

  it("blocks demo-account deletion without database writes", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");

    const response = await deleteAccountResponse(
      new Request("https://muse.test/api/user/delete", { method: "DELETE" }),
    );

    expect(response.status).toBe(403);
    expect(executeDB).not.toHaveBeenCalled();
  });

  it("requires authentication before changing a password", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);

    const response = await changePasswordResponse(
      new Request("https://muse.test/api/user/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oldPassword: "old-password", newPassword: "new-password" }),
      }),
    );

    expect(response.status).toBe(401);
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("blocks demo-account password changes before parsing or writing", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");

    const response = await changePasswordResponse(
      new Request("https://muse.test/api/user/change-password", {
        method: "POST",
        body: "not-json",
      }),
    );

    expect(response.status).toBe(403);
    expect(queryDB).not.toHaveBeenCalled();
    expect(executeDB).not.toHaveBeenCalled();
  });

  it("updates a registered user's password after verifying the old one", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("registered-user");
    vi.mocked(queryDB).mockResolvedValue([
      { password_hash: "current-hash" },
    ] as never[]);
    vi.mocked(comparePassword).mockResolvedValue(true);
    vi.mocked(hashPassword).mockResolvedValue("new-hash");

    const response = await changePasswordResponse(
      new Request("https://muse.test/api/user/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          oldPassword: "current-password",
          newPassword: "new-password",
        }),
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true });
    expect(executeDB).toHaveBeenCalledWith(
      "UPDATE users SET password_hash = $1 WHERE id = $2",
      "new-hash",
      "registered-user",
    );
  });

  it("does not update the password when the old password is incorrect", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("registered-user");
    vi.mocked(queryDB).mockResolvedValue([
      { password_hash: "current-hash" },
    ] as never[]);
    vi.mocked(comparePassword).mockResolvedValue(false);

    const response = await changePasswordResponse(
      new Request("https://muse.test/api/user/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          oldPassword: "wrong-password",
          newPassword: "new-password",
        }),
      }),
    );

    expect(response.status).toBe(403);
    expect(executeDB).not.toHaveBeenCalled();
  });

  it("deletes a registered account and clears its session cookie", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("registered-user");

    const response = await deleteAccountResponse(
      new Request("https://muse.test/api/user/delete", { method: "DELETE" }),
    );

    expect(response.status).toBe(200);
    await expect(response.text()).resolves.toBe(
      "Account deleted successfully.",
    );
    expect(executeDB).toHaveBeenNthCalledWith(
      1,
      "DELETE FROM circle_members WHERE user_id = $1",
      "registered-user",
    );
    expect(executeDB).toHaveBeenNthCalledWith(
      4,
      "DELETE FROM users WHERE id = $1",
      "registered-user",
    );
    expect(clearSessionCookie).toHaveBeenCalled();
  });
});
