import { describe, expect, it } from "vitest";
import { getJokeResponse } from "./joke";

describe("joke API", () => {
  it("returns a plain-text joke", async () => {
    const response = getJokeResponse();

    expect(response.headers.get("content-type")).toContain("text/plain");
    expect(await response.text()).toContain("Muse room");
  });
});
