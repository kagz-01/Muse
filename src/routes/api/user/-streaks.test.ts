import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser } from "../../../server/auth";
import { executeDB, queryDB, withTransaction } from "../../../server/db";
import { postStreakResponse } from "./streaks";

vi.mock("../../../server/auth", () => ({
  getSessionUser: vi.fn(),
  isDemoUser: (userId: string | null) => userId === "__demo__",
}));
vi.mock("../../../server/db", () => ({
  executeDB: vi.fn(),
  queryDB: vi.fn(),
  withTransaction: vi.fn(),
}));

const transactionQuery = vi.fn();

function requestWith(body: unknown): Request {
  return new Request("https://muse.test/api/user/streaks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("streak API", () => {
  beforeEach(() => {
    vi.mocked(getSessionUser).mockReset();
    vi.mocked(executeDB).mockReset();
    vi.mocked(queryDB).mockReset();
    vi.mocked(withTransaction).mockReset();
    transactionQuery.mockReset();
    vi.mocked(getSessionUser).mockResolvedValue("user-1");
    vi.mocked(withTransaction).mockImplementation(async (operation) =>
      await operation({ query: transactionQuery } as never)
    );
    transactionQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT current_streak")) {
        return {
          rows: [{
            current_streak: 4,
            longest_streak: 8,
            total_journal_days: 15,
            last_entry_date: new Date().toDateString(),
            milestones_unlocked: [7],
          }],
        };
      }
      if (sql.includes("INSERT INTO streak_events")) {
        return { rows: [{ id: "event-1" }] };
      }
      return { rows: [], rowCount: 1 };
    });
  });

  it("does not record a contribution type that is not enabled", async () => {
    const response = await postStreakResponse(requestWith({
      action: "capture_momentum",
      type: "journal",
      enabledStreakTypes: ["room"],
      skipAI: true,
    }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      skipped: true,
      reason: "contribution_not_enabled",
    });
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it("records a spark without incrementing the streak twice on the same day", async () => {
    const response = await postStreakResponse(requestWith({
      action: "capture_momentum",
      type: "room",
      content: "A useful insight",
      destination: "network",
      enabledStreakTypes: ["room"],
      skipAI: true,
    }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      newStreak: 4,
      longestStreak: 8,
      totalJournalDays: 15,
      alreadyCountedToday: true,
    });
    expect(transactionQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO streak_sparks"),
      expect.any(Array),
    );
    expect(transactionQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("SET current_streak"),
      expect.any(Array),
    );
  });

  it("saves journal destinations as private journal entries", async () => {
    const response = await postStreakResponse(requestWith({
      action: "capture_momentum",
      type: "journal",
      content: "A private reflection",
      destination: "journal",
      enabledStreakTypes: ["journal"],
      skipAI: true,
    }));

    expect(response.status).toBe(200);
    expect(transactionQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO journal_entries"),
      ["user-1", "A private reflection", expect.any(String)],
    );
    expect(transactionQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO items"),
      expect.any(Array),
    );
  });

  it("keeps network captures private", async () => {
    const response = await postStreakResponse(requestWith({
      action: "capture_momentum",
      type: "journal",
      content: "A private network item",
      destination: "network",
      enabledStreakTypes: ["journal"],
      skipAI: true,
    }));

    expect(response.status).toBe(200);
    expect(transactionQuery).toHaveBeenCalledWith(
      expect.stringContaining(
        "INSERT INTO items (user_id, title, is_public) VALUES ($1, $2, false)",
      ),
      ["user-1", "A private network item"],
    );
  });

  it("creates a private room and item for a new-room destination", async () => {
    const roomId = "00000000-0000-4000-8000-000000000003";
    transactionQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("INSERT INTO rooms")) {
        return { rows: [{ id: roomId }] };
      }
      if (sql.includes("SELECT current_streak")) {
        return {
          rows: [{
            current_streak: 4,
            longest_streak: 8,
            total_journal_days: 15,
            last_entry_date: new Date().toDateString(),
            milestones_unlocked: [7],
          }],
        };
      }
      if (sql.includes("INSERT INTO streak_events")) {
        return { rows: [{ id: "event-1" }] };
      }
      return { rows: [], rowCount: 1 };
    });

    const response = await postStreakResponse(requestWith({
      action: "capture_momentum",
      type: "room",
      content: "A new room's first spark",
      destination: "new_room",
      roomName: "Research notes",
      enabledStreakTypes: ["room"],
      skipAI: true,
    }));

    expect(response.status).toBe(200);
    expect(transactionQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO rooms"),
      ["user-1", "Research notes"],
    );
    expect(transactionQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO items"),
      ["user-1", roomId, "A new room's first spark"],
    );
  });

  it("requires a room name before starting a new-room transaction", async () => {
    const response = await postStreakResponse(requestWith({
      action: "capture_momentum",
      type: "room",
      content: "A first spark",
      destination: "new_room",
      enabledStreakTypes: ["room"],
      skipAI: true,
    }));

    expect(response.status).toBe(400);
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it("adds a private item to an accessible room", async () => {
    const roomId = "00000000-0000-4000-8000-000000000008";
    transactionQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("FROM rooms r")) return { rows: [{ id: roomId }] };
      if (sql.includes("SELECT current_streak")) {
        return {
          rows: [{
            current_streak: 4,
            longest_streak: 8,
            total_journal_days: 15,
            last_entry_date: new Date().toDateString(),
            milestones_unlocked: [7],
          }],
        };
      }
      if (sql.includes("INSERT INTO streak_events")) {
        return { rows: [{ id: "event-1" }] };
      }
      return { rows: [], rowCount: 1 };
    });

    const response = await postStreakResponse(requestWith({
      action: "capture_momentum",
      type: "room",
      content: "A room insight",
      destination: `room:${roomId}`,
      enabledStreakTypes: ["room"],
      skipAI: true,
    }));

    expect(response.status).toBe(200);
    expect(transactionQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO items"),
      ["user-1", roomId, "A room insight"],
    );
  });

  it("rejects inaccessible room destinations", async () => {
    const roomId = "00000000-0000-4000-8000-000000000009";
    transactionQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("FROM rooms r")) return { rows: [] };
      if (sql.includes("SELECT current_streak")) {
        return {
          rows: [{
            current_streak: 4,
            longest_streak: 8,
            total_journal_days: 15,
            last_entry_date: new Date().toDateString(),
            milestones_unlocked: [7],
          }],
        };
      }
      return { rows: [], rowCount: 1 };
    });

    const response = await postStreakResponse(requestWith({
      action: "capture_momentum",
      type: "room",
      content: "An unauthorized insight",
      destination: `room:${roomId}`,
      enabledStreakTypes: ["room"],
      skipAI: true,
    }));

    expect(response.status).toBe(404);
    expect(transactionQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO items"),
      expect.any(Array),
    );
  });

  it("rejects unknown capture destinations", async () => {
    const response = await postStreakResponse(requestWith({
      action: "capture_momentum",
      type: "room",
      content: "A capture",
      destination: "unknown-destination",
      enabledStreakTypes: ["room"],
      skipAI: true,
    }));

    expect(response.status).toBe(400);
    expect(transactionQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO items"),
      expect.any(Array),
    );
  });

  it("adds a private item to an accessible thread", async () => {
    const threadId = "00000000-0000-4000-8000-000000000004";
    const roomId = "00000000-0000-4000-8000-000000000005";
    const itemId = "00000000-0000-4000-8000-000000000006";
    transactionQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("FROM threads t")) {
        return { rows: [{ id: threadId, room_id: roomId }] };
      }
      if (sql.includes("INSERT INTO items")) {
        return { rows: [{ id: itemId }] };
      }
      if (sql.includes("SELECT current_streak")) {
        return {
          rows: [{
            current_streak: 4,
            longest_streak: 8,
            total_journal_days: 15,
            last_entry_date: new Date().toDateString(),
            milestones_unlocked: [7],
          }],
        };
      }
      if (sql.includes("INSERT INTO streak_events")) {
        return { rows: [{ id: "event-1" }] };
      }
      return { rows: [], rowCount: 1 };
    });

    const response = await postStreakResponse(requestWith({
      action: "capture_momentum",
      type: "thread",
      content: "A thread insight",
      destination: `thread:${threadId}`,
      enabledStreakTypes: ["thread"],
      skipAI: true,
    }));

    expect(response.status).toBe(200);
    expect(transactionQuery).toHaveBeenCalledWith(
      expect.stringContaining("WHERE t.id = $1"),
      [threadId, "user-1"],
    );
    expect(transactionQuery).toHaveBeenCalledWith(
      expect.stringContaining("RETURNING id"),
      ["user-1", roomId, "A thread insight"],
    );
    expect(transactionQuery).toHaveBeenCalledWith(
      expect.stringContaining("UPDATE threads"),
      [itemId, threadId],
    );
  });

  it("rejects thread captures when the user has no access", async () => {
    const threadId = "00000000-0000-4000-8000-000000000007";
    transactionQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("FROM threads t")) return { rows: [] };
      if (sql.includes("SELECT current_streak")) {
        return {
          rows: [{
            current_streak: 4,
            longest_streak: 8,
            total_journal_days: 15,
            last_entry_date: new Date().toDateString(),
            milestones_unlocked: [7],
          }],
        };
      }
      return { rows: [], rowCount: 1 };
    });

    const response = await postStreakResponse(requestWith({
      action: "capture_momentum",
      type: "thread",
      content: "A private thread insight",
      destination: `thread:${threadId}`,
      enabledStreakTypes: ["thread"],
      skipAI: true,
    }));

    expect(response.status).toBe(404);
    expect(transactionQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO items"),
      expect.any(Array),
    );
  });

  it("increments streak metrics for a contribution after yesterday", async () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    transactionQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT current_streak")) {
        return {
          rows: [{
            current_streak: 6,
            longest_streak: 6,
            total_journal_days: 15,
            last_entry_date: yesterday.toDateString(),
            milestones_unlocked: [],
          }],
        };
      }
      if (sql.includes("INSERT INTO streak_events")) {
        return { rows: [{ id: "event-1" }] };
      }
      return { rows: [], rowCount: 1 };
    });

    const response = await postStreakResponse(requestWith({
      action: "capture_momentum",
      type: "idea",
      content: "A new idea",
      destination: "journal",
      enabledStreakTypes: ["idea"],
      skipAI: true,
    }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      newStreak: 7,
      longestStreak: 7,
      totalJournalDays: 16,
      alreadyCountedToday: false,
    });
    expect(transactionQuery).toHaveBeenCalledWith(
      expect.stringContaining("SET current_streak"),
      expect.any(Array),
    );
  });

  it("shares parallel sparks only with an accepted partner", async () => {
    const partnerId = "00000000-0000-4000-8000-000000000001";
    transactionQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("FROM entanglements")) {
        return { rows: [{ id: "entanglement-1" }] };
      }
      if (sql.includes("SELECT current_streak")) {
        return {
          rows: [{
            current_streak: 4,
            longest_streak: 8,
            total_journal_days: 15,
            last_entry_date: new Date().toDateString(),
            milestones_unlocked: [7],
          }],
        };
      }
      if (sql.includes("INSERT INTO streak_events")) {
        return { rows: [{ id: "event-1" }] };
      }
      return { rows: [], rowCount: 1 };
    });

    const response = await postStreakResponse(requestWith({
      action: "capture_momentum",
      type: "room",
      content: "A private reply",
      destination: `partner:${partnerId}`,
      enabledStreakTypes: ["room"],
      skipAI: true,
    }));

    expect(response.status).toBe(200);
    expect(transactionQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO items"),
      ["user-1", "[Parallel Spark] A private reply", partnerId],
    );
    expect(transactionQuery).toHaveBeenCalledWith(
      expect.stringContaining("FROM entanglements"),
      ["user-1", partnerId],
    );
  });

  it("rejects parallel sparks to users without an accepted partnership", async () => {
    const partnerId = "00000000-0000-4000-8000-000000000002";
    transactionQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("FROM entanglements")) return { rows: [] };
      if (sql.includes("SELECT current_streak")) {
        return {
          rows: [{
            current_streak: 4,
            longest_streak: 8,
            total_journal_days: 15,
            last_entry_date: new Date().toDateString(),
            milestones_unlocked: [7],
          }],
        };
      }
      return { rows: [], rowCount: 1 };
    });

    const response = await postStreakResponse(requestWith({
      action: "capture_momentum",
      type: "room",
      content: "A private reply",
      destination: `partner:${partnerId}`,
      enabledStreakTypes: ["room"],
      skipAI: true,
    }));

    expect(response.status).toBe(403);
    expect(transactionQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO items"),
      expect.any(Array),
    );
  });

  it("rejects malformed partner identifiers before querying the partnership", async () => {
    const response = await postStreakResponse(requestWith({
      action: "capture_momentum",
      type: "room",
      content: "A private reply",
      destination: "partner:not-a-uuid",
      enabledStreakTypes: ["room"],
      skipAI: true,
    }));

    expect(response.status).toBe(400);
    expect(transactionQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("FROM entanglements"),
      expect.any(Array),
    );
    expect(transactionQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO items"),
      expect.any(Array),
    );
  });

  it("normalizes and stores streakable-action preferences", async () => {
    const response = await postStreakResponse(requestWith({
      action: "set_streak_preferences",
      enabledStreakTypes: [" Room ", "idea", "room"],
    }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      success: true,
      enabledStreakTypes: ["room", "idea"],
    });
    expect(executeDB).toHaveBeenCalledWith(
      expect.stringContaining("'{streak_types}'"),
      JSON.stringify(["room", "idea"]),
      "user-1",
    );
  });

  it("rejects incomplete privacy settings rather than saving invalid state", async () => {
    const response = await postStreakResponse(requestWith({
      action: "set_permissions",
      permissions: { show_active: true },
    }));

    expect(response.status).toBe(400);
    expect(executeDB).not.toHaveBeenCalled();
  });

  it("saves complete privacy permissions", async () => {
    const permissions = {
      show_active: false,
      show_mood: true,
      show_room_titles: false,
      show_journal_previews: true,
    };
    const response = await postStreakResponse(requestWith({
      action: "set_permissions",
      permissions,
    }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true, permissions });
    expect(executeDB).toHaveBeenCalledWith(
      expect.stringContaining("'{streak_permissions}'"),
      JSON.stringify(permissions),
      "user-1",
    );
  });

  it("uses a freeze only when one is available", async () => {
    transactionQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT freeze_count")) {
        return { rows: [{ freeze_count: 2 }] };
      }
      return { rows: [], rowCount: 1 };
    });

    const response = await postStreakResponse(
      requestWith({ action: "use_freeze" }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      freezeCount: 1,
    });
    expect(transactionQuery).toHaveBeenCalledWith(
      expect.stringContaining("UPDATE users SET freeze_count"),
      [1, expect.any(String), "user-1"],
    );
  });

  it("does not decrement a freeze balance below zero", async () => {
    transactionQuery.mockImplementation(async (sql: string) =>
      sql.includes("SELECT freeze_count")
        ? { rows: [{ freeze_count: 0 }] }
        : { rows: [], rowCount: 1 }
    );

    const response = await postStreakResponse(
      requestWith({ action: "use_freeze" }),
    );

    expect(response.status).toBe(400);
    expect(transactionQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("UPDATE users SET freeze_count"),
      expect.any(Array),
    );
  });
});
