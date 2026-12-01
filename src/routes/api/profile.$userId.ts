import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { queryDB } from "../../server/db";

type ProfileRow = {
  id: string;
  username: string;
  name: string | null;
  bio: string | null;
  avatar_url: string | null;
  created_at: Date | string;
  current_streak: number | null;
  longest_streak: number | null;
  account_visibility: string;
  show_profile: string;
  show_insights: string;
  show_threads: string;
  is_connected: boolean;
};

type CountRow = { count: number | string };

function count(value: number | string | null | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
}

function isoDate(value: Date | string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    throw new Error("Public profile contains an invalid date.");
  }
  return date.toISOString();
}

export async function publicProfileResponse(
  request: Request,
  targetId: string,
): Promise<Response> {
  try {
    const viewerId = await getSessionUser(request);
    if (!viewerId) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (
      !/^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i
        .test(targetId)
    ) {
      return Response.json({ error: "Invalid profile id." }, { status: 400 });
    }

    const viewerDatabaseId = isDemoUser(viewerId) ? null : viewerId;
    const profiles = await queryDB<ProfileRow>(
      `SELECT u.id, u.username, u.name, u.bio, u.avatar_url, u.created_at,
              u.current_streak, u.longest_streak,
              COALESCE(u.preferences->'privacySecurity'->>'accountVisibility', 'public')
                AS account_visibility,
              COALESCE(u.preferences->'publicSettings'->>'showProfile', 'true')
                AS show_profile,
              COALESCE(u.preferences->'publicSettings'->>'showInsights', 'true')
                AS show_insights,
              COALESCE(u.preferences->'publicSettings'->>'showThreads', 'true')
                AS show_threads,
              EXISTS (
                SELECT 1 FROM entanglements e
                WHERE e.status = 'accepted'
                  AND (
                    (e.requester_id = $1::uuid AND e.addressee_id = u.id)
                    OR (e.requester_id = u.id AND e.addressee_id = $1::uuid)
                  )
              ) AS is_connected
       FROM users u
       WHERE u.id = $2::uuid`,
      viewerDatabaseId,
      targetId,
    );
    const profile = profiles[0];
    if (!profile) return Response.json({ error: "Profile not found." }, { status: 404 });

    const isOwner = viewerDatabaseId === profile.id;
    if (
      !isOwner &&
      (
        profile.show_profile === "false" ||
        (
          profile.account_visibility !== "public" &&
          profile.is_connected !== true
        )
      )
    ) {
      return Response.json({ error: "Profile not found." }, { status: 404 });
    }

    const showInsights = isOwner || profile.show_insights !== "false";
    const showThreads = isOwner || profile.show_threads !== "false";
    let stats: {
      publicEntries: number;
      currentStreak: number;
      longestStreak: number;
      communityViews: number | null;
      totalSynthesis: number | null;
      topMoods: Array<{ name: string; count: number }>;
      topTags: Array<{ name: string; count: number }>;
      recentSynthesis: Array<{
        id: string;
        title: string;
        createdAt: string;
        views: number;
      }>;
    } | null = null;

    if (showInsights) {
      const [entryRows, moodRows, tagRows, threadRows] = await Promise.all([
        queryDB<CountRow>(
          `SELECT COUNT(*)::int AS count
           FROM journal_entries
           WHERE user_id = $1 AND is_public = true AND is_archived = false`,
          profile.id,
        ),
        queryDB<{ mood: string; count: number | string }>(
          `SELECT LOWER(BTRIM(mood)) AS mood, COUNT(*)::int AS count
           FROM journal_entries
           WHERE user_id = $1 AND is_public = true AND is_archived = false
             AND mood IS NOT NULL AND BTRIM(mood) <> ''
           GROUP BY LOWER(BTRIM(mood))
           ORDER BY COUNT(*) DESC, LOWER(BTRIM(mood))
           LIMIT 5`,
          profile.id,
        ),
        queryDB<{ tag: string; count: number | string }>(
          `SELECT LOWER(BTRIM(tags_table.tag)) AS tag, COUNT(*)::int AS count
           FROM journal_entries
           CROSS JOIN LATERAL UNNEST(COALESCE(tags, ARRAY[]::text[]))
             AS tags_table(tag)
           WHERE user_id = $1 AND is_public = true AND is_archived = false
             AND BTRIM(tags_table.tag) <> ''
           GROUP BY LOWER(BTRIM(tags_table.tag))
           ORDER BY COUNT(*) DESC, LOWER(BTRIM(tags_table.tag))
           LIMIT 5`,
          profile.id,
        ),
        showThreads
          ? queryDB<{
            id: string;
            title: string;
            created_at: Date | string;
            views: number | string;
            total_synthesis: number | string;
            community_views: number | string;
          }>(
            `SELECT id, title, created_at,
                    CASE
                      WHEN (resonance_metrics->>'views') ~ '^[0-9]+$'
                        THEN (resonance_metrics->>'views')::int
                      ELSE 0
                    END AS views,
                    COUNT(*) OVER()::int AS total_synthesis,
                    SUM(
                      CASE
                        WHEN (resonance_metrics->>'views') ~ '^[0-9]+$'
                          THEN (resonance_metrics->>'views')::int
                        ELSE 0
                      END
                    ) OVER()::int AS community_views
             FROM threads
             WHERE user_id = $1 AND is_public = true
               AND is_archived = false AND is_vault = false
             ORDER BY created_at DESC
             LIMIT 3`,
            profile.id,
          )
          : Promise.resolve([]),
      ]);
      const latestThread = threadRows[0];

      stats = {
        publicEntries: count(entryRows[0]?.count),
        currentStreak: count(profile.current_streak),
        longestStreak: count(profile.longest_streak),
        communityViews: showThreads
          ? count(latestThread?.community_views)
          : null,
        totalSynthesis: showThreads
          ? count(latestThread?.total_synthesis)
          : null,
        topMoods: moodRows.map((row) => ({
          name: row.mood,
          count: count(row.count),
        })),
        topTags: tagRows.map((row) => ({
          name: row.tag,
          count: count(row.count),
        })),
        recentSynthesis: threadRows.map((row) => ({
          id: row.id,
          title: row.title,
          createdAt: isoDate(row.created_at),
          views: count(row.views),
        })),
      };
    }

    return Response.json({
      userId: profile.id,
      username: profile.username,
      displayName: profile.name || profile.username,
      bio: profile.bio || "",
      avatarUrl: profile.avatar_url || "",
      joinedAt: isoDate(profile.created_at),
      showThreads,
      stats,
    });
  } catch (error) {
    console.error("Failed to fetch public profile:", error);
    return Response.json({ error: "Failed to fetch public profile." }, { status: 500 });
  }
}

export const Route = createFileRoute("/api/profile/$userId")({
  server: {
    handlers: {
      GET: ({ request, params }) => publicProfileResponse(request, params.userId),
    },
  },
});
