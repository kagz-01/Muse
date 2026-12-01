import { createFileRoute } from "@tanstack/react-router";
import process from "node:process";
import { getSessionUser } from "../../../server/auth";
import { completeWithGroq } from "../../../server/groq";

const FALLBACK_EMOJIS = ["✨", "🧠", "🌱"];

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isEmoji(value: string): boolean {
  return /^[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\uFE0E\uFE0F\u200D]+$/u
    .test(value);
}

export async function suggestEmojiResponse(request: Request): Promise<Response> {
  try {
    const userId = await getSessionUser(request);
    if (!userId) return new Response("Unauthorized", { status: 401 });

    const body: unknown = await request.json().catch(() => null);
    if (!isRecord(body) || typeof body.sentence !== "string") {
      return new Response("Sentence is required", { status: 400 });
    }

    const sentence = body.sentence;
    if (!sentence) return new Response("Sentence is required", { status: 400 });

    if (!process.env.GROQ_API_KEY) {
      return Response.json({ emojis: FALLBACK_EMOJIS });
    }
    if (!sentence.trim()) {
      return Response.json({ emojis: ["✍️", "💭", "📓"] });
    }

    const content = await completeWithGroq(
      [
        {
          role: "system",
          content:
            'Choose three emojis that best match the user sentence. Return only JSON in the form {"emojis":["emoji1","emoji2","emoji3"]}, with exactly three emoji strings and no other text.',
        },
        { role: "user", content: sentence },
      ],
      { maxTokens: 80, responseFormat: "json_object" },
    );
    const parsed: unknown = JSON.parse(content);
    if (
      !isRecord(parsed) ||
      !Array.isArray(parsed.emojis) ||
      parsed.emojis.length !== 3 ||
      !parsed.emojis.every(
        (emoji) => typeof emoji === "string" && isEmoji(emoji),
      )
    ) {
      throw new Error("Groq returned an invalid emoji suggestion response");
    }

    return Response.json({ emojis: parsed.emojis });
  } catch (error) {
    console.error("Failed to suggest emojis:", error);
    return new Response("Internal Server Error", { status: 500 });
  }
}

export const Route = createFileRoute("/api/ai/suggest-emoji")({
  server: {
    handlers: {
      POST: ({ request }) => suggestEmojiResponse(request),
    },
  },
});
