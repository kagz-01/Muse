import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../../server/auth";
import { queryDB } from "../../../server/db";
import { completeWithGroq } from "../../../server/groq";

type PublicItem = {
  user_id?: string;
  title: string | null;
  note: string | null;
};

type CognitiveProfile = {
  auraColor: string;
  intelligenceProfile: string;
  bio: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseCognitiveProfile(content: string): CognitiveProfile | null {
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch {
    return null;
  }
  if (!isRecord(value)) return null;
  if (
    typeof value.auraColor !== "string" ||
    !/^#[\da-f]{6}$/i.test(value.auraColor) ||
    typeof value.intelligenceProfile !== "string" ||
    typeof value.bio !== "string"
  ) {
    return null;
  }
  return {
    auraColor: value.auraColor,
    intelligenceProfile: value.intelligenceProfile,
    bio: value.bio,
  };
}

async function generateCognitiveProfile(
  userData: string,
): Promise<CognitiveProfile> {
  if (!userData.trim()) {
    return {
      auraColor: "#9ca3af",
      intelligenceProfile: "Wanderer",
      bio: "Exploring the void, waiting to leave a mark.",
    };
  }
  const content = await completeWithGroq([
    {
      role: "system",
      content:
        "You are the Muse AI Profiler. Analyze the user's public artifacts and return a JSON object with auraColor (a six-digit hex color), intelligenceProfile (a 1-3 word archetype), and bio (a poetic one-sentence reflection of their public thoughts).",
    },
    { role: "user", content: userData },
  ], { maxTokens: 512, responseFormat: "json_object" });
  const profile = parseCognitiveProfile(content);
  if (!profile) throw new Error("Groq returned an invalid cognitive profile.");
  return profile;
}

async function generateMatchReason(keywords: string[]): Promise<string> {
  if (!keywords.length) {
    return "Your connection is mysterious, born from unexplored potential.";
  }
  const content = await completeWithGroq([
    {
      role: "system",
      content:
        "You are the Muse AI Synthesis Engine. Two users share conceptual keywords in their digital gardens. Generate exactly one compelling sentence explaining why their minds resonate. Do not use their names; speak directly to the current user.",
    },
    { role: "user", content: `Shared keywords: ${keywords.join(", ")}` },
  ], { maxTokens: 128 });
  const reason = content.trim().replace(/^"(.*)"$/s, "$1");
  if (!reason) throw new Error("Groq returned an empty match explanation.");
  return reason;
}

function getKeywords(text: string): Set<string> {
  return new Set(
    text.toLowerCase().split(/\W+/).filter((word) => word.length > 4),
  );
}

function formatPublicItems(items: PublicItem[]): string {
  return items
    .map((item) => `${item.title ?? ""} ${item.note ?? ""}`)
    .join(" ");
}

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
    const currentUserItems = await queryDB<PublicItem>(
      `SELECT title, note FROM items
       WHERE user_id = $1 AND is_public = true`,
      userId,
    );
    const currentUserKeywords = getKeywords(formatPublicItems(currentUserItems));

    const users = await queryDB(
      `SELECT DISTINCT u.id, u.username, u.avatar_url, u.created_at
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
    const collaboratorIds = users.map((row) => String(row.id));
    const publicItems = collaboratorIds.length
      ? await queryDB<PublicItem>(
          `SELECT user_id, title, note FROM items
           WHERE user_id = ANY($1::uuid[]) AND is_public = true`,
          collaboratorIds,
      )
      : [];
    const itemsByUser = new Map<string, PublicItem[]>();
    for (const item of publicItems) {
      if (!item.user_id) continue;
      const items = itemsByUser.get(item.user_id) ?? [];
      items.push(item);
      itemsByUser.set(item.user_id, items);
    }

    const collaborators = await Promise.all(users.map(async (row, index) => {
      const id = String(row.id);
      const partnerItems = itemsByUser.get(id) ?? [];
      const partnerText = formatPublicItems(partnerItems);
      const partnerKeywords = getKeywords(partnerText);
      const sharedKeywords = [...currentUserKeywords]
          .filter((keyword) => partnerKeywords.has(keyword));
      const [profile, matchReason] = await Promise.all([
          generateCognitiveProfile(partnerText.slice(0, 500)),
          sharedKeywords.length
            ? generateMatchReason(sharedKeywords.slice(0, 5))
            : Promise.resolve("Connecting through the digital ether."),
      ]);
      const name = row.username || id.slice(0, 8);

      return {
          id,
          name,
          avatar: row.avatar_url ||
            `https://api.dicebear.com/7.x/avataaars/svg?seed=${row.username || id}`,
          role: profile.intelligenceProfile,
          status: ["Online", "Reflecting", "Deep Focus", "Offline"][index % 4],
          bio: profile.bio,
          sharedThemes: sharedKeywords.length
            ? sharedKeywords.slice(0, 3).map((word) =>
              word.charAt(0).toUpperCase() + word.slice(1)
            )
            : ["Exploration"],
          aura: profile.auraColor,
          intelligenceProfile: profile.intelligenceProfile,
          matchPercentage: Math.min(99, 50 + sharedKeywords.length * 5),
          matchReason,
          topCitedNode: partnerItems[0]?.title || "Mental Models",
      };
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
