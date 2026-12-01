import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createSignedMediaUpload,
  InvalidMediaInputError,
  persistMediaValue,
  signMediaReferencesInResponse,
} from "./media";

const userId = "00000000-0000-4000-8000-000000000001";
const otherUserId = "00000000-0000-4000-8000-000000000002";
const path =
  `${userId}/room-covers/00000000-0000-4000-8000-000000000003.png`;
const reference = `muse-storage://muse-private-media/${path}`;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("media storage references", () => {
  it("keeps external HTTP(S) media URLs without requiring Supabase configuration", async () => {
    await expect(
      persistMediaValue("https://images.example.test/cover.png", userId, "room-cover"),
    ).resolves.toBe("https://images.example.test/cover.png");
  });

  it("rejects references belonging to a different account", async () => {
    await expect(
      persistMediaValue(
        `muse-storage://muse-private-media/${otherUserId}/room-covers/00000000-0000-4000-8000-000000000003.png`,
        userId,
        "room-cover",
      ),
    ).rejects.toBeInstanceOf(InvalidMediaInputError);
  });

  it("normalizes signed URLs back to the owned storage reference", async () => {
    vi.stubEnv("SUPABASE_URL", "https://project.supabase.co");
    const signedUrl =
      `https://project.supabase.co/storage/v1/object/sign/muse-private-media/${path}?token=test-token`;

    await expect(
      persistMediaValue(signedUrl, userId, "room-cover"),
    ).resolves.toBe(reference);
  });

  it("stores legacy data URLs in Storage instead of returning them to the database", async () => {
    vi.stubEnv("SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "test-secret");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ Key: `muse-private-media/${path}` }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await persistMediaValue(
      "data:image/png;base64,aGVsbG8=",
      userId,
      "room-cover",
    );

    expect(result).toMatch(
      new RegExp(`^muse-storage://muse-private-media/${userId}/room-covers/`),
    );
    expect(fetchMock).toHaveBeenCalledOnce();
    const requestInit = fetchMock.mock.calls[0]?.[1];
    expect(requestInit?.method).toBe("POST");
    const headers = new Headers(requestInit?.headers);
    expect(headers.get("Authorization")).toBe("Bearer test-secret");
    expect(headers.get("Content-Type")).toBe("image/png");
    expect(headers.get("x-upsert")).toBe("false");
  });

  it("creates an upload capability scoped to the signed-in user's media folder", async () => {
    vi.stubEnv("SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "test-secret");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          url:
            "/object/upload/sign/muse-private-media/path.png?token=upload-token",
        }),
      ),
    );

    const upload = await createSignedMediaUpload(
      userId,
      "room-cover",
      "image/png",
      100,
    );

    expect(upload.storageRef).toMatch(
      new RegExp(
        `^muse-storage://muse-private-media/${userId}/room-covers/[\\da-f-]{36}\\.png$`,
      ),
    );
    expect(upload.uploadUrl).toBe(
      "https://project.supabase.co/storage/v1/object/upload/sign/muse-private-media/path.png?token=upload-token",
    );
  });

  it("rejects unsupported data URL types before calling Storage", async () => {
    vi.stubEnv("SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "test-secret");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      persistMediaValue(
        "data:image/svg+xml;base64,PHN2Zz4=",
        userId,
        "avatar",
      ),
    ).rejects.toBeInstanceOf(InvalidMediaInputError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("signs stored references in JSON but leaves the upload reference field intact", async () => {
    vi.stubEnv("SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "test-secret");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            signedURL:
              `/object/sign/muse-private-media/${path}?token=read-token`,
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      ),
    );

    const response = await signMediaReferencesInResponse(
      Response.json({ coverImage: reference, storageRef: reference }),
    );

    await expect(response.json()).resolves.toEqual({
      coverImage:
        `https://project.supabase.co/storage/v1/object/sign/muse-private-media/${path}?token=read-token`,
      storageRef: reference,
    });
  });
});
