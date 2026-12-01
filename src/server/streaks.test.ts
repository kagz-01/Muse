import { describe, expect, it } from "vitest";
import {
  deriveNextStreakState,
  getUnlockedMilestones,
  normalizeEnabledStreakTypes,
} from "./streaks";

describe("streak rules", () => {
  it("normalizes configured contribution types without duplicates", () => {
    expect(normalizeEnabledStreakTypes([" Room ", "room", 4, "IDEA"]))
      .toEqual(["room", "idea"]);
    expect(normalizeEnabledStreakTypes(undefined)).toEqual([
      "artifact",
      "room",
      "thread",
      "synthesis",
      "idea",
    ]);
  });

  it("does not count more than one contribution on the same day", () => {
    const today = new Date(2026, 10, 25).toDateString();
    const result = deriveNextStreakState({
      currentStreak: 5,
      longestStreak: 9,
      totalJournalDays: 12,
      lastEntryDate: today,
      today,
    });

    expect(result).toMatchObject({
      currentStreak: 5,
      longestStreak: 9,
      totalJournalDays: 12,
      shouldCount: false,
    });
  });

  it("increments a streak after yesterday and unlocks crossed milestones", () => {
    const today = new Date(2026, 10, 25);
    const yesterday = new Date(2026, 10, 24).toDateString();
    const result = deriveNextStreakState({
      currentStreak: 6,
      longestStreak: 6,
      totalJournalDays: 12,
      lastEntryDate: yesterday,
      today: today.toDateString(),
    });

    expect(result).toMatchObject({
      currentStreak: 7,
      longestStreak: 7,
      totalJournalDays: 13,
      shouldCount: true,
    });
    expect(getUnlockedMilestones(30, [7])).toEqual([7, 30]);
  });
});
