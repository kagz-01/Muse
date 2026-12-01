import type { MuseItem } from "../server/items";
import type {
  JournalAttachment,
  LinkedJournalArtifact,
  MuseJournalEntry,
} from "../server/journal";
import type { MuseThread } from "../server/threads";
import { getDemoArraySeed } from "./demo-seeds";

type StoredRecord = Record<string, unknown>;

function isRecord(value: unknown): value is StoredRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function readDemoArray(key: string): StoredRecord[] {
  const raw = globalThis.localStorage.getItem(key);
  if (!raw) {
    const seed = getDemoArraySeed(key);
    if (!seed) return [];
    globalThis.localStorage.setItem(key, JSON.stringify(seed));
    return seed;
  }
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value) || !value.every(isRecord)) {
    throw new Error(`Saved ${key} data has an invalid format.`);
  }
  return value;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function asDate(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (
    typeof value === "number" && Number.isFinite(value) &&
    Math.abs(value) <= 8.64e15
  ) {
    return new Date(value).toISOString();
  }
  return null;
}

export function toDemoThread(value: unknown): MuseThread | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || typeof value.title !== "string") return null;
  return {
    id: value.id,
    roomId: typeof value.roomId === "string" ? value.roomId : null,
    title: value.title,
    description: asString(value.description),
    mood: asString(value.mood, "focus"),
    format: asString(value.format) || null,
    depth: asString(value.depth) || null,
    theme: asString(value.theme) || null,
    thesis: asString(value.thesis) || null,
    coverImage: asString(value.coverImage) || null,
    isPublic: value.isPublic === true,
    isFavorited: value.isFavorited === true,
    isPinned: value.isPinned === true,
    isArchived: value.isArchived === true,
    isVault: value.isVault === true,
    synthesisScore: typeof value.synthesisScore === "number" ? value.synthesisScore : 0,
    itemIds: asStringArray(value.itemIds),
    aiBlueprint: value.aiBlueprint ?? null,
    sourceRoomIds: asStringArray(value.sourceRoomIds),
    dialogueLayers: Array.isArray(value.dialogueLayers) ? value.dialogueLayers : [],
    resonanceMetrics: isRecord(value.resonanceMetrics)
      ? value.resonanceMetrics
      : { views: 0, connections: 0 },
    synthesis: value.synthesis ?? null,
    updatedAt: asDate(value.updatedAt),
  };
}

export function toDemoItem(value: unknown): MuseItem | null {
  if (!isRecord(value) || typeof value.id !== "string") return null;
  const annotations = Array.isArray(value.annotations)
    ? value.annotations.flatMap((annotation) => {
      if (!isRecord(annotation) || typeof annotation.id !== "string") return [];
      const text = asString(annotation.annotation);
      if (!text) return [];
      return [{
        id: annotation.id,
        annotation: text,
        createdAt: asDate(annotation.createdAt),
        authorId: asString(annotation.authorId, "__demo__"),
        authorName: asString(annotation.authorName, "Demo User"),
        authorAvatar: asString(annotation.authorAvatar) || undefined,
      }];
    })
    : undefined;
  return {
    id: value.id,
    roomId: typeof value.roomId === "string" ? value.roomId : null,
    title: asString(value.title, "Untitled Item"),
    sourceUrl: asString(value.sourceUrl),
    note: asString(value.note) || null,
    isPublic: value.isPublic === true,
    storedContent: asString(value.storedContent) || null,
    localMediaPath: asString(value.localMediaPath) || null,
    dataProvenance: isRecord(value.dataProvenance)
      ? value.dataProvenance
      : { platform: "Web", integrityHash: "" },
    createdAt: asDate(value.createdAt),
    authorId: typeof value.authorId === "string" ? value.authorId : null,
    authorName: asString(value.authorName) || undefined,
    authorAvatar: asString(value.authorAvatar) || undefined,
    annotations,
  };
}

export function toDemoJournalEntry(
  value: unknown,
  userId: string,
): MuseJournalEntry | null {
  if (!isRecord(value)) return null;
  const rawThought = typeof value.rawThought === "string"
    ? value.rawThought
    : typeof value.body === "string"
    ? value.body
    : null;
  if (typeof value.id !== "string" || rawThought === null) return null;
  const synthesizedContext = value.synthesizedContext ?? value.synthesis ?? null;
  const contextType = isRecord(synthesizedContext) &&
      (synthesizedContext.type === "reflection" ||
        synthesizedContext.type === "synthesis")
    ? synthesizedContext.type
    : undefined;
  const attachments: JournalAttachment[] = Array.isArray(value.attachments)
    ? value.attachments.flatMap((item) => {
      if (
        !isRecord(item) ||
        typeof item.id !== "string" ||
        (item.type !== "image" && item.type !== "video" &&
          item.type !== "audio" && item.type !== "file" &&
          item.type !== "link") ||
        typeof item.name !== "string" ||
        typeof item.url !== "string" ||
        typeof item.createdAt !== "number" ||
        !Number.isFinite(item.createdAt)
      ) {
        return [];
      }
      return [{
        id: item.id,
        type: item.type,
        name: item.name,
        url: item.url,
        ...(typeof item.mimeType === "string" ? { mimeType: item.mimeType } : {}),
        createdAt: item.createdAt,
      }];
    })
    : [];
  const linkedArtifacts: LinkedJournalArtifact[] = Array.isArray(value.linkedArtifacts)
    ? value.linkedArtifacts.flatMap((item) => {
      if (
        !isRecord(item) ||
        typeof item.id !== "string" ||
        (item.type !== "room" && item.type !== "thread") ||
        typeof item.title !== "string" ||
        typeof item.linkedAt !== "number" ||
        !Number.isFinite(item.linkedAt)
      ) {
        return [];
      }
      return [{
        id: item.id,
        type: item.type,
        title: item.title,
        linkedAt: item.linkedAt,
      }];
    })
    : [];
  return {
    id: value.id,
    userId,
    threadId: typeof value.threadId === "string" ? value.threadId : null,
    rawThought,
    mood: asString(value.mood) || null,
    customMood: asString(value.customMood) || undefined,
    tags: asStringArray(value.tags),
    linkedItemIds: asStringArray(value.linkedItemIds),
    type: value.type === "reflection" || value.type === "synthesis"
      ? value.type
      : contextType ??
        (isRecord(value.synthesis) ? "synthesis" : undefined),
    isFavorited: value.isFavorited === true,
    isPinned: value.isPinned === true,
    isArchived: value.isArchived === true,
    isPublic: value.isPublic === true,
    synthesizedContext,
    attachments,
    linkedArtifacts,
    createdAt: asDate(value.createdAt),
    updatedAt: asDate(value.updatedAt),
  };
}
