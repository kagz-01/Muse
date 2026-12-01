import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../../server/auth";
import { queryDB } from "../../../server/db";
import { completeWithGroq } from "../../../server/groq";

const DEMO_COLLABORATIONS = [
  {
    id: "collab-demo-1",
    title: "Launch a civic reflection pulse",
    description:
      "Convert this week’s public civic insights into a shared stream for local changemakers.",
    circleName: "Local Politics Watch",
    participants: 4,
    urgency: "High",
    actionLabel: "Open collaboration",
  },
  {
    id: "collab-demo-2",
    title: "Build a relational insight capsule",
    description:
      "Take your current relationship patterns and shape them into a guided circle discussion.",
    circleName: "Modern Romance & Relationships",
    participants: 3,
    urgency: "Medium",
    actionLabel: "Propose ritual",
  },
];

type UserItem = {
  title: string | null;
  note: string | null;
};

async function generateCollaborationDescription(
  keywords: string[],
): Promise<string> {
  if (!keywords.length || !process.env.GROQ_API_KEY) {
    return "You share overlapping interests in the digital ether.";
  }
  const content = await completeWithGroq([
    {
      role: "system",
      content:
        "You are the Muse AI Synthesis Engine. Generate exactly one compelling sentence explaining why a user might resonate with the given conceptual keywords. Do not use names; speak directly to the user.",
    },
    { role: "user", content: `Shared keywords: ${keywords.join(", ")}` },
  ], { maxTokens: 128 });
  const description = content.trim().replace(/^"(.*)"$/s, "$1");
  if (!description) {
    throw new Error("Groq returned an empty collaboration description.");
  }
  return description;
}

export async function getCommunityCollaborationsResponse(
  request: Request,
): Promise<Response> {
  const userId = await getSessionUser(request);
  if (isDemoUser(userId)) {
    return Response.json({ collaborations: DEMO_COLLABORATIONS });
  }

  try {
    const circles = await queryDB(
      `SELECT id, name, description, theme, member_count, recent_activity
       FROM circles
       ORDER BY member_count DESC
       LIMIT 4`,
    );
    const userItems = userId
      ? await queryDB<UserItem>(
        `SELECT title, note FROM items
         WHERE user_id = $1 AND is_public = true
         LIMIT 20`,
        userId,
      )
      : [];
    const keywords = Array.from(new Set(
      userItems
        .flatMap((item) => [item.title ?? "", item.note ?? ""])
        .join(" ")
        .toLowerCase()
        .split(/\W+/)
        .filter((word) => word.length > 4),
    )).slice(0, 10);

    const collaborations = await Promise.all(circles.map(async (circle) => {
      const theme = String(circle.theme || "Emergent");
      const count = Number(circle.member_count) || 0;
      const circleName = String(circle.name);
      return {
        id: `collab-${String(circle.id)}`,
        title: `Start a shared inquiry in ${circleName}`,
        description: keywords.length
          ? await generateCollaborationDescription([
            theme,
            ...keywords.slice(0, 3),
          ])
          : `Invite thinkers into ${theme.toLowerCase()} through a short active pulse across the circle.`,
        circleName,
        participants: Math.max(3, count || 1),
        urgency: count > 80 ? "High" : count > 30 ? "Medium" : "Low",
        actionLabel: "Open collaboration",
      };
    }));

    return Response.json({ collaborations });
  } catch (error) {
    console.error("Failed to fetch collaboration sparks:", error);
    return Response.json({ error: "Failed to fetch collaborations" }, {
      status: 500,
    });
  }
}

export const Route = createFileRoute("/api/community/collaborations")({
  server: {
    handlers: {
      GET: ({ request }) => getCommunityCollaborationsResponse(request),
    },
  },
});
