import { createFileRoute } from "@tanstack/react-router";
import type { PoolClient } from "pg";
import { getSessionUser, isDemoUser } from "../../../server/auth";
import { AI_ENGINE_URL } from "../../../server/services";
import { executeDB, queryDB, withTransaction } from "../../../server/db";
import { generateBlockchainHash } from "../../../server/crypto";
import {
  buildSparkSummary,
  computeResonanceWeight,
  deriveNextStreakState,
  getUnlockedMilestones,
  isContributionStreakable,
  normalizeEnabledStreakTypes,
} from "../../../server/streaks";

const DEFAULT_PERMISSIONS = {
  show_active: true,
  show_mood: false,
  show_room_titles: false,
  show_journal_previews: false,
} as const;

const DEFAULT_CONTENT = "A meaningful resonance ritual was completed";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type JsonRecord = Record<string, unknown>;

class StreakOperationError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readJsonBody(request: Request): Promise<JsonRecord | null> {
  const body: unknown = await request.json().catch(() => null);
  return isRecord(body) ? body : null;
}

function jsonError(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

function mapPermissions(value: unknown): JsonRecord {
  if (!isRecord(value)) return { ...DEFAULT_PERMISSIONS };
  return {
    show_active: value.show_active === true,
    show_mood: value.show_mood === true,
    show_room_titles: value.show_room_titles === true,
    show_journal_previews: value.show_journal_previews === true,
  };
}

function parsePermissions(value: unknown): JsonRecord | null {
  if (!isRecord(value)) return null;
  const keys = Object.keys(DEFAULT_PERMISSIONS);
  if (!keys.every((key) => typeof value[key] === "boolean")) return null;
  return Object.fromEntries(keys.map((key) => [key, value[key]]));
}

function demoStreakResponse(): Response {
  const now = new Date().toISOString();
  return Response.json({
    streak: {
      current_streak: 7,
      longest_streak: 12,
      total_journal_days: 21,
      last_entry_date: now,
      streak_level: "Rising Signal",
      freeze_count: 2,
      milestones_unlocked: [7],
      permissions: {
        show_active: true,
        show_mood: true,
        show_room_titles: false,
        show_journal_previews: false,
      },
    },
    feed: [
      { type: "network", created_at: now, content: "Joined the Identity matrix" },
      {
        type: "room",
        created_at: new Date(Date.now() - 86_400_000).toISOString(),
        content: "Created new workspace",
      },
    ],
    sparks: [{
      summary: "Synthesized a new core thesis",
      destination: "network",
      created_at: now,
    }],
    streak_preferences: ["journal", "room", "item"],
  });
}

export async function getStreakResponse(request: Request): Promise<Response> {
  const userId = await getSessionUser(request);
  if (!userId) return new Response("Unauthorized", { status: 401 });
  if (isDemoUser(userId)) return demoStreakResponse();

  try {
    const rows = await queryDB(
      `SELECT current_streak, longest_streak, total_journal_days,
              last_entry_date, streak_level, freeze_count,
              milestones_unlocked, preferences
       FROM users
       WHERE id = $1`,
      userId,
    );
    if (!rows[0]) return new Response("User not found", { status: 404 });

    const row = rows[0] as JsonRecord;
    const preferences = isRecord(row.preferences) ? row.preferences : {};
    const [feed, sparks] = await Promise.all([
      queryDB(
        `SELECT 'network' AS type, created_at, title AS content
         FROM items
         WHERE user_id = $1 AND room_id IS NULL
           AND created_at >= CURRENT_DATE
         UNION ALL
         SELECT 'room' AS type, created_at, title AS content
         FROM rooms
         WHERE user_id = $1 AND created_at >= CURRENT_DATE
         UNION ALL
         SELECT 'item' AS type, created_at, title AS content
         FROM items
         WHERE user_id = $1 AND room_id IS NOT NULL
           AND created_at >= CURRENT_DATE
         ORDER BY created_at DESC
         LIMIT 10`,
        userId,
      ),
      queryDB(
        `SELECT summary, destination, created_at
         FROM streak_sparks
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 10`,
        userId,
      ),
    ]);

    return Response.json({
      streak: {
        current_streak: Number(row.current_streak || 0),
        longest_streak: Number(row.longest_streak || 0),
        total_journal_days: Number(row.total_journal_days || 0),
        last_entry_date: row.last_entry_date,
        streak_level: row.streak_level,
        freeze_count: Number(row.freeze_count || 0),
        milestones_unlocked: Array.isArray(row.milestones_unlocked)
          ? row.milestones_unlocked.map(Number)
          : [],
        permissions: mapPermissions(preferences.streak_permissions),
      },
      feed,
      sparks,
      streak_preferences: normalizeEnabledStreakTypes(
        preferences.streak_types,
      ),
    });
  } catch (error) {
    console.error("Failed to fetch streak data:", error);
    return new Response("Internal Server Error", { status: 500 });
  }
}

async function generateSparkSummary(
  contributionType: string,
  content: string,
  destination: string,
): Promise<string> {
  const fallback = buildSparkSummary(contributionType, content, destination);
  try {
    const response = await fetch(`${AI_ENGINE_URL}/api/streak-spark`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contribution_type: contributionType,
        content,
        destination,
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (response.ok) {
      const result: unknown = await response.json();
      if (
        isRecord(result) && typeof result.summary === "string" &&
        result.summary.trim()
      ) {
        return result.summary;
      }
    } else {
      console.warn("Streak summary service returned:", response.status);
    }
  } catch (error) {
    console.warn("Streak summary service unavailable:", error);
  }
  return fallback;
}

async function createDestinationItem(
  client: PoolClient,
  userId: string,
  destination: string,
  content: string,
  roomName: string,
): Promise<void> {
  if (destination === "journal") {
    await client.query(
      `INSERT INTO journal_entries
         (user_id, raw_thought, blockchain_hash, is_public)
       VALUES ($1, $2, $3, false)`,
      [userId, content, await generateBlockchainHash(content)],
    );
    return;
  }

  if (destination === "new_room") {
    const roomResult = await client.query(
      `INSERT INTO rooms (user_id, title, is_public)
       VALUES ($1, $2, false)
       RETURNING id`,
      [userId, roomName],
    );
    const roomId: unknown = roomResult.rows[0]?.id;
    if (typeof roomId !== "string") {
      throw new Error("Unable to create destination room");
    }
    await client.query(
      `INSERT INTO items (user_id, room_id, title, is_public)
       VALUES ($1, $2, $3, false)`,
      [userId, roomId, content],
    );
    return;
  }

  if (destination.startsWith("partner:")) {
    const partnerId = destination.slice("partner:".length);
    if (!UUID_PATTERN.test(partnerId)) {
      throw new StreakOperationError("Invalid partner ID", 400);
    }
    const acceptedPartner = await client.query(
      `SELECT id
       FROM entanglements
       WHERE status = 'accepted'
         AND ((requester_id = $1 AND addressee_id = $2)
           OR (requester_id = $2 AND addressee_id = $1))
       LIMIT 1
       FOR SHARE`,
      [userId, partnerId],
    );
    if (!acceptedPartner.rows[0]) {
      throw new StreakOperationError(
        "An accepted streak partnership is required",
        403,
      );
    }
    await client.query(
      `INSERT INTO items (user_id, title, is_public, shared_with_user_id)
       VALUES ($1, $2, false, $3)`,
      [userId, `[Parallel Spark] ${content}`, partnerId],
    );
    return;
  }

  if (destination.startsWith("thread:")) {
    const threadId = destination.slice("thread:".length);
    if (!UUID_PATTERN.test(threadId)) {
      throw new StreakOperationError("Invalid thread ID", 400);
    }
    const threadResult = await client.query(
      `SELECT t.id, t.room_id
       FROM threads t
       LEFT JOIN rooms r ON r.id = t.room_id
       LEFT JOIN room_collaborators rc ON rc.room_id = r.id
       WHERE t.id = $1
         AND (t.user_id = $2 OR r.user_id = $2 OR rc.user_id = $2)
       LIMIT 1
       FOR UPDATE OF t`,
      [threadId, userId],
    );
    const threadRow = threadResult.rows[0] as
      | { id: string; room_id: string | null }
      | undefined;
    if (!threadRow) {
      throw new StreakOperationError("Thread not found or inaccessible", 404);
    }
    const itemResult = await client.query(
      `INSERT INTO items (user_id, room_id, title, is_public)
       VALUES ($1, $2, $3, false)
       RETURNING id`,
      [userId, threadRow.room_id, content],
    );
    const itemId: unknown = itemResult.rows[0]?.id;
    if (typeof itemId !== "string") {
      throw new Error("Unable to create thread item");
    }
    await client.query(
      `UPDATE threads
       SET artifact_ids = array_append(
             COALESCE(artifact_ids, ARRAY[]::UUID[]),
             $1::UUID
           ),
           updated_at = NOW()
       WHERE id = $2`,
      [itemId, threadId],
    );
    return;
  }

  if (destination === "network") {
    await client.query(
      "INSERT INTO items (user_id, title, is_public) VALUES ($1, $2, false)",
      [userId, content],
    );
    return;
  }

  const roomId = destination.startsWith("room:")
    ? destination.slice("room:".length)
    : destination.length > 10
    ? destination
    : null;
  if (roomId) {
    if (!UUID_PATTERN.test(roomId)) {
      throw new StreakOperationError("Invalid room ID", 400);
    }
    const accessibleRoom = await client.query(
      `SELECT r.id
       FROM rooms r
       LEFT JOIN room_collaborators rc ON rc.room_id = r.id
       WHERE r.id = $1 AND (r.user_id = $2 OR rc.user_id = $2)
       LIMIT 1`,
      [roomId, userId],
    );
    if (!accessibleRoom.rows[0]) {
      throw new StreakOperationError("Room not found or inaccessible", 404);
    }
    await client.query(
      `INSERT INTO items (user_id, room_id, title, is_public)
       VALUES ($1, $2, $3, false)`,
      [userId, roomId, content],
    );
    return;
  }

  throw new StreakOperationError("Invalid destination", 400);
}

async function captureMomentum(
  userId: string,
  body: JsonRecord,
): Promise<Response> {
  const contributionType = typeof body.type === "string" && body.type.trim()
    ? body.type.trim().toLowerCase()
    : "journal";
  const destination = typeof body.destination === "string" &&
      body.destination.trim()
    ? body.destination.trim()
    : "journal";
  const roomName = typeof body.roomName === "string"
    ? body.roomName.trim()
    : "";
  if (destination === "new_room" && (!roomName || roomName.length > 255)) {
    return new Response("A valid room name is required", { status: 400 });
  }
  const content = typeof body.content === "string" && body.content.trim()
    ? body.content.trim()
    : DEFAULT_CONTENT;
  const enabledTypes = normalizeEnabledStreakTypes(
    Array.isArray(body.enabledStreakTypes) ? body.enabledStreakTypes : [],
  );

  if (!isContributionStreakable(contributionType, enabledTypes)) {
    return Response.json({
      success: false,
      skipped: true,
      reason: "contribution_not_enabled",
    });
  }

  const summary = body.skipAI === true
    ? buildSparkSummary(contributionType, content, destination)
    : await generateSparkSummary(contributionType, content, destination);
  const today = new Date().toDateString();

  try {
    const result = await withTransaction(async (client) => {
      const userRows = await client.query(
        `SELECT current_streak, longest_streak, total_journal_days,
                last_entry_date, streak_level, milestones_unlocked
         FROM users
         WHERE id = $1
         FOR UPDATE`,
        [userId],
      );
      const row = userRows.rows[0] as JsonRecord | undefined;
      if (!row) throw new StreakOperationError("User not found", 404);

      await createDestinationItem(
        client,
        userId,
        destination,
        content,
        roomName,
      );

      const currentStreak = Number(row.current_streak || 0);
      const longestStreak = Number(row.longest_streak || 0);
      const totalJournalDays = Number(row.total_journal_days || 0);
      const lastEntryDate = typeof row.last_entry_date === "string"
        ? row.last_entry_date
        : "";
      const unlocked = Array.isArray(row.milestones_unlocked)
        ? row.milestones_unlocked.map(Number)
        : [];
      const nextState = deriveNextStreakState({
        currentStreak,
        longestStreak,
        totalJournalDays,
        lastEntryDate,
        today,
      });

      const eventResult = await client.query(
        `INSERT INTO streak_events
           (user_id, contribution_type, content, destination, weight, summary)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          userId,
          contributionType,
          content,
          destination,
          computeResonanceWeight(contributionType),
          summary,
        ],
      );
      const eventId: unknown = eventResult.rows[0]?.id;
      if (typeof eventId !== "string") {
        throw new Error("Unable to create streak event");
      }

      await client.query(
        `INSERT INTO streak_sparks
           (user_id, event_id, spark_type, summary, destination, visibility)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [userId, eventId, contributionType, summary, destination, "private"],
      );

      if (nextState.shouldCount) {
        await client.query(
          `UPDATE users
           SET current_streak = $1, longest_streak = $2,
               total_journal_days = $3, last_entry_date = $4,
               streak_level = $5, milestones_unlocked = $6
           WHERE id = $7`,
          [
            nextState.currentStreak,
            nextState.longestStreak,
            nextState.totalJournalDays,
            nextState.lastEntryDate,
            nextState.streakLevel,
            getUnlockedMilestones(nextState.currentStreak, unlocked),
            userId,
          ],
        );
      }

      return {
        success: true,
        newStreak: nextState.currentStreak,
        longestStreak: nextState.longestStreak,
        totalJournalDays: nextState.totalJournalDays,
        lastEntryDate: nextState.lastEntryDate,
        streakLevel: nextState.streakLevel,
        summary,
        alreadyCountedToday: !nextState.shouldCount,
      };
    });
    return Response.json(result);
  } catch (error) {
    if (error instanceof StreakOperationError) {
      return jsonError(error.message, error.status);
    }
    console.error("Failed to capture momentum:", error);
    return new Response("Internal Server Error", { status: 500 });
  }
}

async function useFreeze(userId: string): Promise<Response> {
  try {
    const result = await withTransaction(async (client) => {
      const rows = await client.query(
        "SELECT freeze_count FROM users WHERE id = $1 FOR UPDATE",
        [userId],
      );
      const row = rows.rows[0] as JsonRecord | undefined;
      if (!row) throw new StreakOperationError("User not found", 404);
      const freezeCount = Number(row.freeze_count || 0);
      if (freezeCount <= 0) {
        throw new StreakOperationError("No freezes available", 400);
      }

      const nextFreezeCount = freezeCount - 1;
      const lastEntryDate = new Date().toDateString();
      await client.query(
        "UPDATE users SET freeze_count = $1, last_entry_date = $2 WHERE id = $3",
        [nextFreezeCount, lastEntryDate, userId],
      );
      return { success: true, freezeCount: nextFreezeCount, lastEntryDate };
    });
    return Response.json(result);
  } catch (error) {
    if (error instanceof StreakOperationError) {
      return jsonError(error.message, error.status);
    }
    console.error("Failed to use streak freeze:", error);
    return new Response("Internal Server Error", { status: 500 });
  }
}

export async function postStreakResponse(request: Request): Promise<Response> {
  const userId = await getSessionUser(request);
  if (!userId) return new Response("Unauthorized", { status: 401 });
  const body = await readJsonBody(request);
  if (!body) return new Response("Invalid JSON", { status: 400 });

  const action = typeof body.action === "string" ? body.action : "";
  if (isDemoUser(userId)) {
    if (action === "capture_momentum") {
      return Response.json({
        success: true,
        newStreak: 8,
        longestStreak: 12,
        totalJournalDays: 22,
        lastEntryDate: new Date().toISOString(),
        streakLevel: "Rising Signal",
        summary: "Captured momentum (Demo)",
        alreadyCountedToday: false,
      });
    }
    if (action === "set_permissions") {
      const permissions = parsePermissions(body.permissions);
      if (!permissions) return new Response("Invalid permissions", { status: 400 });
      return Response.json({ success: true, permissions });
    }
    if (action === "set_streak_preferences") {
      const enabledStreakTypes = normalizeEnabledStreakTypes(
        Array.isArray(body.enabledStreakTypes) ? body.enabledStreakTypes : [],
      );
      return Response.json({ success: true, enabledStreakTypes });
    }
    if (action === "use_freeze") {
      return Response.json({
        success: true,
        freezeCount: 1,
        lastEntryDate: new Date().toDateString(),
      });
    }
    return new Response("Invalid action", { status: 400 });
  }

  try {
    if (action === "set_permissions") {
      const permissions = parsePermissions(body.permissions);
      if (!permissions) return new Response("Invalid permissions", { status: 400 });
      await executeDB(
        `UPDATE users
         SET preferences = jsonb_set(
           COALESCE(preferences, '{}'::jsonb),
           '{streak_permissions}',
           $1::jsonb
         )
         WHERE id = $2`,
        JSON.stringify(permissions),
        userId,
      );
      return Response.json({ success: true, permissions });
    }

    if (action === "set_streak_preferences") {
      if (!Array.isArray(body.enabledStreakTypes) ||
        !body.enabledStreakTypes.every((type) => typeof type === "string")) {
        return new Response("Invalid streak preferences", { status: 400 });
      }
      const enabledStreakTypes = normalizeEnabledStreakTypes(
        body.enabledStreakTypes,
      );
      await executeDB(
        `UPDATE users
         SET preferences = jsonb_set(
           COALESCE(preferences, '{}'::jsonb),
           '{streak_types}',
           $1::jsonb
         )
         WHERE id = $2`,
        JSON.stringify(enabledStreakTypes),
        userId,
      );
      return Response.json({ success: true, enabledStreakTypes });
    }

    if (action === "capture_momentum") {
      return await captureMomentum(userId, body);
    }

    if (action === "use_freeze") return await useFreeze(userId);
    return new Response("Invalid action", { status: 400 });
  } catch (error) {
    console.error("Failed to update streak data:", error);
    return new Response("Internal Server Error", { status: 500 });
  }
}

export const Route = createFileRoute("/api/user/streaks")({
  server: {
    handlers: {
      GET: ({ request }) => getStreakResponse(request),
      POST: ({ request }) => postStreakResponse(request),
    },
  },
});
