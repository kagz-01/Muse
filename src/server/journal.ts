import { executeDB, queryDB } from "./db";

export interface JournalAttachment {
  id: string;
  type: "image" | "video" | "audio" | "file" | "link";
  name: string;
  url: string;
  mimeType?: string;
  createdAt: number;
}

export interface LinkedJournalArtifact {
  id: string;
  type: "room" | "thread";
  title: string;
  linkedAt: number;
}

export interface MuseJournalEntry {
  id: string;
  userId: string;
  threadId: string | null;
  rawThought: string;
  mood: string | null;
  customMood?: string;
  tags: string[];
  linkedItemIds: string[];
  type?: "reflection" | "synthesis";
  isFavorited: boolean;
  isPinned: boolean;
  isArchived: boolean;
  isPublic: boolean;
  synthesizedContext: unknown;
  attachments: JournalAttachment[];
  linkedArtifacts: LinkedJournalArtifact[];
  createdAt: string | Date | null;
  updatedAt: string | Date | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseJournalAttachments(
  value: unknown,
): JournalAttachment[] | null {
  if (!Array.isArray(value)) return null;
  const attachments: JournalAttachment[] = [];
  for (const item of value) {
    if (
      !isRecord(item) ||
      typeof item.id !== "string" ||
      (item.type !== "image" && item.type !== "video" &&
        item.type !== "audio" && item.type !== "file" &&
        item.type !== "link") ||
      typeof item.name !== "string" ||
      typeof item.url !== "string" ||
      typeof item.createdAt !== "number" ||
      !Number.isFinite(item.createdAt) ||
      (item.mimeType !== undefined && typeof item.mimeType !== "string")
    ) {
      return null;
    }
    attachments.push({
      id: item.id,
      type: item.type,
      name: item.name,
      url: item.url,
      ...(typeof item.mimeType === "string" ? { mimeType: item.mimeType } : {}),
      createdAt: item.createdAt,
    });
  }
  return attachments;
}

export function parseLinkedJournalArtifacts(
  value: unknown,
): LinkedJournalArtifact[] | null {
  if (!Array.isArray(value)) return null;
  const artifacts: LinkedJournalArtifact[] = [];
  for (const item of value) {
    if (
      !isRecord(item) ||
      typeof item.id !== "string" ||
      (item.type !== "room" && item.type !== "thread") ||
      typeof item.title !== "string" ||
      typeof item.linkedAt !== "number" ||
      !Number.isFinite(item.linkedAt)
    ) {
      return null;
    }
    artifacts.push({
      id: item.id,
      type: item.type,
      title: item.title,
      linkedAt: item.linkedAt,
    });
  }
  return artifacts;
}

export function mapJournalRow(row: Record<string, unknown>): MuseJournalEntry {
  const context = isRecord(row.synthesized_context) ? row.synthesized_context : {};
  const hasSynthesisContext = [
    "keyInsights",
    "patterns",
    "nextActions",
    "synthesizedAt",
  ].some((key) => key in context);
  const entryType = context.type === "reflection" || context.type === "synthesis"
    ? context.type
    : hasSynthesisContext
    ? "synthesis"
    : undefined;
  return {
    id: String(row.id),
    userId: String(row.user_id),
    threadId: row.thread_id == null ? null : String(row.thread_id),
    rawThought: String(row.raw_thought ?? ""),
    mood: typeof row.mood === "string" ? row.mood : null,
    customMood: typeof context.customMood === "string"
      ? context.customMood
      : undefined,
    tags: Array.isArray(row.tags) ? row.tags.filter((tag): tag is string => typeof tag === "string") : [],
    linkedItemIds: Array.isArray(row.linked_item_ids)
      ? row.linked_item_ids.filter((id): id is string => typeof id === "string")
      : [],
    type: entryType,
    isFavorited: row.is_favorited === true,
    isPinned: row.is_pinned === true,
    isArchived: row.is_archived === true,
    isPublic: row.is_public === true,
    synthesizedContext: row.synthesized_context ?? null,
    attachments: parseJournalAttachments(context.attachments) ?? [],
    linkedArtifacts: parseLinkedJournalArtifacts(context.linkedArtifacts) ?? [],
    createdAt: row.created_at instanceof Date || typeof row.created_at === "string" ? row.created_at : null,
    updatedAt: row.updated_at instanceof Date || typeof row.updated_at === "string" ? row.updated_at : null,
  };
}

export async function listJournalEntries(userId: string): Promise<MuseJournalEntry[]> {
  const rows = await queryDB(
    "SELECT * FROM journal_entries WHERE user_id = $1 ORDER BY created_at DESC",
    userId,
  );
  return rows.map(mapJournalRow);
}

export async function deleteJournalEntry(userId: string, entryId: string): Promise<boolean> {
  const result = await executeDB(
    "DELETE FROM journal_entries WHERE id = $1 AND user_id = $2",
    entryId,
    userId,
  );
  return (result.rowCount ?? 0) > 0;
}
