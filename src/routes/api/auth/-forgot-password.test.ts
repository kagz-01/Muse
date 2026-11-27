import { beforeEach, describe, expect, it, vi } from "vitest";
import { executeDB, queryDB } from "../../../server/db";
import { postForgotPasswordResponse } from "./forgot-password";

vi.mock("../../../server/db", () => ({
  executeDB: vi.fn(),
  queryDB: vi.fn(),
}));

describe("forgot password API", () => {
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
});
