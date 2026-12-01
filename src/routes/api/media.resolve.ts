import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../server/auth";
import {
  InvalidMediaInputError,
  resolveOwnedMediaReference,
} from "../../server/media";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function resolveMediaResponse(
  request: Request,
): Promise<Response> {
  const userId = await getSessionUser(request);
  if (!userId || isDemoUser(userId)) {
    return new Response("Sign in to access media.", { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response("Invalid JSON body.", { status: 400 });
  }
  if (!isRecord(body)) return new Response("Invalid JSON body.", { status: 400 });

  try {
    const url = await resolveOwnedMediaReference(body.storageRef, userId);
    return Response.json({ url });
  } catch (error) {
    if (error instanceof InvalidMediaInputError) {
      return new Response(error.message, { status: 400 });
    }
    throw error;
  }
}

export const Route = createFileRoute("/api/media/resolve")({
  server: {
    handlers: {
      POST: ({ request }) => resolveMediaResponse(request),
    },
  },
});
