import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser } from "../../../server/auth";
import { executeDB } from "../../../server/db";
import { hasRoomAccess } from "../../../server/rooms";
import { postSynthesisCreateArtifactResponse } from "../synthesis.create-artifact";

vi.mock("../../../server/auth", () => ({
  getSessionUser: vi.fn(),
  isDemoUser: (userId: string | null) => userId === "__demo__",
}));
vi.mock("../../../server/db", () => ({
  executeDB: vi.fn(),
}));
vi.mock("../../../server/rooms", () => ({
  hasRoomAccess: vi.fn(),
}));

const metadata = {
  title: "A useful article",
  description: "An article description",
  url: "https://example.test/article",
  source: "example.test",
  type: "article",
};

function requestWith(body: unknown): Request {
  return new Request("https://muse.test/api/synthesis/create-artifact", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

describe("synthesis artifact creation API", () => {
  beforeEach(() => {
    vi.mocked(getSessionUser).mockReset();
    vi.mocked(executeDB).mockReset();
    vi.mocked(hasRoomAccess).mockReset();
    vi.mocked(getSessionUser).mockResolvedValue("user-1");
    vi.mocked(hasRoomAccess).mockResolvedValue(true);
    vi.mocked(executeDB).mockResolvedValue({
      rows: [{ id: "artifact-1", created_at: "2026-11-25T10:00:00.000Z" }],
    } as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("writes the parsed metadata to schema-compatible artifact fields", async () => {
    const response = await postSynthesisCreateArtifactResponse(
      requestWith({ metadata, roomId: "room-1" }),
    );

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({
      id: "artifact-1",
      title: metadata.title,
      url: metadata.url,
      type: "link",
      metadata,
      roomId: "room-1",
    });
    expect(executeDB).toHaveBeenCalledWith(
      expect.stringContaining(
        "INSERT INTO artifacts (room_id, type, source_url, unstructured_data)",
      ),
      "room-1",
      "link",
      metadata.url,
      JSON.stringify(metadata),
    );
  });

  it("rejects demo users and rooms they cannot access", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");
    const demoResponse = await postSynthesisCreateArtifactResponse(
      requestWith({ metadata, roomId: "room-1" }),
    );
    expect(demoResponse.status).toBe(403);

    vi.mocked(getSessionUser).mockResolvedValue("user-1");
    vi.mocked(hasRoomAccess).mockResolvedValue(false);
    const roomResponse = await postSynthesisCreateArtifactResponse(
      requestWith({ metadata, roomId: "room-1" }),
    );
    expect(roomResponse.status).toBe(404);
    expect(executeDB).not.toHaveBeenCalled();
  });

  it("requires a room because artifacts belong to a room in the schema", async () => {
    const response = await postSynthesisCreateArtifactResponse(
      requestWith({ metadata }),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "Room ID required",
    });
    expect(executeDB).not.toHaveBeenCalled();
  });

  it("preserves the existing TanStack synthesis request contract", async () => {
    const response = await postSynthesisCreateArtifactResponse(
      requestWith({
        roomId: "room-1",
        title: "A synthesis",
        content: "Connected ideas",
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true });
    expect(executeDB).toHaveBeenCalledWith(
      expect.stringContaining("VALUES ($1, 'synthesis', $2)"),
      "room-1",
      JSON.stringify({
        title: "A synthesis",
        content: "Connected ideas",
        createdBy: "user-1",
      }),
    );
  });

  it("rejects non-HTTP URLs", async () => {
    const response = await postSynthesisCreateArtifactResponse(
      requestWith({
        metadata: { ...metadata, url: "javascript:alert(1)" },
        roomId: "room-1",
      }),
    );

    expect(response.status).toBe(400);
    expect(executeDB).not.toHaveBeenCalled();
  });
});
