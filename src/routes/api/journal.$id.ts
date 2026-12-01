import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { queryDB } from "../../server/db";
import { generateBlockchainHash } from "../../server/crypto";
import {
  deleteJournalEntry,
  mapJournalRow,
  parseJournalAttachments,
  parseLinkedJournalArtifacts,
} from "../../server/journal";
import {
  InvalidMediaInputError,
  normalizeJournalAttachmentUrls,
} from "../../server/media";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function updateJournalEntryResponse(
  request: Request,
  entryId: string,
): Promise<Response> {
  const userId = await getSessionUser(request);
  if (!userId || isDemoUser(userId)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const body: unknown = await request.json().catch(() => null);
  if (!isRecord(body)) return new Response("Invalid JSON", { status: 400 });

  const fields: Array<[string, string]> = [
    ["mood", "mood"],
    ["tags", "tags"],
    ["isFavorited", "is_favorited"],
    ["isPinned", "is_pinned"],
    ["isArchived", "is_archived"],
    ["isPublic", "is_public"],
  ];
  const clauses = ["updated_at=NOW()"];
  const values: unknown[] = [];

  if (body.rawThought !== undefined) {
    if (typeof body.rawThought !== "string") {
      return new Response("Journal entry content must be text", { status: 400 });
    }
    values.push(body.rawThought);
    clauses.push(`raw_thought=$${values.length}`);
    values.push(await generateBlockchainHash(body.rawThought));
    clauses.push(`blockchain_hash=$${values.length}`);
  }
  for (const [key, column] of fields) {
    if (body[key] !== undefined) {
      values.push(body[key]);
      clauses.push(`${column}=$${values.length}`);
    }
  }

  const contextUpdates: Record<string, unknown> = {};
  if (body.customMood !== undefined) {
    if (typeof body.customMood !== "string") {
      return new Response("Custom mood must be text", { status: 400 });
    }
    contextUpdates.customMood = body.customMood;
  }
  if (body.attachments !== undefined) {
    const attachments = parseJournalAttachments(body.attachments);
    if (!attachments) return new Response("Invalid attachments", { status: 400 });
    try {
      contextUpdates.attachments = await normalizeJournalAttachmentUrls(
        attachments,
        userId,
      );
    } catch (error) {
      if (error instanceof InvalidMediaInputError) {
        return new Response(error.message, { status: 400 });
      }
      throw error;
    }
  }
  if (body.linkedArtifacts !== undefined) {
    const linkedArtifacts = parseLinkedJournalArtifacts(body.linkedArtifacts);
    if (!linkedArtifacts) return new Response("Invalid linked artifacts", { status: 400 });
    contextUpdates.linkedArtifacts = linkedArtifacts;
  }
  if (Object.keys(contextUpdates).length > 0) {
    values.push(JSON.stringify(contextUpdates));
    clauses.push(
      `synthesized_context=COALESCE(synthesized_context, '{}'::jsonb)||$${values.length}::jsonb`,
    );
  }

  values.push(entryId, userId);
  const rows = await queryDB(
    `UPDATE journal_entries SET ${clauses.join(",")} WHERE id=$${values.length - 1} AND user_id=$${values.length} RETURNING *`,
    ...values,
  );
  return rows[0]
    ? Response.json({ success: true, entry: mapJournalRow(rows[0]) })
    : new Response("Not found", { status: 404 });
}

export async function getJournalEntryResponse(
  request: Request,
  entryId: string,
): Promise<Response> {
  const userId = await getSessionUser(request);
  if (!userId) return new Response("Unauthorized", { status: 401 });
  if (isDemoUser(userId)) return new Response("Not found", { status: 404 });

  const rows = await queryDB(
    "SELECT * FROM journal_entries WHERE id = $1 AND user_id = $2",
    entryId,
    userId,
  );
  return rows[0]
    ? Response.json(mapJournalRow(rows[0]))
    : new Response("Not found", { status: 404 });
}

export const Route = createFileRoute("/api/journal/$id")({
  server: { handlers: {
    GET: ({ request, params }) =>
      getJournalEntryResponse(request, params.id),
    PUT: ({ request, params }) => updateJournalEntryResponse(request, params.id),
    DELETE: async ({ request, params }) => {
      const userId = await getSessionUser(request);
      if (!userId || isDemoUser(userId)) return new Response("Unauthorized", { status:401 });
      return await deleteJournalEntry(userId,params.id) ? Response.json({success:true}) : new Response("Not found",{status:404});
    },
  }},
});
