import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { executeDB } from "../../server/db";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readTargetUserId(request: Request): Promise<string> {
  try {
    const body: unknown = await request.json();
    return isRecord(body) && typeof body.targetUserId === "string"
      ? body.targetUserId
      : "";
  } catch {
    return "";
  }
}

export async function postFollowResponse(
  request: Request,
): Promise<Response> {
  const userId = await getSessionUser(request);
  if (!userId) return new Response("Unauthorized", { status: 401 });
  if (isDemoUser(userId)) {
    return new Response("Demo users cannot mutate follows", { status: 403 });
  }

  const targetUserId = await readTargetUserId(request);
  if (!targetUserId) {
    return Response.json({ error: "targetUserId required" }, { status: 400 });
  }
  if (targetUserId === userId) {
    return Response.json({ error: "Cannot follow yourself" }, { status: 400 });
  }

  try {
    await executeDB(
      "INSERT INTO follows (follower_id, followee_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      userId,
      targetUserId,
    );
    return Response.json({ success: true, action: "followed" });
  } catch (error) {
    console.error("Follow request failed:", error);
    return new Response("Internal Server Error", { status: 500 });
  }
}

export const Route = createFileRoute("/api/followers/follow")({
  server: {
    handlers: {
      POST: ({ request }) => postFollowResponse(request),
    },
  },
});
