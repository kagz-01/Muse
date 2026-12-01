import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchWithOfflineQueue,
  flushSyncQueue,
  getSyncQueueStatus,
  OfflineWriteQueuedError,
  setActiveSyncUser,
} from "./sync-queue";

function installStorage() {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  return values;
}

describe("offline write queue", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("queues eligible failed writes for the active account without faking success", async () => {
    const storage = installStorage();
    vi.stubGlobal("navigator", { onLine: false });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    setActiveSyncUser("user-1");

    await expect(fetchWithOfflineQueue(
      "/api/journal",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawThought: "A private reflection" }),
      },
      "journal",
    )).rejects.toBeInstanceOf(OfflineWriteQueuedError);

    const queue = JSON.parse(storage.get("muse_sync_queue") ?? "[]");
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({
      method: "POST",
      url: "/api/journal",
      body: JSON.stringify({ rawThought: "A private reflection" }),
      entity: "journal",
      ownerId: "user-1",
    });
    expect(getSyncQueueStatus()).toMatchObject({
      pending: 1,
      failed: 0,
      locked: 0,
    });
  });

  it("does not queue writes without an account or for cross-origin URLs", async () => {
    installStorage();
    vi.stubGlobal("navigator", { onLine: false });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    setActiveSyncUser(null);

    await expect(fetchWithOfflineQueue(
      "/api/journal",
      { method: "POST", body: "{}" },
      "journal",
    )).rejects.toThrow("offline");

    setActiveSyncUser("user-1");
    await expect(fetchWithOfflineQueue(
      "https://outside.example/api/journal",
      { method: "POST", body: "{}" },
      "journal",
    )).rejects.toThrow("offline");
    expect(getSyncQueueStatus().pending).toBe(0);
  });

  it("does not queue authentication requests or multipart uploads", async () => {
    installStorage();
    vi.stubGlobal("navigator", { onLine: false });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    setActiveSyncUser("user-1");

    await expect(fetchWithOfflineQueue(
      "/api/auth/login",
      { method: "POST", body: "{}" },
      "journal",
    )).rejects.toThrow("offline");
    await expect(fetchWithOfflineQueue(
      "/api/items/upload-document",
      { method: "POST", body: new FormData() },
      "item",
    )).rejects.toThrow("offline");

    expect(getSyncQueueStatus().pending).toBe(0);
  });

  it("never replays queued writes under a different signed-in account", async () => {
    installStorage();
    vi.stubGlobal("navigator", { onLine: false });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    setActiveSyncUser("user-1");
    await expect(fetchWithOfflineQueue(
      "/api/journal",
      { method: "POST", body: "{}" },
      "journal",
    )).rejects.toBeInstanceOf(OfflineWriteQueuedError);

    vi.stubGlobal("navigator", { onLine: true });
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({ id: "user-2", isDemo: false }),
    );
    vi.stubGlobal("fetch", fetchMock);
    setActiveSyncUser("user-2");
    await flushSyncQueue();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(getSyncQueueStatus()).toMatchObject({
      pending: 0,
      failed: 0,
      locked: 1,
    });
  });

  it("keeps legacy unowned entries locked instead of replaying them for a new account", () => {
    const storage = installStorage();
    storage.set("muse_sync_queue", JSON.stringify([{
      id: "legacy-entry",
      method: "POST",
      url: "/api/journal",
      payload: { rawThought: "An older queued note" },
      entity: "journal",
      queuedAt: Date.now(),
      retryCount: 0,
    }]));
    setActiveSyncUser("user-1");

    expect(getSyncQueueStatus()).toMatchObject({
      pending: 0,
      failed: 0,
      locked: 1,
    });
    expect(JSON.parse(storage.get("muse_sync_queue") ?? "[]")[0].legacyData)
      .toMatchObject({ payload: { rawThought: "An older queued note" } });
  });

  it("replays queued writes only after confirming the original account", async () => {
    installStorage();
    vi.stubGlobal("navigator", { onLine: false });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    setActiveSyncUser("user-1");
    await expect(fetchWithOfflineQueue(
      "/api/journal",
      { method: "POST", body: "{}" },
      "journal",
    )).rejects.toBeInstanceOf(OfflineWriteQueuedError);

    vi.stubGlobal("navigator", { onLine: true });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ id: "user-1", isDemo: false }))
      .mockResolvedValueOnce(new Response(null, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    await flushSyncQueue();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(
      (globalThis.localStorage as Storage).getItem("muse_sync_queue") ?? "[]",
    )).toEqual([]);
    expect(getSyncQueueStatus().pending).toBe(0);
  });
});
