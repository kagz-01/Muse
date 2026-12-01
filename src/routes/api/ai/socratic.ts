import { createFileRoute } from "@tanstack/react-router";
import { completeWithGroq } from "../../../server/groq";

type JsonRecord = Record<string, unknown>;
type ContextItem = { title: string; note?: string };

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseContextItems(value: unknown): ContextItem[] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) return null;

  const items: ContextItem[] = [];
  for (const item of value) {
    if (
      !isRecord(item) ||
      typeof item.title !== "string" ||
      (item.note !== undefined && typeof item.note !== "string")
    ) {
      return null;
    }
    items.push({
      title: item.title,
      ...(typeof item.note === "string" ? { note: item.note } : {}),
    });
  }
  return items;
}

export async function socraticResponse(request: Request): Promise<Response> {
  try {
    const body: unknown = await request.json();
    if (!isRecord(body) || typeof body.recentText !== "string" || !body.recentText) {
      return Response.json({ error: "Missing recentText" }, { status: 400 });
    }

    const contextItems = parseContextItems(body.contextItems);
    if (!contextItems) {
      return Response.json({ error: "Invalid contextItems" }, { status: 400 });
    }

    const contextText = contextItems.length
      ? contextItems.map((item) => `- ${item.title}: ${item.note || ""}`).join("\n")
      : "No relevant context found.";
    const userName = typeof body.userName === "string" && body.userName
      ? body.userName
      : "Traveler";

    const content = await completeWithGroq([
      {
        role: "system",
        content:
          "You are the Muse AI Synthesis Engine, acting as a Socratic guide. Prompt deep introspection and unearth hidden themes. Generate ONE powerful, thought-provoking Socratic question that directly addresses the user's thought, challenges their assumptions or asks them to explore the underlying why, and stays within 1-2 sentences. Do not include an introduction or quotation marks; output the question only.",
      },
      {
        role: "user",
        content: `The user (${userName}) has just written:\n"${body.recentText}"\n\nRelated context from their digital vault:\n${contextText}`,
      },
    ]);

    let question = content.trim();
    if (question.startsWith('"') && question.endsWith('"')) {
      question = question.slice(1, -1);
    }
    return Response.json({ question });
  } catch (error) {
    console.error("Socratic question failed:", error);
    return Response.json(
      {
        error: "Failed to generate socratic question",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    );
  }
}

export const Route = createFileRoute("/api/ai/socratic")({
  server: {
    handlers: {
      POST: ({ request }) => socraticResponse(request),
    },
  },
});
