import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../../server/auth";
import { DEMO_USER } from "../../../server/demo-user";
import { queryDB } from "../../../server/db";
import { getDemoArraySeed } from "../../../utils/demo-seeds";

type ExportJournal = Record<string, unknown>;

function csvCell(value: unknown): string {
  const text = Array.isArray(value) ? value.join(",") : String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}

function csvTimestamp(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "number" && Number.isFinite(value)) {
    return new Date(value).toISOString();
  }
  return String(value ?? "");
}

export function journalsToCsv(journals: ExportJournal[]): string {
  const rows = journals.map((journal) => {
    const rawThought = journal.raw_thought ?? journal.body;
    const createdAt = journal.created_at ?? journal.createdAt;
    return [
      journal.id,
      rawThought,
      journal.mood,
      journal.tags,
      csvTimestamp(createdAt),
    ].map(csvCell).join(",");
  });

  return `id,raw_thought,mood,tags,created_at\n${rows.join("\n")}${
    rows.length > 0 ? "\n" : ""
  }`;
}

export async function getExportResponse(request: Request): Promise<Response> {
  const userId = await getSessionUser(request);
  if (!userId) return new Response("Unauthorized", { status: 401 });

  const format = new URL(request.url).searchParams.get("format") === "csv"
    ? "csv"
    : "json";
  const isCsv = format === "csv";
  const contentDisposition = isCsv
    ? 'attachment; filename="muse_export.csv"'
    : 'attachment; filename="muse_export.json"';

  let user: unknown;
  let journals: ExportJournal[];
  if (isDemoUser(userId)) {
    user = DEMO_USER;
    journals = getDemoArraySeed("muse_journal_v2") ?? [];
  } else {
    const [users, rows] = await Promise.all([
      queryDB(
        "SELECT username, email, created_at FROM users WHERE id = $1",
        userId,
      ),
      queryDB(
        `SELECT id, raw_thought, mood, tags, is_favorited, created_at, updated_at
         FROM journal_entries
         WHERE user_id = $1
         ORDER BY created_at DESC`,
        userId,
      ),
    ]);
    user = users[0];
    journals = rows;
  }

  if (isCsv) {
    return new Response(journalsToCsv(journals), {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": contentDisposition,
      },
    });
  }

  return Response.json(
    { user, journals, exportDate: new Date().toISOString() },
    { headers: { "Content-Disposition": contentDisposition } },
  );
}

export const Route = createFileRoute("/api/user/export")({
  server: {
    handlers: {
      GET: ({ request }) => getExportResponse(request),
    },
  },
});
