import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser, isDemoUser } from "../../server/auth";
import { generateBlockchainHash } from "../../server/crypto";
import { queryDB } from "../../server/db";
import {
  createJournalEntryResponse,
} from "./journal";
import {
  getJournalEntryResponse,
  updateJournalEntryResponse,
} from "./journal.$id";
import { extractJournalSparkResponse } from "./journal.$id.extract";
import { mapJournalRow } from "../../server/journal";

vi.mock("../../server/auth", () => ({
  getSessionUser: vi.fn(),
  isDemoUser: vi.fn((userId: string | null) => userId === "__demo__"),
}));
vi.mock("../../server/db", () => ({
  queryDB: vi.fn(),
}));

describe("journal APIs", () => {
  beforeEach(() => {
    vi.mocked(getSessionUser).mockReset().mockResolvedValue("user-1");
    vi.mocked(isDemoUser).mockReset().mockReturnValue(false);
    vi.mocked(queryDB).mockReset();
    vi.stubEnv("GROQ_API_KEY", "test-key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("preserves journal whitespace and Fresh's successful create status", async () => {
    const rawThought = "  A private thought worth preserving.  ";
    vi.mocked(queryDB).mockResolvedValueOnce([{
      id: "journal-1",
      user_id: "user-1",
      raw_thought: rawThought,
      blockchain_hash: await generateBlockchainHash(rawThought),
      tags: [],
    }]);

    const response = await createJournalEntryResponse(
      new Request("https://muse.test/api/journal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawThought }),
      }),
    );

    expect(response.status).toBe(200);
    expect(queryDB).toHaveBeenCalledOnce();
    expect(vi.mocked(queryDB).mock.calls[0]?.[3]).toBe(rawThought);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      entry: { id: "journal-1", rawThought },
    });
  });

  it("rejects empty journal content without writing", async () => {
    const response = await createJournalEntryResponse(
      new Request("https://muse.test/api/journal", {
        method: "POST",
        body: JSON.stringify({ rawThought: " \n " }),
      }),
    );

    expect(response.status).toBe(400);
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("returns not found for demo journal details without querying the database", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");
    vi.mocked(isDemoUser).mockReturnValue(true);

    const response = await getJournalEntryResponse(
      new Request("https://muse.test/api/journal/journal-1"),
      "journal-1",
    );

    expect(response.status).toBe(404);
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("regenerates the blockchain hash when journal content changes", async () => {
    const rawThought = "Updated journal content";
    vi.mocked(queryDB).mockResolvedValueOnce([{
      id: "journal-1",
      user_id: "user-1",
      raw_thought: rawThought,
      tags: [],
    }]);

    const response = await updateJournalEntryResponse(
      new Request("https://muse.test/api/journal/journal-1", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawThought }),
      }),
      "journal-1",
    );

    expect(response.status).toBe(200);
    expect(vi.mocked(queryDB).mock.calls[0]?.[0]).toContain("blockchain_hash");
    expect(vi.mocked(queryDB).mock.calls[0]?.slice(1)).toEqual([
      rawThought,
      await generateBlockchainHash(rawThought),
      "journal-1",
      "user-1",
    ]);
  });

  it("persists a custom mood in journal metadata", async () => {
    vi.mocked(queryDB).mockResolvedValueOnce([{
      id: "journal-1",
      user_id: "user-1",
      raw_thought: "A reflection",
      synthesized_context: { customMood: "hopeful" },
      tags: [],
    }]);

    const response = await updateJournalEntryResponse(
      new Request("https://muse.test/api/journal/journal-1", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customMood: "hopeful" }),
      }),
      "journal-1",
    );

    expect(response.status).toBe(200);
    expect(vi.mocked(queryDB).mock.calls[0]?.[0]).toContain("synthesized_context");
    expect(vi.mocked(queryDB).mock.calls[0]?.slice(1)).toEqual([
      JSON.stringify({ customMood: "hopeful" }),
      "journal-1",
      "user-1",
    ]);
    await expect(response.json()).resolves.toMatchObject({
      entry: { customMood: "hopeful" },
    });
  });

  it("infers legacy synthesis entries from their stored synthesis metadata", () => {
    expect(mapJournalRow({
      id: "journal-synthesis",
      user_id: "user-1",
      synthesized_context: { keyInsights: ["A pattern"] },
    })).toMatchObject({ type: "synthesis" });
  });

  it("does not extract a spark from a journal entry the caller cannot access", async () => {
    vi.mocked(queryDB).mockResolvedValueOnce([]);
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);

    const response = await extractJournalSparkResponse(
      new Request("https://muse.test/api/journal/journal-1/extract", {
        method: "POST",
      }),
      "journal-1",
    );

    expect(response.status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects spark extraction for demo sessions before database or AI access", async () => {
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");
    vi.mocked(isDemoUser).mockReturnValue(true);
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);

    const response = await extractJournalSparkResponse(
      new Request("https://muse.test/api/journal/journal-1/extract", {
        method: "POST",
      }),
      "journal-1",
    );

    expect(response.status).toBe(403);
    expect(queryDB).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects journal entries shorter than Fresh's extraction minimum", async () => {
    vi.mocked(queryDB).mockResolvedValueOnce([{
      id: "journal-1",
      raw_thought: "123456789",
    }]);
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);

    const response = await extractJournalSparkResponse(
      new Request("https://muse.test/api/journal/journal-1/extract", {
        method: "POST",
      }),
      "journal-1",
    );

    expect(response.status).toBe(400);
    expect(queryDB).toHaveBeenCalledOnce();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("creates a public, privacy-scrubbed spark from an owned journal entry", async () => {
    vi.mocked(queryDB)
      .mockResolvedValueOnce([{
        id: "journal-1",
        raw_thought: "A private reflection about learning to trust change.",
      }])
      .mockResolvedValueOnce([{
        id: "item-1",
        user_id: "user-1",
        title: "Spark of Insight",
        note: "Growth often begins with accepting uncertainty.",
        is_public: true,
      }]);
    const fetch = vi.fn().mockResolvedValue(
      Response.json({
        choices: [{
          message: { content: '"Growth often begins with accepting uncertainty."' },
        }],
      }),
    );
    vi.stubGlobal("fetch", fetch);

    const response = await extractJournalSparkResponse(
      new Request("https://muse.test/api/journal/journal-1/extract", {
        method: "POST",
      }),
      "journal-1",
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      spark: {
        id: "item-1",
        title: "Spark of Insight",
        note: "Growth often begins with accepting uncertainty.",
        is_public: true,
      },
    });
    const groqRequest = JSON.parse(fetch.mock.calls[0]?.[1]?.body as string);
    expect(groqRequest.messages[0].content).toContain(
      "Strip all personally identifiable information",
    );
    expect(groqRequest.messages[1].content).toContain(
      "private reflection about learning to trust change",
    );
    expect(vi.mocked(queryDB).mock.calls[1]?.[0]).toContain("is_public");
    expect(vi.mocked(queryDB).mock.calls[1]?.slice(1)).toEqual([
      "user-1",
      "Spark of Insight",
      "Growth often begins with accepting uncertainty.",
    ]);
  });
});
