import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../../server/auth";
import { queryDB } from "../../../server/db";

const DEMO_COLLABORATORS = [
  {
    id: "demo-col1",
    name: "Amara Osei",
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=amara",
    role: "Synthesizer",
    status: "Online",
    bio: "Product designer exploring the intersection of AI and human behavior.",
    sharedThemes: ["Design", "AI", "Psychology"],
    aura: "#10b981",
    intelligenceProfile: "Synthesizer",
    matchPercentage: 94,
    topCitedNode: "Empathy in Product Design",
  },
  {
    id: "demo-col2",
    name: "Kofi Mensah",
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=kofi",
    role: "Architect",
    status: "Deep Focus",
    bio: "Systems engineer. Obsessed with elegant abstractions and distributed systems.",
    sharedThemes: ["Systems", "Engineering", "Focus"],
    aura: "#6366f1",
    intelligenceProfile: "Architect",
    matchPercentage: 87,
    topCitedNode: "First Principles in Engineering",
  },
  {
    id: "demo-col3",
    name: "Zara Kimani",
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=zara",
    role: "Challenger",
    status: "Reflecting",
    bio: "Philosopher-poet. Writing about language, consciousness, and the edges of thought.",
    sharedThemes: ["Philosophy", "Language", "Consciousness"],
    aura: "#f59e0b",
    intelligenceProfile: "Challenger",
    matchPercentage: 79,
    topCitedNode: "The Limits of Language",
  },
];

export async function getCommunityCollaboratorsResponse(
  request: Request,
): Promise<Response> {
  const userId = await getSessionUser(request);
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (isDemoUser(userId)) {
    return Response.json({ collaborators: DEMO_COLLABORATORS });
  }

  try {
    const users = await queryDB(
      `SELECT u.id, u.username, u.avatar_url
       FROM users u
       LEFT JOIN entanglements e ON (
         ((e.requester_id = $1 AND e.addressee_id = u.id)
           OR (e.requester_id = u.id AND e.addressee_id = $1))
         AND e.status = 'accepted'
       )
       WHERE u.id <> $1
         AND (
           u.preferences->'privacySecurity'->>'accountVisibility' = 'public'
           OR e.id IS NOT NULL
         )
       ORDER BY u.created_at DESC
       LIMIT 10`,
      userId,
    );
    const collaborators = users.map((row, index) => ({
      id: String(row.id),
      name: row.username || String(row.id).slice(0, 8),
      avatar: row.avatar_url ||
        `https://api.dicebear.com/7.x/avataaars/svg?seed=${row.username || row.id}`,
      role: "Muse collaborator",
      status: ["Online", "Reflecting", "Deep Focus", "Offline"][index % 4],
      bio: "A Muse community collaborator.",
      sharedThemes: ["Ideas", "Synthesis"],
      aura: "#6366f1",
      intelligenceProfile: "Systems thinker",
      matchPercentage: 60 + (index % 30),
      matchReason: "Potential thematic overlap across public Muse signals.",
      topCitedNode: "Mental Models",
    }));
    return Response.json({ collaborators });
  } catch (error) {
    console.error("Failed to fetch community collaborators:", error);
    return Response.json({ error: "Failed to fetch collaborators" }, {
      status: 500,
    });
  }
}

export const Route = createFileRoute("/api/community/collaborators")({
  server: {
    handlers: {
      GET: ({ request }) => getCommunityCollaboratorsResponse(request),
    },
  },
});
