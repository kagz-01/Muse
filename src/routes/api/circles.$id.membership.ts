import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { queryDB } from "../../server/db";

export async function getCircleMembershipResponse(
  request: Request,
  circleId: string,
): Promise<Response> {
  const userId = await getSessionUser(request);
  if (!userId) return new Response("Unauthorized", { status: 401 });
  if (isDemoUser(userId)) {
    return Response.json({ isMember: false, role: null });
  }

  const rows = await queryDB(
    "SELECT role FROM circle_members WHERE circle_id = $1 AND user_id = $2",
    circleId,
    userId,
  );
  return Response.json({
    isMember: rows.length > 0,
    role: (rows[0] as Record<string, unknown> | undefined)?.role || null,
  });
}

export const Route = createFileRoute("/api/circles/$id/membership")({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        getCircleMembershipResponse(request, params.id),
    },
  },
});
