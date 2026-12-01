import process from "node:process";

export const MEDIA_BUCKET = "muse-private-media";

export type MediaPurpose =
  | "avatar"
  | "room-cover"
  | "thread-cover"
  | "journal-attachment";

type MediaReference = {
  path: string;
  userId: string;
  folder: string;
};

const MEDIA_FOLDERS: Record<MediaPurpose, string> = {
  avatar: "avatars",
  "room-cover": "room-covers",
  "thread-cover": "thread-covers",
  "journal-attachment": "journal-attachments",
};

const MAX_FILE_SIZES: Record<MediaPurpose, number> = {
  avatar: 2 * 1024 * 1024,
  "room-cover": 50 * 1024 * 1024,
  "thread-cover": 50 * 1024 * 1024,
  "journal-attachment": 15_000_000,
};

const MIME_EXTENSIONS: Record<string, string> = {
  "image/avif": "avif",
  "image/gif": "gif",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
  "audio/aac": "aac",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/webm": "webm",
  "application/pdf": "pdf",
  "application/json": "json",
  "application/zip": "zip",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation":
    "pptx",
  "text/csv": "csv",
  "text/plain": "txt",
};

const MEDIA_URL_TTL_SECONDS = 24 * 60 * 60;
const UUID_PATTERN =
  /^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;

export class InvalidMediaInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidMediaInputError";
  }
}

function isMediaPurpose(value: unknown): value is MediaPurpose {
  return typeof value === "string" && value in MEDIA_FOLDERS;
}

function getStorageConfig(): { storageUrl: string; apiKey: string } {
  const storageUrl = getStorageUrl();
  const apiKey = process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "A server-only Supabase secret key is required for media storage.",
    );
  }

  return { storageUrl, apiKey };
}

function getStorageUrl(): string {
  const projectUrl = process.env.SUPABASE_URL?.trim();
  if (!projectUrl) {
    throw new Error("SUPABASE_URL is required for media storage.");
  }

  let url: URL;
  try {
    url = new URL(projectUrl);
  } catch {
    throw new Error("SUPABASE_URL must be a valid absolute URL.");
  }
  if (
    (url.protocol !== "https:" && url.hostname !== "localhost" &&
      url.hostname !== "127.0.0.1") ||
    url.search ||
    url.hash
  ) {
    throw new Error("SUPABASE_URL must use HTTPS outside local development.");
  }

  return `${url.origin}${url.pathname.replace(/\/$/, "")}/storage/v1`;
}

function authHeaders(apiKey: string): HeadersInit {
  return {
    apikey: apiKey,
    Authorization: `Bearer ${apiKey}`,
  };
}

function encodeStoragePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

function storageReference(path: string): string {
  return `muse-storage://${MEDIA_BUCKET}/${path}`;
}

function parseStorageReference(value: string): MediaReference | null {
  const prefix = `muse-storage://${MEDIA_BUCKET}/`;
  if (!value.startsWith(prefix)) return null;

  const segments = value.slice(prefix.length).split("/");
  if (
    segments.length !== 3 ||
    !UUID_PATTERN.test(segments[0]) ||
    !Object.values(MEDIA_FOLDERS).includes(segments[1]) ||
    !/^[\da-f-]{36}\.[a-z0-9]{1,8}$/i.test(segments[2])
  ) {
    throw new InvalidMediaInputError("Invalid media reference.");
  }

  return {
    path: segments.join("/"),
    userId: segments[0],
    folder: segments[1],
  };
}

function pathFromSignedUrl(value: string): string | null {
  const projectUrl = process.env.SUPABASE_URL?.trim();
  if (!projectUrl) return null;
  const storageUrl = getStorageUrl();
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  const apiUrl = new URL(storageUrl);
  if (url.origin !== apiUrl.origin || !url.searchParams.has("token")) {
    return null;
  }

  const segments = url.pathname.split("/").filter(Boolean).map((part) => {
    try {
      return decodeURIComponent(part);
    } catch {
      throw new InvalidMediaInputError("Invalid signed media URL.");
    }
  });
  if (
    segments.length < 7 ||
    segments[0] !== "storage" ||
    segments[1] !== "v1" ||
    segments[2] !== "object" ||
    segments[3] !== "sign" ||
    segments[4] !== MEDIA_BUCKET
  ) {
    return null;
  }
  return segments.slice(5).join("/");
}

function assertOwnedPurpose(
  reference: MediaReference,
  userId: string,
  purpose: MediaPurpose,
): void {
  if (
    reference.userId !== userId ||
    reference.folder !== MEDIA_FOLDERS[purpose]
  ) {
    throw new InvalidMediaInputError(
      "The media reference does not belong to this account or media type.",
    );
  }
}

function normalizedMimeType(value: string): string {
  return value.split(";")[0].trim().toLowerCase();
}

function validateMediaFile(
  purpose: MediaPurpose,
  contentType: string,
  size: number,
): { contentType: string; extension: string } {
  const mimeType = normalizedMimeType(contentType);
  const extension = MIME_EXTENSIONS[mimeType];
  if (
    !extension ||
    (purpose !== "journal-attachment" && !mimeType.startsWith("image/"))
  ) {
    throw new InvalidMediaInputError("This file type is not supported.");
  }
  if (!Number.isSafeInteger(size) || size <= 0) {
    throw new InvalidMediaInputError("The uploaded file is empty or invalid.");
  }
  if (size > MAX_FILE_SIZES[purpose]) {
    throw new InvalidMediaInputError(
      `The file exceeds the ${Math.floor(MAX_FILE_SIZES[purpose] / 1024 / 1024)} MB limit.`,
    );
  }
  return { contentType: mimeType, extension };
}

async function storageJsonRequest(
  endpoint: string,
  init: RequestInit,
): Promise<Record<string, unknown>> {
  const { storageUrl, apiKey } = getStorageConfig();
  const headers = new Headers(authHeaders(apiKey));
  new Headers(init.headers).forEach((value, key) => headers.set(key, value));
  const response = await fetch(`${storageUrl}${endpoint}`, {
    ...init,
    headers,
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(
      `Supabase Storage request failed (${response.status}): ${detail.slice(0, 300)}`,
    );
  }
  const result: unknown = await response.json();
  if (typeof result !== "object" || result === null || Array.isArray(result)) {
    throw new Error("Supabase Storage returned an invalid response.");
  }
  return result as Record<string, unknown>;
}

export async function createSignedMediaUpload(
  userId: string,
  purposeValue: unknown,
  contentTypeValue: unknown,
  sizeValue: unknown,
): Promise<{ storageRef: string; uploadUrl: string }> {
  if (!isMediaPurpose(purposeValue)) {
    throw new InvalidMediaInputError("Invalid media upload purpose.");
  }
  if (typeof contentTypeValue !== "string" || typeof sizeValue !== "number") {
    throw new InvalidMediaInputError("Invalid media upload details.");
  }
  const { extension } = validateMediaFile(
    purposeValue,
    contentTypeValue,
    sizeValue,
  );
  const path =
    `${userId}/${MEDIA_FOLDERS[purposeValue]}/${crypto.randomUUID()}.${extension}`;
  const result = await storageJsonRequest(
    `/object/upload/sign/${MEDIA_BUCKET}/${encodeStoragePath(path)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    },
  );
  if (typeof result.url !== "string") {
    throw new Error("Supabase Storage did not return a signed upload URL.");
  }

  const { storageUrl } = getStorageConfig();
  const uploadUrl = result.url.startsWith("http")
    ? result.url
    : `${storageUrl}${result.url}`;
  return { storageRef: storageReference(path), uploadUrl };
}

async function uploadMediaBytes(
  path: string,
  bytes: Buffer,
  contentType: string,
): Promise<void> {
  const uploadBody = new Uint8Array(bytes.length);
  uploadBody.set(bytes);
  await storageJsonRequest(`/object/${MEDIA_BUCKET}/${encodeStoragePath(path)}`, {
    method: "POST",
    headers: {
      "Content-Type": contentType,
      "cache-control": "max-age=3600",
      "x-upsert": "false",
    },
    body: uploadBody,
  });
}

export async function signedUrlForMediaReference(
  referenceValue: string,
): Promise<string> {
  const reference = parseStorageReference(referenceValue);
  if (!reference) {
    throw new InvalidMediaInputError("Invalid media reference.");
  }
  const result = await storageJsonRequest(
    `/object/sign/${MEDIA_BUCKET}/${encodeStoragePath(reference.path)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expiresIn: MEDIA_URL_TTL_SECONDS }),
    },
  );
  if (typeof result.signedURL !== "string") {
    throw new Error("Supabase Storage did not return a signed media URL.");
  }
  const { storageUrl } = getStorageConfig();
  return result.signedURL.startsWith("http")
    ? result.signedURL
    : `${storageUrl}${result.signedURL}`;
}

export async function resolveOwnedMediaReference(
  value: unknown,
  userId: string,
): Promise<string> {
  if (typeof value !== "string") {
    throw new InvalidMediaInputError("Invalid media reference.");
  }
  const reference = parseStorageReference(value);
  if (!reference || reference.userId !== userId) {
    throw new InvalidMediaInputError("Media reference not found.");
  }
  return await signedUrlForMediaReference(value);
}

export async function persistMediaValue(
  value: unknown,
  userId: string,
  purpose: MediaPurpose,
): Promise<string | null> {
  if (value === null || value === undefined || value === "") {
    return value === "" ? "" : null;
  }
  if (typeof value !== "string") {
    throw new InvalidMediaInputError("Media value must be text.");
  }

  let reference = parseStorageReference(value);
  if (reference) {
    assertOwnedPurpose(reference, userId, purpose);
    return value;
  }

  const signedPath = pathFromSignedUrl(value);
  if (signedPath) {
    const segments = signedPath.split("/");
    if (
      segments.length !== 3 ||
      !UUID_PATTERN.test(segments[0]) ||
      !/^[\da-f-]{36}\.[a-z0-9]{1,8}$/i.test(segments[2])
    ) {
      throw new InvalidMediaInputError("Invalid signed media URL.");
    }
    reference = {
      path: signedPath,
      userId: segments[0],
      folder: segments[1],
    };
    assertOwnedPurpose(reference, userId, purpose);
    return storageReference(reference.path);
  }

  if (value.startsWith("data:")) {
    const match = /^data:([^;,]+);base64,([A-Za-z0-9+/]*={0,2})$/.exec(value);
    if (!match) {
      throw new InvalidMediaInputError("Invalid media data URL.");
    }
    const bytes = Buffer.from(match[2], "base64");
    if (
      !bytes.length ||
      bytes.toString("base64").replace(/=+$/, "") !==
        match[2].replace(/=+$/, "")
    ) {
      throw new InvalidMediaInputError("Invalid base64 media data.");
    }
    const { contentType, extension } = validateMediaFile(
      purpose,
      match[1],
      bytes.length,
    );
    const path =
      `${userId}/${MEDIA_FOLDERS[purpose]}/${crypto.randomUUID()}.${extension}`;
    await uploadMediaBytes(path, bytes, contentType);
    return storageReference(path);
  }

  if (value.startsWith("blob:")) return value;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new InvalidMediaInputError("Media must be an HTTP(S) URL or uploaded file.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new InvalidMediaInputError("Media must use HTTP or HTTPS.");
  }
  return value;
}

export async function normalizeJournalAttachmentUrls<T extends { url: string }>(
  attachments: T[],
  userId: string,
): Promise<T[]> {
  return await Promise.all(
    attachments.map(async (attachment) => ({
      ...attachment,
      url: await persistMediaValue(
        attachment.url,
        userId,
        "journal-attachment",
      ) ?? "",
    })),
  );
}

async function signMediaReferences(
  value: unknown,
  signedUrls: Map<string, Promise<string>>,
  fieldName?: string,
): Promise<{ value: unknown; changed: boolean }> {
  if (typeof value === "string") {
    if (fieldName === "storageRef" || !value.startsWith("muse-storage://")) {
      return { value, changed: false };
    }
    let signedUrl = signedUrls.get(value);
    if (!signedUrl) {
      signedUrl = signedUrlForMediaReference(value);
      signedUrls.set(value, signedUrl);
    }
    return {
      value: await signedUrl,
      changed: true,
    };
  }
  if (Array.isArray(value)) {
    const items = await Promise.all(
      value.map((item) => signMediaReferences(item, signedUrls)),
    );
    return {
      value: items.map((item) => item.value),
      changed: items.some((item) => item.changed),
    };
  }
  if (typeof value !== "object" || value === null) {
    return { value, changed: false };
  }

  const entries = await Promise.all(
    Object.entries(value).map(async ([key, item]) => [
      key,
      await signMediaReferences(item, signedUrls, key),
    ] as const),
  );
  return {
    value: Object.fromEntries(entries.map(([key, result]) => [key, result.value])),
    changed: entries.some(([, result]) => result.changed),
  };
}

export async function signMediaReferencesInResponse(
  response: Response,
): Promise<Response> {
  if (
    !response.body ||
    response.status === 204 ||
    response.status === 205 ||
    response.status === 304 ||
    !response.headers.get("content-type")?.toLowerCase().includes("application/json")
  ) {
    return response;
  }

  const result = await signMediaReferences(
    await response.clone().json(),
    new Map(),
  );
  if (!result.changed) return response;

  const headers = new Headers(response.headers);
  headers.delete("content-length");
  headers.delete("content-encoding");
  headers.delete("etag");
  headers.set("cache-control", "private, no-store");
  return new Response(JSON.stringify(result.value), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
