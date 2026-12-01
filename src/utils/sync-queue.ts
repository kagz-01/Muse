import { publishAppNotification } from "./app-notifications";

export type SyncEntity =
  | "journal"
  | "room"
  | "thread"
  | "item"
  | "settings"
  | "streak";

type SyncMethod = "POST" | "PUT" | "DELETE" | "PATCH";

interface SyncOperation {
  id: string;
  method: SyncMethod;
  url: string;
  body?: string;
  legacyData?: Record<string, unknown>;
  contentType?: string;
  entity: SyncEntity;
  ownerId: string;
  queuedAt: number;
  retryCount: number;
  failed?: boolean;
}

export interface SyncQueueStatus {
  pending: number;
  failed: number;
  locked: number;
  syncing: boolean;
}

export class OfflineWriteQueuedError extends Error {
  constructor() {
    super(
      "Saved on this device and queued to sync when you reconnect. Avoid submitting it again.",
    );
    this.name = "OfflineWriteQueuedError";
  }
}

const QUEUE_KEY = "muse_sync_queue";
const ACTIVE_USER_KEY = "muse_sync_active_user";
const QUEUE_CHANGED_EVENT = "muse:sync-queue-changed";
const SYNC_COMPLETE_EVENT = "muse:sync-complete";
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 5000;

const entityPaths: Record<SyncEntity, RegExp> = {
  journal: /^\/api\/journal(?:\/[^/]+)?$/,
  room: /^\/api\/rooms(?:\/[^/]+)?$/,
  thread: /^\/api\/threads(?:\/[^/]+)?$/,
  item: /^\/api\/items(?:\/[^/]+(?:\/annotate)?)?$/,
  settings: /^\/api\/user\/settings$/,
  streak: /^\/api\/user\/streaks$/,
};

let activeUserId: string | null | undefined;
let isSyncing = false;
let isFlushing = false;
let syncListenerAttached = false;

function localStorageOrThrow(): Storage {
  if (!globalThis.localStorage) {
    throw new Error("Offline sync is unavailable because browser storage is disabled.");
  }
  return globalThis.localStorage;
}

function isSyncEntity(value: unknown): value is SyncEntity {
  return typeof value === "string" && value in entityPaths;
}

function isSyncMethod(value: unknown): value is SyncMethod {
  return value === "POST" || value === "PUT" || value === "DELETE" ||
    value === "PATCH";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function event(type: string, detail?: unknown): void {
  if (typeof globalThis.dispatchEvent !== "function") return;
  globalThis.dispatchEvent(
    detail === undefined
      ? new Event(type)
      : new CustomEvent(type, { detail }),
  );
}

function getActiveUserId(): string | null {
  if (activeUserId !== undefined) return activeUserId;
  const saved = localStorageOrThrow().getItem(ACTIVE_USER_KEY);
  activeUserId = saved || null;
  return activeUserId;
}

function pathForUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const base = globalThis.location?.origin ?? "https://muse.local";
    const url = new URL(value, base);
    if (url.origin !== base || url.search || url.hash) return null;
    return url.pathname;
  } catch {
    return null;
  }
}

function validateOperation(value: unknown): SyncOperation {
  if (!isRecord(value) || typeof value.id !== "string" ||
    !isSyncMethod(value.method) || !isSyncEntity(value.entity) ||
    typeof value.queuedAt !== "number" || !Number.isFinite(value.queuedAt) ||
    typeof value.retryCount !== "number" || !Number.isInteger(value.retryCount) ||
    (value.body !== undefined && typeof value.body !== "string") ||
    (value.contentType !== undefined && typeof value.contentType !== "string")) {
    throw new Error("Saved sync queue has an invalid operation.");
  }

  const url = pathForUrl(value.url);
  if (!url || !entityPaths[value.entity].test(new URL(url, "https://muse.local").pathname)) {
    throw new Error("Saved sync queue contains an unsupported request.");
  }

  const ownerId = typeof value.ownerId === "string" ? value.ownerId : "";
  return {
    id: value.id,
    method: value.method,
    url,
    body: value.body as string | undefined,
    legacyData: typeof value.ownerId === "string" ? undefined : value,
    contentType: value.contentType as string | undefined,
    entity: value.entity,
    ownerId,
    queuedAt: value.queuedAt,
    retryCount: value.retryCount,
    failed: value.failed === true || !ownerId,
  };
}

function readQueue(): SyncOperation[] {
  const storage = localStorageOrThrow();
  const raw = storage.getItem(QUEUE_KEY);
  if (!raw) return [];

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch (error) {
    throw new Error("Saved sync queue contains invalid JSON.", { cause: error });
  }
  if (!Array.isArray(value)) {
    throw new Error("Saved sync queue has an invalid format.");
  }

  const operations = value.map(validateOperation);
  const hasLegacyRows = value.some((row) =>
    !isRecord(row) || typeof row.ownerId !== "string"
  );
  if (hasLegacyRows) {
    storage.setItem(QUEUE_KEY, JSON.stringify(operations));
  }
  return operations;
}

function writeQueue(operations: SyncOperation[]): void {
  localStorageOrThrow().setItem(QUEUE_KEY, JSON.stringify(operations));
}

function notifyQueueChanged(): void {
  event(QUEUE_CHANGED_EVENT, getSyncQueueStatus());
}

function bodyForQueue(body: BodyInit | null | undefined): string | undefined | null {
  if (body === undefined || body === null) return undefined;
  return typeof body === "string" ? body : null;
}

function makeRequestPath(input: RequestInfo | URL): string | null {
  const value = typeof input === "string"
    ? input
    : input instanceof URL
    ? input.href
    : input.url;
  return pathForUrl(value);
}

function newId(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  throw new Error("Offline sync requires a secure random ID generator.");
}

function enqueue(
  url: string,
  method: SyncMethod,
  body: string | undefined,
  contentType: string | undefined,
  entity: SyncEntity,
  ownerId: string,
): void {
  const queue = readQueue();
  queue.push({
    id: newId(),
    method,
    url,
    body,
    contentType,
    entity,
    ownerId,
    queuedAt: Date.now(),
    retryCount: 0,
  });
  writeQueue(queue);
  notifyQueueChanged();
  publishAppNotification({
    title: "Queued for Sync",
    message: "This change is saved on this device and will sync when you reconnect.",
  });
}

export function setActiveSyncUser(userId: string | null): void {
  const normalized = userId?.trim() || null;
  activeUserId = normalized;
  const storage = localStorageOrThrow();
  if (normalized) storage.setItem(ACTIVE_USER_KEY, normalized);
  else storage.removeItem(ACTIVE_USER_KEY);
  notifyQueueChanged();
}

export function getSyncQueueStatus(): SyncQueueStatus {
  const userId = getActiveUserId();
  const operations = readQueue();
  const owned = userId
    ? operations.filter((operation) => operation.ownerId === userId)
    : [];
  return {
    pending: owned.filter((operation) => !operation.failed).length,
    failed: owned.filter((operation) => operation.failed).length,
    locked: operations.length - owned.length,
    syncing: isSyncing,
  };
}

export async function fetchWithOfflineQueue(
  input: RequestInfo | URL,
  init: RequestInit,
  entity: SyncEntity,
): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch (error) {
    if (
      !(error instanceof TypeError) ||
      globalThis.navigator?.onLine !== false
    ) {
      throw error;
    }

    const method = (init.method ?? "GET").toUpperCase();
    const body = bodyForQueue(init.body);
    const url = makeRequestPath(input);
    if (
      !isSyncMethod(method) || !url || !entityPaths[entity].test(
        new URL(url, "https://muse.local").pathname,
      ) || body === null
    ) {
      throw error;
    }
    const ownerId = getActiveUserId();
    if (!ownerId) throw error;

    const headers = new Headers(init.headers);
    enqueue(
      url,
      method,
      body,
      body === undefined ? undefined : headers.get("content-type") ?? "application/json",
      entity,
      ownerId,
    );
    throw new OfflineWriteQueuedError();
  }
}

async function sessionMatches(userId: string): Promise<boolean> {
  const response = await fetch("/api/auth/session", {
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) return false;
  const session: unknown = await response.json();
  return isRecord(session) && session.id === userId && session.isDemo !== true;
}

export async function flushSyncQueue(): Promise<void> {
  const userId = getActiveUserId();
  if (isFlushing || !userId || globalThis.navigator?.onLine === false) return;
  isFlushing = true;
  isSyncing = true;

  try {
    notifyQueueChanged();
    if (!await sessionMatches(userId)) {
      if (getActiveUserId() === userId) setActiveSyncUser(null);
      return;
    }
    if (getActiveUserId() !== userId) {
      return;
    }

    const initialQueue = readQueue();
    const outcomes = new Map<string, SyncOperation | null>();
    let blocked = false;

    for (const operation of initialQueue) {
      if (operation.ownerId !== userId) continue;
      if (operation.failed || blocked) {
        blocked = true;
        continue;
      }

      try {
        const headers = new Headers();
        if (operation.contentType) {
          headers.set("Content-Type", operation.contentType);
        }
        const response = await fetch(operation.url, {
          method: operation.method,
          credentials: "same-origin",
          headers,
          body: operation.body,
        });
        if (response.ok) {
          outcomes.set(operation.id, null);
          continue;
        }

        const failed = response.status >= 400 && response.status < 500;
        const retryCount = failed
          ? operation.retryCount
          : operation.retryCount + 1;
        outcomes.set(operation.id, {
          ...operation,
          retryCount,
          failed: failed || retryCount >= MAX_RETRIES,
        });
        blocked = true;
      } catch {
        const retryCount = operation.retryCount + 1;
        outcomes.set(operation.id, {
          ...operation,
          retryCount,
          failed: retryCount >= MAX_RETRIES,
        });
        blocked = true;
      }
    }

    const currentQueue = readQueue();
    const nextQueue = currentQueue.flatMap((operation) => {
      if (!outcomes.has(operation.id)) return [operation];
      const outcome = outcomes.get(operation.id);
      return outcome ? [outcome] : [];
    });
    writeQueue(nextQueue);

    if (initialQueue.some((operation) =>
      operation.ownerId === userId && outcomes.get(operation.id) === null
    )) {
      event(SYNC_COMPLETE_EVENT);
    }
    notifyQueueChanged();
  } finally {
    isSyncing = false;
    isFlushing = false;
    notifyQueueChanged();
  }
}

export function startSyncListener(): void {
  if (
    syncListenerAttached ||
    typeof globalThis.addEventListener !== "function"
  ) return;
  syncListenerAttached = true;

  globalThis.addEventListener("online", () => {
    globalThis.setTimeout(() => {
      void flushSyncQueue().catch((error) =>
        console.error("Unable to replay offline writes.", error)
      );
    }, RETRY_DELAY_MS);
  });

  globalThis.addEventListener("storage", (storageEvent) => {
    if (storageEvent.key === QUEUE_KEY || storageEvent.key === ACTIVE_USER_KEY) {
      if (storageEvent.key === ACTIVE_USER_KEY) {
        activeUserId = storageEvent.newValue || null;
      }
      notifyQueueChanged();
    }
  });
}
