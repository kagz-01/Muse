import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createSession,
  hashPassword,
} from "../../../server/auth";
import { executeDB, queryDB } from "../../../server/db";
import { postRegisterResponse } from "./register";

vi.mock("../../../server/auth", () => ({
  createSession: vi.fn(),
  hashPassword: vi.fn(),
  setSessionCookie: vi.fn((headers: Headers, sessionId: string) => {
    headers.set("set-cookie", `muse_session=${sessionId}`);
  }),
}));

vi.mock("../../../server/db", () => ({
  executeDB: vi.fn(),
  queryDB: vi.fn(),
}));

function registerRequest(fields: Record<string, string>): Request {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    form.set(key, value);
  }
  return new Request("https://muse.test/api/auth/register", {
    method: "POST",
    body: form,
  });
}

describe("registration API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(queryDB).mockResolvedValue([] as never[]);
    vi.mocked(executeDB).mockResolvedValue({
      rows: [{ id: "user-id" }],
    } as never);
    vi.mocked(hashPassword).mockResolvedValue("password-hash");
    vi.mocked(createSession).mockResolvedValue("session-id");
  });

  it("rejects missing required fields before querying the database", async () => {
    const response = await postRegisterResponse(
      registerRequest({ email: "person@example.test", username: "person" }),
    );

    expect(response.status).toBe(400);
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("creates a user session and redirects after registration", async () => {
    const response = await postRegisterResponse(
      registerRequest({
        email: "person@example.test",
        username: "person",
        name: "Person",
        password: "password",
      }),
    );

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/dashboard");
    expect(response.headers.get("set-cookie")).toBe("muse_session=session-id");
    expect(executeDB).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO users"),
      "person@example.test",
      "person",
      "Person",
      "password-hash",
    );
    expect(createSession).toHaveBeenCalledWith("user-id");
  });
});
