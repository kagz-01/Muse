import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { queryDB } from "../../server/db";
import { extractPublicSpark } from "../../server/groq";

export async function extractJournalSparkResponse(
  request: Request,
  journalId: string,
): Promise<Response> {
  try {
    const userId = await getSessionUser(request);
    if (!userId) return new Response("Unauthorized", { status: 401 });
    if (isDemoUser(userId)) {
      return new Response("Demo users cannot extract sparks", { status: 403 });
    }

    const journalRows = await queryDB(
      "SELECT id, raw_thought FROM journal_entries WHERE id = $1 AND user_id = $2",
      journalId,
      userId,
    );
    if (!journalRows[0]) {
      return new Response("Journal entry not found or unauthorized", {
        status: 404,
      });
    }

    const entry = journalRows[0] as Record<string, unknown>;
    const rawThought = typeof entry.raw_thought === "string"
      ? entry.raw_thought
      : "";
    if (rawThought.length < 10) {
      return new Response("Journal entry too short to extract a spark", {
        status: 400,
      });
    }

    const spark = await extractPublicSpark(rawThought);
    const inserted = await queryDB(
      `INSERT INTO items (user_id, room_id, title, note, is_public)
       VALUES ($1, NULL, $2, $3, true) RETURNING *`,
      userId,
      "Spark of Insight",
      spark,
    );

    return Response.json({ success: true, spark: inserted[0] });
  } catch (error) {
    console.error("Error extracting spark:", error);
    return new Response("Internal Server Error", { status: 500 });
  }
}

export const Route = createFileRoute("/api/journal/$id/extract")({
  server: {
    handlers: {
      POST: ({ request, params }) =>
        extractJournalSparkResponse(request, params.id),
    },
  },
});
