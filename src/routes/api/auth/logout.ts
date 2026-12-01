import { createFileRoute } from "@tanstack/react-router";
import {
  clearDemoCookie,
  clearSessionCookie,
  removeSession,
} from "../../../server/auth";

export async function postLogoutResponse(request: Request): Promise<Response> {
  await removeSession(request);
  const headers = new Headers();
  clearSessionCookie(headers);
  clearDemoCookie(headers);
  return Response.json({ success: true }, { headers });
}

export const Route = createFileRoute("/api/auth/logout")({
  server: {
    handlers: {
      POST: async ({ request }) => await postLogoutResponse(request),
    },
  },
});
