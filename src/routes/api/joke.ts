import { createFileRoute } from "@tanstack/react-router";

export function getJokeResponse(): Response {
  return new Response(
    "Why did the Muse room stay organized? It kept every signal in context.",
    { headers: { "Content-Type": "text/plain; charset=utf-8" } },
  );
}

export const Route = createFileRoute("/api/joke")({
  server: {
    handlers: {
      GET: () => getJokeResponse(),
    },
  },
});
