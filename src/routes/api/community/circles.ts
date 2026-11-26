import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../../server/auth";
import { queryDB, withTransaction } from "../../../server/db";

const DEMO_CIRCLES = [
  {
    id: "demo-c1",
    name: "Deep Work Collective",
    description:
      "A circle for practitioners of deep, focused work. We share strategies, challenges, and breakthroughs.",
    theme: "Focus & Mastery",
    memberCount: 14,
    recentActivity: "Someone shared a 90-minute session protocol.",
    isJoined: false,
  },
  {
    id: "demo-c2",
    name: "Builders & Makers",
    description:
      "For those building in public. Weekly check-ins, accountability, and feedback on live projects.",
    theme: "Creation & Craft",
    memberCount: 31,
    recentActivity: "New project launched: an AI-powered journaling tool.",
    isJoined: false,
  },
];

type CircleInput = {
  name: string;
  description: string;
  theme: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseCircleInput(value: unknown): CircleInput | null {
  if (!isRecord(value)) return null;
  const name = typeof value.name === "string" ? value.name.trim() : "";
  const description = typeof value.description === "string"
    ? value.description.trim()
    : "";
  const theme = typeof value.theme === "string" ? value.theme.trim() : "";
  if (!name || !description || !theme) return null;
  return { name, description, theme };
}

export async function getCommunityCirclesResponse(
  request: Request,
): Promise<Response> {
  const userId = await getSessionUser(request);
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (isDemoUser(userId)) return Response.json({ circles: DEMO_CIRCLES });

  try {
    const rows = await queryDB(
      `SELECT c.id, c.name, c.description, c.theme, c.recent_activity,
              COUNT(cm.user_id)::int AS member_count,
              EXISTS (
                SELECT 1 FROM circle_members my_membership
                WHERE my_membership.circle_id = c.id
                  AND my_membership.user_id = $1
              ) AS is_joined
       FROM circles c
       LEFT JOIN circle_members cm ON cm.circle_id = c.id
       GROUP BY c.id
       ORDER BY member_count DESC, c.created_at DESC`,
      userId,
    );
    const circles = rows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      description: typeof row.description === "string" ? row.description : "",
      theme: typeof row.theme === "string" ? row.theme : "Emergent",
      memberCount: Number(row.member_count ?? 0),
      recentActivity: typeof row.recent_activity === "string"
        ? row.recent_activity
        : "",
      isJoined: row.is_joined === true,
    }));
    return Response.json({ circles });
  } catch (error) {
    console.error("Failed to fetch community circles:", error);
    return Response.json({ error: "Failed to fetch circles" }, { status: 500 });
  }
}

export async function postCommunityCircleResponse(
  request: Request,
): Promise<Response> {
  const userId = await getSessionUser(request);
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (isDemoUser(userId)) {
    return Response.json({ error: "Not available in demo mode" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const input = parseCircleInput(body);
  if (!input) {
    return Response.json(
      { error: "Name, description, and theme are required" },
      { status: 400 },
    );
  }

  try {
    const circleId = await withTransaction(async (client) => {
      const result = await client.query<{ id: string }>(
        `INSERT INTO circles
           (name, description, theme, member_count, recent_activity, created_by)
           VALUES ($1, $2, $3, 1, to_jsonb($4::text), $5)
         RETURNING id`,
        [input.name, input.description, input.theme, "Circle founded.", userId],
      );
      const id = result.rows[0]?.id;
      if (!id) throw new Error("Circle creation returned no identifier.");
      await client.query(
        `INSERT INTO circle_members (circle_id, user_id, role)
         VALUES ($1, $2, 'founder')`,
        [id, userId],
      );
      return id;
    });
    return Response.json({ success: true, circleId }, { status: 201 });
  } catch (error) {
    console.error("Failed to create community circle:", error);
    return Response.json({ error: "Failed to create circle" }, { status: 500 });
  }
}

export const Route = createFileRoute("/api/community/circles")({
  server: {
    handlers: {
      GET: async ({ request }) => getCommunityCirclesResponse(request),
      POST: async ({ request }) => postCommunityCircleResponse(request),
    },
  },
});
