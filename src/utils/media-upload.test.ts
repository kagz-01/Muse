import { afterEach, describe, expect, it, vi } from "vitest";
import { uploadMediaFile } from "./media-upload";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("uploadMediaFile", () => {
  it("requests a per-user upload capability, uploads directly, then resolves a preview URL", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        Response.json({
          storageRef:
            "muse-storage://muse-private-media/00000000-0000-4000-8000-000000000001/room-covers/00000000-0000-4000-8000-000000000002.png",
          uploadUrl:
            "https://project.supabase.co/storage/v1/object/upload/sign/muse-private-media/path?token=upload-token",
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(
        Response.json({ url: "https://project.supabase.co/signed-cover.png" }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const file = new File(["image-bytes"], "cover.png", { type: "image/png" });
    const result = await uploadMediaFile(file, "room-cover");

    expect(result).toEqual({
      storageRef:
        "muse-storage://muse-private-media/00000000-0000-4000-8000-000000000001/room-covers/00000000-0000-4000-8000-000000000002.png",
      url: "https://project.supabase.co/signed-cover.png",
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/media/upload-url");
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      method: "PUT",
      body: file,
    });
    expect(fetchMock.mock.calls[2]?.[0]).toBe("/api/media/resolve");
  });

  it("does not resolve a preview after the direct upload fails", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        Response.json({
          storageRef:
            "muse-storage://muse-private-media/00000000-0000-4000-8000-000000000001/avatars/00000000-0000-4000-8000-000000000002.png",
          uploadUrl:
            "https://project.supabase.co/storage/v1/object/upload/sign/muse-private-media/path?token=upload-token",
        }),
      )
      .mockResolvedValueOnce(new Response("Upload rejected.", { status: 400 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      uploadMediaFile(
        new File(["image-bytes"], "avatar.png", { type: "image/png" }),
        "avatar",
      ),
    ).rejects.toThrow("Upload rejected.");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
