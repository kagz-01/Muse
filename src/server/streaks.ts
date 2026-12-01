const MILESTONES = [7, 30, 100, 365, 1000];

export const DEFAULT_STREAKABLE_TYPES = [
  "artifact",
  "room",
  "thread",
  "synthesis",
  "idea",
];

export interface NextStreakState {
  currentStreak: number;
  longestStreak: number;
  totalJournalDays: number;
  lastEntryDate: string;
  streakLevel: string;
  shouldCount: boolean;
}

export function normalizeEnabledStreakTypes(value: unknown): string[] {
  const entries = Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string")
    : typeof value === "string"
    ? value.split(",")
    : value === undefined
    ? DEFAULT_STREAKABLE_TYPES
    : [];
  return [...new Set(entries.map((entry) => entry.trim().toLowerCase()).filter(Boolean))];
}

export function isContributionStreakable(
  contributionType: string,
  enabledTypes: string[],
): boolean {
  return enabledTypes.includes(contributionType.trim().toLowerCase());
}

export function buildSparkSummary(
  contributionType: string,
  content: string,
  destination: string,
): string {
  const labels: Record<string, string> = {
    artifact: "Artifact",
    entanglement: "Entanglement",
    idea: "Idea",
    journal: "Reflection",
    network: "Network",
    recovery: "Recovery",
    room: "Room",
    synthesis: "Synthesis",
    thread: "Thread",
  };
  const label = labels[contributionType] ?? "Resonance";
  const trimmedContent = content.trim();
  if (!trimmedContent) return `${label} spark started`;

  const suffix = destination === "partner" ||
      destination.startsWith("partner:") ||
      destination === "thread" ||
      destination.startsWith("thread:")
    ? ` via ${destination}`
    : "";
  return `${label} spark: ${trimmedContent}${suffix}`;
}

export function computeResonanceWeight(contributionType: string): number {
  const weights: Record<string, number> = {
    artifact: 1.5,
    entanglement: 2.5,
    idea: 1.2,
    journal: 1,
    network: 1.5,
    recovery: 1,
    room: 1.5,
    synthesis: 2,
    thread: 1.3,
  };
  return weights[contributionType] ?? 1;
}

export function deriveNextStreakState(input: {
  currentStreak: number;
  longestStreak: number;
  totalJournalDays: number;
  lastEntryDate: string;
  today: string;
}): NextStreakState {
  const today = normalizeDate(input.today);
  const lastEntry = input.lastEntryDate
    ? normalizeDate(input.lastEntryDate)
    : "";

  if (lastEntry === today) {
    return {
      currentStreak: input.currentStreak,
      longestStreak: input.longestStreak,
      totalJournalDays: input.totalJournalDays,
      lastEntryDate: input.today,
      streakLevel: getStreakLevelForCount(input.currentStreak),
      shouldCount: false,
    };
  }

  const yesterdayDate = new Date(today);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = yesterdayDate.toDateString();
  const currentStreak = lastEntry === yesterday || input.currentStreak === 0
    ? input.currentStreak + 1
    : 1;
  const longestStreak = Math.max(input.longestStreak, currentStreak);

  return {
    currentStreak,
    longestStreak,
    totalJournalDays: input.totalJournalDays + 1,
    lastEntryDate: input.today,
    streakLevel: getStreakLevelForCount(currentStreak),
    shouldCount: true,
  };
}

export function getStreakLevelForCount(count: number): string {
  if (count >= 365) return "Phoenix";
  if (count >= 100) return "Inferno";
  if (count >= 30) return "Flame";
  return "Spark";
}

export function getUnlockedMilestones(
  currentStreak: number,
  alreadyUnlocked: number[],
): number[] {
  const unlocked = [...alreadyUnlocked];
  for (const milestone of MILESTONES) {
    if (currentStreak >= milestone && !unlocked.includes(milestone)) {
      unlocked.push(milestone);
    }
  }
  return unlocked;
}

function normalizeDate(value: string): string {
  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) return parsed.toDateString();

  const isoDate = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoDate) {
    return new Date(
      Date.UTC(Number(isoDate[1]), Number(isoDate[2]) - 1, Number(isoDate[3])),
    ).toDateString();
  }
  return value;
}
