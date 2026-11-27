import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AI_ENGINE_URL,
  BLOCKCHAIN_URL,
  probeService,
} from "../../../server/services";
import { getServiceHealthResponse } from "./services";

vi.mock("../../../server/services", () => ({
  AI_ENGINE_URL: "https://ai.muse.test",
  BLOCKCHAIN_URL: "https://blockchain.muse.test",
  probeService: vi.fn(),
}));

describe("service health API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reports healthy only when both services are up", async () => {
    vi.mocked(probeService)
      .mockResolvedValueOnce({
        status: "up",
        statusCode: 200,
        endpoint: `${AI_ENGINE_URL}/`,
      })
      .mockResolvedValueOnce({
        status: "up",
        statusCode: 204,
        endpoint: `${BLOCKCHAIN_URL}/`,
      });

    const response = await getServiceHealthResponse();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      status: "healthy",
      services: {
        ai: { status: "up", statusCode: 200 },
        blockchain: { status: "up", statusCode: 204 },
      },
    });
    expect(new Date(body.checkedAt).toISOString()).toBe(body.checkedAt);
    expect(probeService).toHaveBeenNthCalledWith(1, `${AI_ENGINE_URL}/`);
    expect(probeService).toHaveBeenNthCalledWith(2, `${BLOCKCHAIN_URL}/`);
  });

  it("reports degraded when either service is down", async () => {
    vi.mocked(probeService)
      .mockResolvedValueOnce({
        status: "up",
        statusCode: 200,
        endpoint: `${AI_ENGINE_URL}/`,
      })
      .mockResolvedValueOnce({
        status: "down",
        statusCode: null,
        endpoint: `${BLOCKCHAIN_URL}/`,
      });

    const response = await getServiceHealthResponse();

    expect(await response.json()).toMatchObject({
      status: "degraded",
      services: {
        ai: { status: "up" },
        blockchain: { status: "down", statusCode: null },
      },
    });
  });
});
