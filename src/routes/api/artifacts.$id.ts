import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { executeDB } from "../../server/db";

export async function deleteRoomArtifactResponse(
  request: Request,
  artifactId: string,
): Promise<Response> {
  const userId = await getSessionUser(request);
  if (!userId) return new Response("Unauthorized", { status: 401 });
  if (isDemoUser(userId)) {
    return new Response("Demo users cannot delete artifacts", { status: 403 });
  }

  try {
    const result = await executeDB(
      `DELETE FROM artifacts a
       USING rooms r
       WHERE a.id = $1 AND a.room_id = r.id AND r.user_id = $2`,
      artifactId,
      userId,
    );
    if (!result.rowCount) return new Response("Not found", { status: 404 });
    return Response.json({ success: true });
  } catch (error) {
    console.error("Room artifact deletion failed.", error);
    return new Response("Unable to delete artifact.", { status: 500 });
  }
}

export const Route = createFileRoute("/api/artifacts/$id")({
  server: {
    handlers: {
      DELETE: ({ request, params }) =>
        deleteRoomArtifactResponse(request, params.id),
    },
  },
});
