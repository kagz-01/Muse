import { createFileRoute } from "@tanstack/react-router";
import { setDemoCookie } from "../../../server/auth";

export function postDemoResponse(): Response {
  const headers = new Headers();
  setDemoCookie(headers);
  headers.set("location", "/dashboard");
  return new Response(null, { status: 303, headers });
}

export const Route = createFileRoute("/api/auth/demo")({
  server: {
    handlers: {
      POST: () => postDemoResponse(),
    },
  },
});
