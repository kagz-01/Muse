export type MediaUploadPurpose =
  | "avatar"
  | "room-cover"
  | "thread-cover"
  | "journal-attachment";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function responseError(response: Response, fallback: string): Promise<Error> {
  const message = await response.text();
  return new Error(message || fallback);
}

export async function uploadMediaFile(
  file: File,
  purpose: MediaUploadPurpose,
): Promise<{ storageRef: string; url: string }> {
  const authorizationResponse = await fetch("/api/media/upload-url", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      purpose,
      contentType: file.type,
      size: file.size,
    }),
  });
  if (!authorizationResponse.ok) {
    throw await responseError(
      authorizationResponse,
      "Unable to prepare the media upload.",
    );
  }

  const authorization: unknown = await authorizationResponse.json();
  if (
    !isRecord(authorization) ||
    typeof authorization.storageRef !== "string" ||
    !authorization.storageRef.startsWith("muse-storage://muse-private-media/") ||
    typeof authorization.uploadUrl !== "string"
  ) {
    throw new Error("The media upload authorization response is invalid.");
  }

  const uploadUrl = new URL(authorization.uploadUrl);
  if (
    uploadUrl.protocol !== "https:" &&
    uploadUrl.hostname !== "localhost" &&
    uploadUrl.hostname !== "127.0.0.1"
  ) {
    throw new Error("The media upload URL must use HTTPS.");
  }
  const uploadResponse = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": file.type,
      "cache-control": "max-age=3600",
      "x-upsert": "false",
    },
    body: file,
  });
  if (!uploadResponse.ok) {
    throw await responseError(uploadResponse, "Media upload failed.");
  }

  const resolveResponse = await fetch("/api/media/resolve", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ storageRef: authorization.storageRef }),
  });
  if (!resolveResponse.ok) {
    throw await responseError(resolveResponse, "Unable to prepare media preview.");
  }

  const resolved: unknown = await resolveResponse.json();
  if (!isRecord(resolved) || typeof resolved.url !== "string") {
    throw new Error("The media preview response is invalid.");
  }
  return { storageRef: authorization.storageRef, url: resolved.url };
}
