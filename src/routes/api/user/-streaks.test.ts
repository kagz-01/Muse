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
});
