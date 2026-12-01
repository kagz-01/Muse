import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { queryDB } from "../../server/db";

export async function getCircleMembersResponse(
  request: Request,
  circleId: string,
): Promise<Response> {
  const userId = await getSessionUser(request);
  if (!userId) return new Response("Unauthorized", { status: 401 });
  if (isDemoUser(userId)) return Response.json([]);

  const members = await queryDB(
    `SELECT u.id, u.username, u.name, u.avatar_url, cm.role, cm.added_at
     FROM circle_members cm
     JOIN users u ON u.id = cm.user_id
     WHERE cm.circle_id = $1
     ORDER BY cm.added_at DESC`,
    circleId,
  );
  return Response.json(members);
}

export const Route = createFileRoute("/api/circles/$id/members")({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        getCircleMembersResponse(request, params.id),
    },
  },
});
