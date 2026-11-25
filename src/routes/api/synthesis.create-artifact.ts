import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { executeDB } from "../../server/db";
import { hasRoomAccess } from "../../server/rooms";

type JsonRecord = Record<string, unknown>;
const LINK_TYPES = ["article", "image", "video", "document", "unknown"] as const;
type LinkType = typeof LINK_TYPES[number];

type LinkMetadata = {
  title: string;
  description: string;
  url: string;
  source: string;
  image?: string;
  favicon?: string;
  type?: LinkType;
};

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isLinkType(value: unknown): value is LinkType {
  return typeof value === "string" &&
    LINK_TYPES.some((linkType) => linkType === value);
}

function parseMetadata(value: unknown): LinkMetadata | null {
  if (
    !isRecord(value) ||
    typeof value.title !== "string" ||
    typeof value.description !== "string" ||
    typeof value.url !== "string" ||
    typeof value.source !== "string"
  ) {
    return null;
  }
  if (value.type !== undefined && !isLinkType(value.type)) return null;
  if (
    (value.image !== undefined && typeof value.image !== "string") ||
    (value.favicon !== undefined && typeof value.favicon !== "string")
  ) {
    return null;
  }

  return {
    title: value.title,
    description: value.description,
    url: value.url,
    source: value.source,
    ...(typeof value.image === "string" ? { image: value.image } : {}),
    ...(typeof value.favicon === "string" ? { favicon: value.favicon } : {}),
    ...(isLinkType(value.type) ? { type: value.type } : {}),
  };
}

export async function postSynthesisCreateArtifactResponse(
  request: Request,
): Promise<Response> {
  try {
    const userId = await getSessionUser(request);
    if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
    if (isDemoUser(userId)) {
      return Response.json(
        { error: "Demo users cannot create artifacts" },
        { status: 403 },
      );
    }

    const body: unknown = await request.json().catch(() => null);
    if (!isRecord(body)) {
      return Response.json({ error: "Invalid request body" }, { status: 400 });
    }

    const isLinkRequest = body.metadata !== undefined;
    const metadata = isLinkRequest ? parseMetadata(body.metadata) : null;
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (isLinkRequest && (!metadata || !metadata.url)) {
      return Response.json(
        { error: "Metadata with URL required" },
        { status: 400 },
      );
    }
    if (!isLinkRequest && !title) {
      return Response.json(
        { error: "roomId and title required" },
        { status: 400 },
      );
    }

    const roomId = typeof body.roomId === "string" ? body.roomId : "";
    if (!roomId) {
      return Response.json(
        { error: isLinkRequest ? "Room ID required" : "roomId and title required" },
        { status: 400 },
      );
    }

    let parsedUrl: URL | null = null;
    if (metadata) {
      try {
        parsedUrl = new URL(metadata.url);
      } catch {
        return Response.json(
          { error: "Invalid artifact URL" },
          { status: 400 },
        );
      }
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
        return Response.json(
          { error: "Only HTTP and HTTPS URLs are supported" },
          { status: 400 },
        );
      }
    }

    if (!await hasRoomAccess(userId, roomId)) {
      return Response.json({ error: "Not found" }, { status: 404 });
    }

    if (!metadata) {
      await executeDB(
        `INSERT INTO artifacts (room_id, type, unstructured_data)
         VALUES ($1, 'synthesis', $2)`,
        roomId,
        JSON.stringify({
          title,
          content: typeof body.content === "string" ? body.content : "",
          createdBy: userId,
        }),
      );
      return Response.json({ success: true });
    }

    const result = await executeDB(
      `INSERT INTO artifacts (room_id, type, source_url, unstructured_data)
       VALUES ($1, $2, $3, $4)
       RETURNING id, created_at`,
      roomId,
      "link",
      metadata.url,
      JSON.stringify(metadata),
    );
    const row = result.rows[0];
    if (
      !row ||
      typeof row.id !== "string" ||
      !(row.created_at instanceof Date || typeof row.created_at === "string")
    ) {
      throw new Error("Artifact creation returned an invalid database result");
    }

    return Response.json(
      {
        id: row.id,
        title: metadata.title,
        url: metadata.url,
        type: "link",
        metadata,
        roomId,
        createdAt: row.created_at instanceof Date
          ? row.created_at.toISOString()
          : row.created_at,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Synthesis artifact creation failed:", error);
    return Response.json(
      { error: "Failed to create artifact" },
      { status: 500 },
    );
  }
}

export const Route = createFileRoute("/api/synthesis/create-artifact")({
  server: {
    handlers: {
      POST: ({ request }) => postSynthesisCreateArtifactResponse(request),
    },
  },
});
