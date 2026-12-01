import { authenticator } from "otplib";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  createSession,
  getSessionUser,
} from "../../../server/auth";
import {
  queryDB,
  withTransaction,
} from "../../../server/db";
import {
  encryptTotpSecret,
  type EncryptedTotpSecret,
} from "../../../server/totp";
import { postTwoFactorResponse } from "./2fa";

vi.mock("../../../server/auth", () => ({
  createSession: vi.fn(),
  getSessionUser: vi.fn(),
  isDemoUser: vi.fn((userId: string) => userId === "__demo__"),
  setSessionCookie: vi.fn((headers: Headers, sessionId: string) => {
    headers.set("set-cookie", `muse_session=${sessionId}`);
  }),
}));

vi.mock("../../../server/db", () => ({
  executeDB: vi.fn(),
  queryDB: vi.fn(),
  withTransaction: vi.fn(),
}));

type TestState = {
  encrypted: EncryptedTotpSecret | null;
  secret: string;
  setupAttempts: number;
  enabled: boolean;
  challengeAttempts: number;
};

const encryptionKey = Buffer.alloc(32, 9).toString("base64");
const originalEncryptionKey = process.env.MUSE_TOTP_ENCRYPTION_KEY;
let state: TestState;

afterEach(() => {
  if (originalEncryptionKey === undefined) {
    delete process.env.MUSE_TOTP_ENCRYPTION_KEY;
  } else {
    process.env.MUSE_TOTP_ENCRYPTION_KEY = originalEncryptionKey;
  }
});

function request(body: Record<string, unknown>, authenticated = true): Request {
  return new Request("https://muse.test/api/auth/2fa", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(authenticated ? { cookie: "muse_session=valid" } : {}),
    },
    body: JSON.stringify(body),
  });
}

describe("two-factor authentication API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.MUSE_TOTP_ENCRYPTION_KEY = encryptionKey;
    state = {
      encrypted: null,
      secret: "",
      setupAttempts: 0,
      enabled: false,
      challengeAttempts: 0,
    };
    vi.mocked(getSessionUser).mockResolvedValue("user-id");
    vi.mocked(createSession).mockResolvedValue("session-id");
    vi.mocked(queryDB).mockImplementation(async (query: string, ...values: unknown[]) => {
      if (query.includes("SELECT email FROM users")) {
        return [{ email: "person@example.com" }] as never[];
      }
      if (query.includes("INSERT INTO user_two_factor")) {
        state.encrypted = {
          secret_ciphertext: values[1] as Buffer,
          secret_iv: values[2] as Buffer,
          secret_auth_tag: values[3] as Buffer,
        };
        return [{ user_id: "user-id" }] as never[];
      }
      return [] as never[];
    });

    const client = {
      query: vi.fn(async (query: string, values: unknown[] = []) => {
        if (query.includes("FROM user_two_factor") && query.includes("FOR UPDATE")) {
          return {
            rows: state.encrypted
              ? [{
                ...state.encrypted,
                enabled_at: state.enabled ? new Date() : null,
                pending_expires_at: new Date(Date.now() + 60_000),
                setup_attempts: state.setupAttempts,
              }]
              : [],
            rowCount: state.encrypted ? 1 : 0,
          };
        }
        if (query.includes("FROM user_login_challenges c")) {
          return {
            rows: state.encrypted
              ? [{
                ...state.encrypted,
                user_id: "user-id",
                attempts: state.challengeAttempts,
                enabled_at: new Date(),
                pending_expires_at: null,
                setup_attempts: 0,
              }]
              : [],
            rowCount: state.encrypted ? 1 : 0,
          };
        }
        if (query.includes("SET setup_attempts")) {
          state.setupAttempts = values[1] as number;
          return { rows: [], rowCount: 1 };
        }
        if (query.includes("SET enabled_at")) {
          state.enabled = true;
          return { rows: [], rowCount: 1 };
        }
        if (query.includes("SET attempts")) {
          state.challengeAttempts = values[1] as number;
          return { rows: [], rowCount: 1 };
        }
        if (query.includes("DELETE FROM user_two_factor")) {
          state.encrypted = null;
          return { rows: [], rowCount: 1 };
        }
        return { rows: [], rowCount: 1 };
      }),
    };
    vi.mocked(withTransaction).mockImplementation(async (operation) =>
      await operation(client as never)
    );
  });

  it("requires a valid code before enabling a persisted encrypted secret", async () => {
    const setupResponse = await postTwoFactorResponse(request({ action: "generate" }));
    expect(setupResponse.status).toBe(200);
    const setup = await setupResponse.json() as { secret: string; otpauthUrl: string };
    state.secret = setup.secret;
    expect(state.encrypted).not.toBeNull();
    expect(setup.otpauthUrl).toContain(encodeURIComponent("person@example.com"));

    const wrongToken = authenticator.generate(setup.secret) === "000000"
      ? "000001"
      : "000000";
    const invalidResponse = await postTwoFactorResponse(request({
      action: "verify",
      token: wrongToken,
    }));
    expect(invalidResponse.status).toBe(401);
    expect(state.enabled).toBe(false);

    const validResponse = await postTwoFactorResponse(request({
      action: "verify",
      token: authenticator.generate(setup.secret),
    }));
    expect(validResponse.status).toBe(200);
    await expect(validResponse.json()).resolves.toEqual({
      success: true,
      enabled: true,
    });
    expect(state.enabled).toBe(true);
  });

  it("creates a session only after a login challenge code is valid", async () => {
    const secret = authenticator.generateSecret();
    state.secret = secret;
    state.encrypted = encryptTotpSecret(secret);
    const challengeId = "c3f2a314-269f-4efb-9e85-f5a95cfda699";
    const token = authenticator.generate(secret);
    const wrongToken = token === "000000" ? "000001" : "000000";

    const invalidResponse = await postTwoFactorResponse(request({
      action: "login",
      challengeId,
      token: wrongToken,
    }, false));
    expect(invalidResponse.status).toBe(401);
    expect(createSession).not.toHaveBeenCalled();

    const response = await postTwoFactorResponse(request({
      action: "login",
      challengeId,
      token,
    }, false));

    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("muse_session=session-id");
    expect(createSession).toHaveBeenCalledWith("user-id");
  });

  it("does not disable 2FA when the account has no active enrollment", async () => {
    const response = await postTwoFactorResponse(request({
      action: "disable",
      token: "123456",
    }));

    expect(response.status).toBe(409);
    expect(createSession).not.toHaveBeenCalled();
  });
});
