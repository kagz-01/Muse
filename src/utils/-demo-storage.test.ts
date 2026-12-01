import { afterEach, describe, expect, it, vi } from "vitest";
import {
  readDemoArray,
  toDemoItem,
  toDemoJournalEntry,
} from "./demo-storage";

describe("readDemoArray", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("initializes Fresh demo records when a demo collection is missing", () => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });

    for (const key of [
      "muse_rooms_v2",
      "muse_items_v2",
      "muse_threads_v2",
      "muse_journal_v2",
    ]) {
      const entries = readDemoArray(key);
      expect(entries.length).toBeGreaterThan(0);
      expect(JSON.parse(values.get(key) ?? "null")).toHaveLength(entries.length);
    }
  });

  it("preserves an explicitly stored empty collection", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => "[]",
      setItem: vi.fn(),
    });

    expect(readDemoArray("muse_journal_v2")).toEqual([]);
  });

  it("keeps the Fresh sample content and synthesis metadata", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => null,
      setItem: vi.fn(),
    });

    const [journal] = readDemoArray("muse_journal_v2");
    const [thread] = readDemoArray("muse_threads_v2");
    const [item] = readDemoArray("muse_items_v2");

    expect(journal).toMatchObject({
      body: expect.stringContaining("reduce friction without flattening the human layer"),
      synthesis: {
        keyInsights: ["Trust is designed", "Attention is a system input"],
      },
      linkedArtifacts: expect.arrayContaining([
        expect.objectContaining({ id: "demo-t1", type: "thread" }),
      ]),
    });
    expect(toDemoJournalEntry(journal, "__demo__")?.synthesizedContext)
      .toMatchObject({
        keyInsights: ["Trust is designed", "Attention is a system input"],
      });
    expect(thread).toMatchObject({
      customStyling: { auraGradients: ["#6366f1", "#10b981"] },
      synthesis: {
        recommendations: ["Link this thread to more ritual-driven reflections"],
      },
    });
    expect(toDemoItem(item)).toMatchObject({
      id: "demo-i1",
      roomId: "demo-r1",
      authorName: "Stranger Danger",
      dataProvenance: {
        platform: "Instagram",
        integrityHash: "sha256-demo-1",
      },
    });
  });

  it("preserves empty drafts and custom journal metadata", () => {
    expect(toDemoJournalEntry({
      id: "draft-1",
      body: "",
      mood: "custom",
      customMood: "hopeful",
      linkedItemIds: ["item-1"],
      type: "reflection",
    }, "__demo__")).toMatchObject({
      id: "draft-1",
      rawThought: "",
      mood: "custom",
      customMood: "hopeful",
      linkedItemIds: ["item-1"],
      type: "reflection",
    });
  });

  it("restores room-item annotations from demo storage", () => {
    const item = toDemoItem({
      id: "demo-item-annotation",
      roomId: "demo-room",
      title: "A collected signal",
      annotations: [{
        id: "demo-annotation-1",
        annotation: "This connects to the earlier reflection.",
        createdAt: "2026-11-26T12:00:00.000Z",
        authorId: "__demo__",
        authorName: "Demo User",
      }],
    });

    expect(item?.annotations).toEqual([{
      id: "demo-annotation-1",
      annotation: "This connects to the earlier reflection.",
      createdAt: "2026-11-26T12:00:00.000Z",
      authorId: "__demo__",
      authorName: "Demo User",
      authorAvatar: undefined,
    }]);
  });
});
