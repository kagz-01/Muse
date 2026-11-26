import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { queryDB } from "../../server/db";
import { completeWithGroq } from "../../server/groq";

type JsonRecord = Record<string, unknown>;

type Blueprint = {
  theme: string;
  summary: string;
  socratic_questions: string[];
};

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseBlueprint(content: string): Blueprint | null {
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch {
    return null;
  }
  if (!isRecord(value)) return null;
  const questions = value.socratic_questions;
  if (
    typeof value.theme !== "string" ||
    typeof value.summary !== "string" ||
    !Array.isArray(questions) ||
    !questions.every((question) => typeof question === "string")
  ) {
    return null;
  }
  return { theme: value.theme, summary: value.summary, socratic_questions: questions };
}

export async function createParallelSynthesisResponse(
  request: Request,
): Promise<Response> {
  const userId = await getSessionUser(request);
  if (!userId) return new Response("Unauthorized", { status: 401 });
  if (isDemoUser(userId)) {
    return new Response("Demo users cannot start parallel synthesis", {
      status: 403,
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }
  if (!isRecord(body) || typeof body.partnerId !== "string" ||
    !body.partnerId.trim()) {
    return new Response("Partner ID required", { status: 400 });
  }
  const partnerId = body.partnerId.trim();
  if (partnerId === userId) {
    return new Response("Cannot synthesize with yourself", { status: 400 });
  }

  try {
    const users = await queryDB<{ id: string; name: string | null }>(
      "SELECT id, name FROM users WHERE id = $1 OR id = $2",
      userId,
      partnerId,
    );
    const user = users.find((candidate) => candidate.id === userId);
    const partner = users.find((candidate) => candidate.id === partnerId);
    if (!user) return new Response("User not found", { status: 404 });
    if (!partner) return new Response("Partner not found", { status: 404 });

    const entanglements = await queryDB(
      `SELECT id FROM entanglements
       WHERE ((requester_id = $1 AND addressee_id = $2)
         OR (requester_id = $2 AND addressee_id = $1))
         AND status = 'accepted'`,
      userId,
      partnerId,
    );
    if (!entanglements.length) {
      return new Response("Partner not authorized for parallel synthesis", {
        status: 403,
      });
    }

    const [userItems, partnerItems] = await Promise.all([
      queryDB<{ title: string | null; note: string | null; type: string | null }>(
        `SELECT title, note, type FROM items
         WHERE user_id = $1 AND is_public = true
         LIMIT 50`,
        userId,
      ),
      queryDB<{ title: string | null; note: string | null; type: string | null }>(
        `SELECT title, note, type FROM items
         WHERE user_id = $1 AND is_public = true
         LIMIT 50`,
        partnerId,
      ),
    ]);
    const formatItems = (
      items: { title: string | null; note: string | null; type: string | null }[],
    ) => items.map((item) => `${item.title ?? ""}: ${item.note ?? ""}`).join("\n");
    const userData = formatItems(userItems);
    const partnerData = formatItems(partnerItems);
    if (!userData && !partnerData) {
      return new Response(
        "Not enough public data from either user to synthesize",
        { status: 400 },
      );
    }

    let content: string;
    try {
      content = await completeWithGroq([
        {
          role: "system",
          content:
            "You are the Muse AI Synthesis Engine. Analyze the cognitive intersections between two users and their public knowledge fragments. Identify profound conceptual overlaps, shared themes, and questions they are exploring from different angles. Return a JSON object with a string theme, a concise string summary, and an array of 2-3 socratic_questions.",
        },
        {
          role: "user",
          content: `User A (${user.name ?? "Muse member"}) Data:\n${userData}\n\nUser B (${partner.name ?? "Muse member"}) Data:\n${partnerData}`,
        },
      ], { maxTokens: 1024, responseFormat: "json_object" });
    } catch (error) {
      console.error("Parallel synthesis provider failed:", error);
      return new Response("Unable to synthesize a parallel preview", {
        status: 502,
      });
    }
    const blueprint = parseBlueprint(content);
    if (!blueprint) {
      console.error("Parallel synthesis provider returned an invalid blueprint");
      return new Response("Unable to synthesize a parallel preview", {
        status: 502,
      });
    }

    const title = `Parallel Synthesis: ${user.name ?? "Muse member"} & ${
      partner.name ?? "Muse member"
    }`;
    const threads = await queryDB(
      `INSERT INTO threads (user_id, partner_id, title, ai_blueprint, description)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      userId,
      partnerId,
      title,
      JSON.stringify(blueprint),
      blueprint.summary,
    );
    if (!threads[0]) {
      console.error("Parallel synthesis thread was not returned after insert");
      return new Response("Unable to save parallel preview", { status: 500 });
    }
    return Response.json({ success: true, thread: threads[0] });
  } catch (error) {
    console.error("Parallel synthesis failed:", error);
    return new Response("Unable to create parallel synthesis", {
      status: 500,
    });
  }
}

export const Route = createFileRoute("/api/threads/parallel")({
  server: {
    handlers: {
      POST: ({ request }) => createParallelSynthesisResponse(request),
    },
  },
});
