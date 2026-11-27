import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { queryDB } from "../../server/db";

export async function getFollowStatusResponse(
  request: Request,
): Promise<Response> {
  const userId = await getSessionUser(request);
  if (!userId) return new Response("Unauthorized", { status: 401 });

  const targetUserId = new URL(request.url).searchParams.get("targetUserId");
  if (!targetUserId) {
    return Response.json({ error: "targetUserId required" }, { status: 400 });
  }
  if (isDemoUser(userId)) return Response.json({ isFollowing: false });

  try {
    const rows = await queryDB(
      "SELECT 1 FROM follows WHERE follower_id = $1 AND followee_id = $2",
      userId,
      targetUserId,
    );
    return Response.json({ isFollowing: rows.length > 0 });
  } catch (error) {
    console.error("Follow status request failed:", error);
    return new Response("Internal Server Error", { status: 500 });
  }
}

export const Route = createFileRoute("/api/followers/status")({
  server: {
    handlers: {
      GET: ({ request }) => getFollowStatusResponse(request),
    },
  },
});
