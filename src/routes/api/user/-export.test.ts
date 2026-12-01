import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionUser } from "../../../server/auth";
import { queryDB } from "../../../server/db";
import { getDemoArraySeed } from "../../../utils/demo-seeds";
import { DEMO_USER } from "../../../server/demo-user";
import { getExportResponse } from "./export";

vi.mock("../../../server/auth", () => ({
  getSessionUser: vi.fn(),
  isDemoUser: (userId: string | null) => userId === "__demo__",
}));
vi.mock("../../../server/db", () => ({
  queryDB: vi.fn(),
}));

describe("user export API", () => {
  beforeEach(() => {
    vi.mocked(getSessionUser).mockReset();
    vi.mocked(queryDB).mockReset();
    vi.mocked(getSessionUser).mockResolvedValue("__demo__");
  });

  it("exports the complete demo user and seeded journals as JSON", async () => {
    const response = await getExportResponse(
      new Request("https://muse.test/api/user/export"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      user: DEMO_USER,
      journals: getDemoArraySeed("muse_journal_v2"),
    });
    expect(response.headers.get("content-disposition")).toContain(
      "muse_export.json",
    );
    expect(queryDB).not.toHaveBeenCalled();
  });

  it("exports seeded demo journal content as CSV", async () => {
    const response = await getExportResponse(
      new Request("https://muse.test/api/user/export?format=csv"),
    );
    const csv = await response.text();

    expect(response.headers.get("content-type")).toBe("text/csv");
    expect(csv.split("\n")).toHaveLength(4);
    expect(csv).toContain(
      '"demo-j1","The most useful systems are the ones that reduce friction',
    );
    expect(csv).toContain('"demo-j2","The rituals I keep are not ornamental.');
    expect(queryDB).not.toHaveBeenCalled();
  });
});
