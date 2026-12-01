import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser, isDemoUser } from "../../../server/auth";
import { DEMO_USER } from "../../../server/demo-user";
import { queryDB } from "../../../server/db";
import { getSessionResponse } from "./session";

vi.mock("../../../server/auth", () => ({
  getSessionUser: vi.fn(),
  isDemoUser: vi.fn((userId: string | null) => userId === "__demo__"),
}));

vi.mock("../../../server/db", () => ({
  queryDB: vi.fn(),
}));

describe("session API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");
    vi.mocked(isDemoUser).mockImplementation((userId) => userId === "__demo__");
  });

  it("returns unauthorized when the request has no session", async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);

    const response = await getSessionResponse(
      new Request("https://muse.test/api/auth/session"),
    );

    expect(response.status).toBe(401);
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("returns demo session fields without querying the database", async () => {
    const response = await getSessionResponse(
      new Request("https://muse.test/api/auth/session"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      id: DEMO_USER.id,
      name: DEMO_USER.name,
      username: DEMO_USER.username,
      email: DEMO_USER.email,
      isDemo: true,
    });
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("returns registered session fields from the user record", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("registered-user");
    vi.mocked(isDemoUser).mockReturnValue(false);
    vi.mocked(queryDB).mockResolvedValue([{
      id: "registered-user",
      name: "Registered User",
      username: "registered",
      email: "registered@example.test",
    }]);

    const response = await getSessionResponse(
      new Request("https://muse.test/api/auth/session"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      id: "registered-user",
      name: "Registered User",
      username: "registered",
      email: "registered@example.test",
      isDemo: false,
    });
    expect(queryDB).toHaveBeenCalledWith(
      "SELECT id, name, username, email FROM users WHERE id = $1",
      "registered-user",
    );
  });

  it("rejects sessions whose user no longer exists", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("deleted-user");
    vi.mocked(isDemoUser).mockReturnValue(false);
    vi.mocked(queryDB).mockResolvedValue([]);

    const response = await getSessionResponse(
      new Request("https://muse.test/api/auth/session"),
    );

    expect(response.status).toBe(401);
  });
});
