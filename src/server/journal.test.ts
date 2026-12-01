import { describe, expect, it } from "vitest";
import {
  mapJournalRow,
  parseJournalAttachments,
  parseLinkedJournalArtifacts,
} from "./journal";

describe("journal attachment metadata", () => {
  it("maps links and attachments from synthesized context without losing other context", () => {
    const attachments = [{
      id: "attachment-1",
      type: "link",
      name: "Reference",
      url: "https://example.test/article",
      createdAt: 1_800_000_000_000,
    }];
    const linkedArtifacts = [{
      id: "thread-1",
      type: "thread",
      title: "Attention",
      linkedAt: 1_800_000_000_001,
    }];
    const synthesizedContext = {
      sourceRoomIds: ["room-1"],
      attachments,
      linkedArtifacts,
    };

    expect(mapJournalRow({
      id: "journal-1",
      user_id: "user-1",
      raw_thought: "A reflection",
      synthesized_context: synthesizedContext,
    })).toMatchObject({
      synthesizedContext,
      attachments,
      linkedArtifacts,
    });
  });

  it("rejects malformed attachment and linked-artifact records", () => {
    expect(parseJournalAttachments([{
      id: "bad",
      type: "document",
      name: "Invalid",
      url: "blob:invalid",
      createdAt: 1,
    }])).toBeNull();
    expect(parseLinkedJournalArtifacts([{
      id: "room-1",
      type: "artifact",
      title: "Invalid",
      linkedAt: 1,
    }])).toBeNull();
  });
});
