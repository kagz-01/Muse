import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { executeDB } from "../../server/db";
import { deleteRoomArtifactResponse } from "./artifacts.$id";

vi.mock("../../server/auth", () => ({
  getSessionUser: vi.fn(),
  isDemoUser: vi.fn((userId: string | null) => userId === "__demo__"),
}));
vi.mock("../../server/db", () => ({
  executeDB: vi.fn(),
}));

describe("room artifact deletion API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSessionUser).mockResolvedValue("user-1");
    vi.mocked(isDemoUser).mockReturnValue(false);
    vi.mocked(executeDB).mockResolvedValue({ rowCount: 1 } as never);
  });

  it("deletes only an artifact owned through its room", async () => {
    const response = await deleteRoomArtifactResponse(
      new Request("https://muse.test/api/artifacts/artifact-1", {
        method: "DELETE",
      }),
      "artifact-1",
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true });
    expect(executeDB).toHaveBeenCalledWith(
      expect.stringContaining("r.user_id = $2"),
      "artifact-1",
      "user-1",
    );
  });

  it("rejects demo users and reports missing artifacts", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");
    vi.mocked(isDemoUser).mockReturnValue(true);
    const demoResponse = await deleteRoomArtifactResponse(
      new Request("https://muse.test/api/artifacts/artifact-1", {
        method: "DELETE",
      }),
      "artifact-1",
    );
    expect(demoResponse.status).toBe(403);
    expect(executeDB).not.toHaveBeenCalled();

    vi.mocked(getSessionUser).mockResolvedValue("user-1");
    vi.mocked(isDemoUser).mockReturnValue(false);
    vi.mocked(executeDB).mockResolvedValue({ rowCount: 0 } as never);
    const missingResponse = await deleteRoomArtifactResponse(
      new Request("https://muse.test/api/artifacts/missing", {
        method: "DELETE",
      }),
      "missing",
    );
    expect(missingResponse.status).toBe(404);
  });
});
