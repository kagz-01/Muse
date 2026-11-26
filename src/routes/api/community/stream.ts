import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../../server/auth";
import { queryDB } from "../../../server/db";

const DEMO_STREAM = [
  {
    id: "demo-s1",
    author: {
      name: "Amara Osei",
      avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=amara",
      aura: "energized",
    },
    content:
      "The most dangerous assumption in product design is that users know what they want. They know what they feel. Your job is to translate.",
    timestamp: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    tags: ["product", "design", "empathy"],
    alignCount: 47,
    challengeCount: 3,
    isFavorited: false,
  },
  {
    id: "demo-s2",
    author: {
      name: "Kofi Mensah",
      avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=kofi",
      aura: "reflective",
    },
    content:
      "Attention is the only truly non-renewable resource. Every notification is a withdrawal. Every deep work session is a deposit.",
    timestamp: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    tags: ["focus", "productivity", "attention"],
    alignCount: 82,
    challengeCount: 11,
    isFavorited: false,
  },
  {
    id: "demo-s3",
    author: {
      name: "Zara Kimani",
      avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=zara",
      aura: "creative",
    },
    content:
      "Language isn't just how we communicate ideas — it's how we imprison them. The moment a feeling becomes a word, something ineffable is lost.",
    timestamp: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
    tags: ["philosophy", "language", "consciousness"],
    alignCount: 61,
    challengeCount: 28,
    isFavorited: false,
  },
];

export async function getCommunityStreamResponse(
  request: Request,
): Promise<Response> {
  const userId = await getSessionUser(request);
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (isDemoUser(userId)) return Response.json({ stream: DEMO_STREAM });

  try {
    const rows = await queryDB(
      `SELECT j.id, j.raw_thought AS content, j.tags, j.mood, j.is_favorited,
              j.created_at AS timestamp, u.username AS author_name,
              u.avatar_url AS author_avatar, u.id AS author_id
       FROM journal_entries j
       JOIN users u ON u.id = j.user_id
       LEFT JOIN entanglements e ON (
         ((e.requester_id = $1 AND e.addressee_id = j.user_id)
           OR (e.requester_id = j.user_id AND e.addressee_id = $1))
         AND e.status = 'accepted'
       )
       WHERE j.is_public = true
         AND (
           u.preferences->'privacySecurity'->>'accountVisibility' = 'public'
           OR u.id = $1
           OR (
             u.preferences->'privacySecurity'->>'accountVisibility'
               IN ('private', 'connections')
             AND e.id IS NOT NULL
           )
         )
       ORDER BY j.created_at DESC
       LIMIT 50`,
      userId,
    );
    const stream = rows.map((row) => {
      const createdAt = new Date(String(row.timestamp));
      if (!Number.isFinite(createdAt.getTime())) {
        throw new Error("Community stream entry has an invalid timestamp.");
      }
      return {
        id: String(row.id),
        author: {
          name: row.author_name || "Anonymous",
          avatar: row.author_avatar ||
            `https://api.dicebear.com/7.x/avataaars/svg?seed=${row.author_name || "Muse"}`,
          aura: row.mood || "reflective",
        },
        content: row.content,
        timestamp: createdAt.toISOString(),
        tags: Array.isArray(row.tags) ? row.tags : [],
        alignCount: 0,
        challengeCount: 0,
        isFavorited: row.is_favorited === true,
      };
    });
    return Response.json({ stream });
  } catch (error) {
    console.error("Failed to fetch community stream:", error);
    return Response.json({ error: "Failed to fetch community stream" }, {
      status: 500,
    });
  }
}

export const Route = createFileRoute("/api/community/stream")({
  server: {
    handlers: {
      GET: ({ request }) => getCommunityStreamResponse(request),
    },
  },
});
