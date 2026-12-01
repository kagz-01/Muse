import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { queryDB } from "../../server/db";

type MirrorRow = Record<string, unknown>;

function sumViews(rows: MirrorRow[]): number {
  return rows.reduce((sum, row) => {
    const metrics = row.resonance_metrics as Record<string, unknown> | null;
    return sum + Number(metrics?.views ?? 0);
  }, 0);
}

function recentActivity(
  journals: MirrorRow[],
  threads: MirrorRow[],
): Array<Record<string, unknown>> {
  const recentJournals = [...journals]
    .sort((a, b) => {
      const aDate = new Date(String(a.updated_at || a.created_at)).getTime();
      const bDate = new Date(String(b.updated_at || b.created_at)).getTime();
      return bDate - aDate;
    })
    .slice(0, 2)
    .map((entry, index) => ({
      id: `mirror-journal-${entry.id ?? index}`,
      type: "view",
      actor: "Your journal",
      actorAvatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=journal",
      target: String(entry.raw_thought || "Recent reflection").slice(0, 80),
      timestamp: new Date(String(entry.updated_at || entry.created_at)),
    }));
  const recentThreads = [...threads]
    .sort((a, b) => {
      const aDate = new Date(String(a.updated_at)).getTime();
      const bDate = new Date(String(b.updated_at)).getTime();
      return bDate - aDate;
    })
    .slice(0, 2)
    .map((thread, index) => ({
      id: `mirror-thread-${thread.title ?? index}`,
      type: "collaborate",
      actor: "Thread",
      actorAvatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=thread",
      target: String(thread.title || "Recent thread"),
      timestamp: new Date(String(thread.updated_at)),
    }));

  return [...recentThreads, ...recentJournals]
    .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
    .slice(0, 5);
}

export async function getMirrorResponse(request: Request): Promise<Response> {
  const userId = await getSessionUser(request);
  if (!userId) return new Response("Unauthorized", { status: 401 });

  if (isDemoUser(userId)) {
    return Response.json({
      stats: {
        views: 1250,
        likes: 342,
        comments: 89,
        collaborations: 23,
        follows: 156,
        circleJoins: 12,
      },
      activity: [],
      followerCount: 156,
      followingCount: 89,
      followerHistory: [
        { date: "Mon", count: 120 },
        { date: "Tue", count: 128 },
        { date: "Wed", count: 135 },
        { date: "Thu", count: 142 },
        { date: "Fri", count: 149 },
        { date: "Sat", count: 154 },
        { date: "Sun", count: 156 },
      ],
      isLoading: false,
      error: null,
    });
  }

  const [rooms, threads, journals, circles, entanglements] = await Promise.all([
    queryDB(
      "SELECT resonance_metrics FROM rooms WHERE user_id=$1",
      userId,
    ),
    queryDB(
      "SELECT resonance_metrics,dialogue_layers,is_favorited,updated_at,title FROM threads WHERE user_id=$1",
      userId,
    ),
    queryDB(
      "SELECT id,is_favorited,created_at,updated_at,raw_thought FROM journal_entries WHERE user_id=$1",
      userId,
    ),
    queryDB("SELECT COUNT(*) AS count FROM circle_members WHERE user_id=$1", userId),
    queryDB(
      "SELECT id FROM entanglements WHERE (requester_id=$1 OR addressee_id=$1) AND status='accepted'",
      userId,
    ),
  ]);
  const journalLikes = journals.filter((row) => row.is_favorited === true).length;
  const threadLikes = threads.filter((row) => row.is_favorited === true).length;
  const comments = threads.reduce(
    (sum, row) =>
      sum + (Array.isArray(row.dialogue_layers) ? row.dialogue_layers.length : 0),
    0,
  );
  const collaborations = entanglements.length;
  const circleJoins = Number((circles[0] as MirrorRow | undefined)?.count ?? 0);
  const followerHistory = [...Array(7)].map((_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - 6 + index);
    return {
      date: date.toLocaleDateString("en-US", { weekday: "short" }),
      count: Math.max(collaborations - 3 + index, 0),
    };
  });

  return Response.json({
    stats: {
      views: sumViews(rooms) + sumViews(threads) + journalLikes * 3,
      likes: journalLikes + threadLikes,
      comments,
      collaborations,
      follows: collaborations,
      circleJoins,
    },
    activity: recentActivity(journals, threads),
    followerCount: collaborations,
    followingCount: collaborations,
    followerHistory,
    isLoading: false,
    error: null,
  });
}

export const Route = createFileRoute("/api/mirror")({
  server: {
    handlers: {
      GET: ({ request }) => getMirrorResponse(request),
    },
  },
});
