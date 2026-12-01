import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { queryDB } from "../../server/db";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function getItemAnnotationsResponse(
  request: Request,
  itemId: string,
): Promise<Response> {
  const userId = await getSessionUser(request);
  if (!userId) return new Response("Unauthorized", { status: 401 });
  if (isDemoUser(userId)) {
    return Response.json({ success: true, annotations: [] });
  }

  try {
    const access = await queryDB(
      `SELECT i.id
       FROM items i
       LEFT JOIN rooms r ON r.id = i.room_id
       LEFT JOIN room_collaborators rc ON rc.room_id = r.id
       WHERE i.id = $1
         AND (i.is_public = true OR i.user_id = $2 OR rc.user_id = $2)`,
      itemId,
      userId,
    );
    if (!access[0]) return new Response("Forbidden", { status: 403 });

    const rows = await queryDB(
      `SELECT a.id, a.annotation, a.created_at,
              u.id AS author_id, u.username AS author_name,
              u.avatar_url AS author_avatar
       FROM item_annotations a
       JOIN users u ON u.id = a.user_id
       WHERE a.item_id = $1
       ORDER BY a.created_at ASC`,
      itemId,
    );
    return Response.json({
      success: true,
      annotations: rows.map((row) => ({
        id: String(row.id),
        annotation: String(row.annotation),
        createdAt: row.created_at instanceof Date ||
            typeof row.created_at === "string"
          ? row.created_at
          : null,
        authorId: String(row.author_id),
        authorName: typeof row.author_name === "string"
          ? row.author_name
          : "Unknown",
        authorAvatar: typeof row.author_avatar === "string"
          ? row.author_avatar
          : undefined,
      })),
    });
  } catch (error) {
    console.error("Unable to load item annotations.", error);
    return new Response("Unable to load annotations.", { status: 500 });
  }
}

export async function postItemAnnotationResponse(
  request: Request,
  itemId: string,
): Promise<Response> {
  const userId = await getSessionUser(request);
  if (!userId) return new Response("Unauthorized", { status: 401 });
  if (isDemoUser(userId)) {
    return new Response("Demo users cannot add annotations", { status: 403 });
  }

  const body: unknown = await request.json().catch(() => null);
  const annotation = isRecord(body) && typeof body.annotation === "string"
    ? body.annotation.trim()
    : "";
  if (!annotation) {
    return new Response("Annotation text is required", { status: 400 });
  }

  try {
    const access = await queryDB(
      `SELECT i.id
       FROM items i
       LEFT JOIN rooms r ON r.id = i.room_id
       LEFT JOIN room_collaborators rc ON rc.room_id = r.id
       WHERE i.id = $1
         AND (i.is_public = true OR i.user_id = $2 OR rc.user_id = $2)`,
      itemId,
      userId,
    );
    if (!access[0]) return new Response("Forbidden", { status: 403 });

    const users = await queryDB(
      "SELECT id, username, avatar_url FROM users WHERE id = $1",
      userId,
    );
    const author = users[0];
    if (!author) throw new Error("The annotation author was not found.");
    const rows = await queryDB(
      `INSERT INTO item_annotations (item_id, user_id, annotation)
       VALUES ($1, $2, $3)
       RETURNING id, annotation, created_at`,
      itemId,
      userId,
      annotation,
    );
    const inserted = rows[0];
    if (!inserted) throw new Error("The saved annotation was not returned.");
    const authorName = typeof author.username === "string"
      ? author.username
      : "Unknown";
    return Response.json({
      success: true,
      annotation: {
        id: String(inserted.id),
        annotation: String(inserted.annotation),
        createdAt: inserted.created_at instanceof Date ||
            typeof inserted.created_at === "string"
          ? inserted.created_at
          : null,
        authorId: String(author.id),
        authorName,
        authorAvatar: typeof author.avatar_url === "string"
          ? author.avatar_url
          : undefined,
      },
    });
  } catch (error) {
    console.error("Unable to create item annotation.", error);
    return new Response("Unable to create annotation.", { status: 500 });
  }
}

export const Route = createFileRoute("/api/items/$id/annotate")({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        getItemAnnotationsResponse(request, params.id),
      POST: ({ request, params }) =>
        postItemAnnotationResponse(request, params.id),
    },
  },
});
