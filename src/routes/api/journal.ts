import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { queryDB } from "../../server/db";
import {
  listJournalEntries,
  mapJournalRow,
  parseJournalAttachments,
} from "../../server/journal";
import { generateBlockchainHash } from "../../server/crypto";
import {
  InvalidMediaInputError,
  normalizeJournalAttachmentUrls,
} from "../../server/media";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function createJournalEntryResponse(
  request: Request,
): Promise<Response> {
  const userId = await getSessionUser(request);
  if (!userId) return new Response("Unauthorized", { status: 401 });
  if (isDemoUser(userId)) {
    return new Response("Demo users cannot create journal entries", {
      status: 403,
    });
  }

  try {
    const body: unknown = await request.json();
    if (!isRecord(body)) return new Response("Invalid request body", { status: 400 });

    const rawThought = typeof body.rawThought === "string"
      ? body.rawThought
      : "";
    if (!rawThought.trim()) {
      return new Response("Journal entry content is required", { status: 400 });
    }

    const blockchainHash = await generateBlockchainHash(rawThought);
    const threadId = typeof body.threadId === "string" ? body.threadId : null;
    if (threadId) {
      const thread = await queryDB(
        `SELECT t.id FROM threads t
         JOIN rooms r ON t.room_id = r.id
         LEFT JOIN room_collaborators rc ON rc.room_id = r.id
         WHERE t.id = $1 AND (r.user_id = $2 OR rc.user_id = $2)
         LIMIT 1`,
        threadId,
        userId,
      );
      if (!thread[0]) {
        return new Response("Thread not found or unauthorized", {
          status: 404,
        });
      }
    }

    let synthesizedContext = body.synthesizedContext ?? null;
    if (
        isRecord(synthesizedContext) &&
        synthesizedContext.attachments !== undefined
    ) {
        const attachments = parseJournalAttachments(
          synthesizedContext.attachments,
        );
        if (!attachments) return new Response("Invalid attachments", { status: 400 });
        synthesizedContext = {
          ...synthesizedContext,
          attachments: await normalizeJournalAttachmentUrls(attachments, userId),
        };
    }

    const rows = await queryDB(
      `INSERT INTO journal_entries (user_id,thread_id,raw_thought,blockchain_hash,mood,tags,is_favorited,is_pinned,is_archived,is_public,synthesized_context)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      userId,
      threadId,
      rawThought,
      blockchainHash,
      typeof body.mood === "string" ? body.mood : "reflective",
      Array.isArray(body.tags) ? body.tags : [],
      body.isFavorited === true,
      body.isPinned === true,
      body.isArchived === true,
      body.isPublic === true,
      synthesizedContext,
    );
    if (!rows[0]) throw new Error("Journal insert returned no entry");
    return Response.json({ success: true, entry: mapJournalRow(rows[0]) });
  } catch (error) {
    if (error instanceof InvalidMediaInputError) {
      return new Response(error.message, { status: 400 });
    }
    console.error("Journal creation failed:", error);
    return new Response("Internal Server Error", { status: 500 });
  }
}

export const Route = createFileRoute("/api/journal")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const userId = await getSessionUser(request);
        if (!userId) return new Response("Unauthorized", { status: 401 });
        if (isDemoUser(userId)) return Response.json([]);
        return Response.json(await listJournalEntries(userId));
      },
      POST: ({ request }) => createJournalEntryResponse(request),
    },
  },
});
