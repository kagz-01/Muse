import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { queryDB } from "../../server/db";
import {
  getItemAnnotationsResponse,
  postItemAnnotationResponse,
} from "./items.$id.annotate";

vi.mock("../../server/auth", () => ({
  getSessionUser: vi.fn(),
  isDemoUser: vi.fn((userId: string | null) => userId === "__demo__"),
}));
vi.mock("../../server/db", () => ({
  queryDB: vi.fn(),
}));

describe("room item annotations API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSessionUser).mockResolvedValue("user-1");
    vi.mocked(isDemoUser).mockReturnValue(false);
    vi.mocked(queryDB).mockResolvedValue([]);
  });

  it("returns annotations only after confirming item access", async () => {
    vi.mocked(queryDB)
      .mockResolvedValueOnce([{ id: "item-1" }] as never)
      .mockResolvedValueOnce([{
        id: "annotation-1",
        annotation: "A useful connection.",
        created_at: "2026-11-26T12:00:00.000Z",
        author_id: "user-2",
        author_name: "Another User",
        author_avatar: "https://example.test/avatar.png",
      }] as never);

    const response = await getItemAnnotationsResponse(
      new Request("https://muse.test/api/items/item-1/annotate"),
      "item-1",
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      annotations: [{
        id: "annotation-1",
        annotation: "A useful connection.",
        authorId: "user-2",
        authorName: "Another User",
      }],
    });
    expect(vi.mocked(queryDB).mock.calls[0]?.[0]).toContain("rc.user_id");
  });

  it("rejects empty annotation text and returns the created annotation", async () => {
    const emptyResponse = await postItemAnnotationResponse(
      new Request("https://muse.test/api/items/item-1/annotate", {
        method: "POST",
        body: JSON.stringify({ annotation: "  " }),
      }),
      "item-1",
    );
    expect(emptyResponse.status).toBe(400);
    expect(queryDB).not.toHaveBeenCalled();

    vi.mocked(queryDB)
      .mockResolvedValueOnce([{ id: "item-1" }] as never)
      .mockResolvedValueOnce([{
        id: "user-1",
        username: "MuseUser",
        avatar_url: null,
      }] as never)
      .mockResolvedValueOnce([{
        id: "annotation-2",
        annotation: "A new insight.",
        created_at: "2026-11-26T12:05:00.000Z",
      }] as never);

    const response = await postItemAnnotationResponse(
      new Request("https://muse.test/api/items/item-1/annotate", {
        method: "POST",
        body: JSON.stringify({ annotation: "  A new insight.  " }),
      }),
      "item-1",
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      annotation: {
        id: "annotation-2",
        annotation: "A new insight.",
        authorId: "user-1",
        authorName: "MuseUser",
      },
    });
  });
});
