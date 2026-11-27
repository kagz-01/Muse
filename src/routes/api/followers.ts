import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { queryDB } from "../../server/db";

type FollowerRow = {
  id: string;
  username: string;
  name: string | null;
  avatar_url: string | null;
  bio: string | null;
  resonance_score: number | null;
};

function mapFollower(row: FollowerRow) {
  return {
    id: row.id,
    username: row.username,
    name: row.name ?? row.username,
    ...(row.avatar_url ? { avatarUrl: row.avatar_url } : {}),
    ...(row.bio ? { bio: row.bio } : {}),
    resonanceScore: row.resonance_score ?? 0,
  };
}

export async function getFollowersResponse(
  request: Request,
): Promise<Response> {
  try {
    const userId = await getSessionUser(request);
    if (!userId) return new Response("Unauthorized", { status: 401 });
    if (isDemoUser(userId)) {
      return Response.json({
        followers: [],
        following: [],
        followerCount: 0,
        followingCount: 0,
      });
    }

    const [followers, following] = await Promise.all([
      queryDB<FollowerRow>(
        `SELECT u.id, u.username, u.name, u.avatar_url, u.bio,
                u.resonance_score
         FROM follows f
         JOIN users u ON u.id = f.follower_id
         WHERE f.followee_id = $1`,
        userId,
      ),
      queryDB<FollowerRow>(
        `SELECT u.id, u.username, u.name, u.avatar_url, u.bio,
                u.resonance_score
         FROM follows f
         JOIN users u ON u.id = f.followee_id
         WHERE f.follower_id = $1`,
        userId,
      ),
    ]);

    return Response.json({
      followers: followers.map(mapFollower),
      following: following.map(mapFollower),
      followerCount: followers.length,
      followingCount: following.length,
    });
  } catch (error) {
    console.error("Follower list request failed:", error);
    return new Response("Internal Server Error", { status: 500 });
  }
}

export const Route = createFileRoute("/api/followers")({
  server: {
    handlers: {
      GET: ({ request }) => getFollowersResponse(request),
    },
  },
});
