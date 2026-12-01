import { createFileRoute } from "@tanstack/react-router";
import { authenticator } from "otplib";
import {
  createSession,
  getSessionUser,
  isDemoUser,
  setSessionCookie,
} from "../../../server/auth";
import { executeDB, queryDB, withTransaction } from "../../../server/db";
import {
  decryptTotpSecret,
  encryptTotpSecret,
  type EncryptedTotpSecret,
  TotpEncryptionConfigError,
} from "../../../server/totp";

type JsonRecord = Record<string, unknown>;

type StoredTotpSecret = EncryptedTotpSecret & {
  enabled_at: Date | string | null;
  pending_expires_at: Date | string | null;
  setup_attempts: number;
};

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOtpToken(value: unknown): value is string {
  return typeof value === "string" && /^\d{6}$/.test(value);
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i
      .test(value);
}

function isExpired(value: Date | string | null): boolean {
  return !value || new Date(value).getTime() <= Date.now();
}

async function generateSetup(userId: string): Promise<Response> {
  const users = await queryDB<{ email: string }>(
    "SELECT email FROM users WHERE id = $1",
    userId,
  );
  const email = users[0]?.email;
  if (!email) return new Response("User not found", { status: 404 });

  const secret = authenticator.generateSecret();
  const encrypted = encryptTotpSecret(secret);
  const rows = await queryDB<{ user_id: string }>(
    `INSERT INTO user_two_factor
       (user_id, secret_ciphertext, secret_iv, secret_auth_tag, enabled_at,
        pending_expires_at, setup_attempts)
     VALUES ($1, $2, $3, $4, NULL, NOW() + INTERVAL '10 minutes', 0)
     ON CONFLICT (user_id) DO UPDATE SET
       secret_ciphertext = EXCLUDED.secret_ciphertext,
       secret_iv = EXCLUDED.secret_iv,
       secret_auth_tag = EXCLUDED.secret_auth_tag,
       enabled_at = NULL,
       pending_expires_at = EXCLUDED.pending_expires_at,
       setup_attempts = 0
     WHERE user_two_factor.enabled_at IS NULL
     RETURNING user_id`,
    userId,
    encrypted.secret_ciphertext,
    encrypted.secret_iv,
    encrypted.secret_auth_tag,
  );
  if (rows.length === 0) {
    return new Response("Disable two-factor authentication before setting it up again.", {
      status: 409,
    });
  }

  return Response.json({
    secret,
    otpauthUrl: authenticator.keyuri(email, "Muse OS", secret),
  });
}

async function verifySetup(
  userId: string,
  token: unknown,
): Promise<Response> {
  if (!isOtpToken(token)) {
    return new Response("Enter the six-digit verification code.", { status: 400 });
  }

  const outcome = await withTransaction(async (client) => {
    const rows = await client.query<StoredTotpSecret>(
      `SELECT secret_ciphertext, secret_iv, secret_auth_tag, enabled_at,
              pending_expires_at, setup_attempts
       FROM user_two_factor
       WHERE user_id = $1
       FOR UPDATE`,
      [userId],
    );
    const stored = rows.rows[0];
    if (!stored || stored.enabled_at) return "missing";
    if (isExpired(stored.pending_expires_at)) {
      await client.query(
        "DELETE FROM user_two_factor WHERE user_id = $1 AND enabled_at IS NULL",
        [userId],
      );
      return "expired";
    }
    if (stored.setup_attempts >= 5) {
      await client.query(
        "DELETE FROM user_two_factor WHERE user_id = $1 AND enabled_at IS NULL",
        [userId],
      );
      return "rate-limited";
    }

    if (!authenticator.check(token, decryptTotpSecret(stored))) {
      const attempts = stored.setup_attempts + 1;
      if (attempts >= 5) {
        await client.query(
          "DELETE FROM user_two_factor WHERE user_id = $1 AND enabled_at IS NULL",
          [userId],
        );
        return "rate-limited";
      }
      await client.query(
        "UPDATE user_two_factor SET setup_attempts = $2 WHERE user_id = $1 AND enabled_at IS NULL",
        [userId, attempts],
      );
      return "invalid";
    }

    const result = await client.query(
      `UPDATE user_two_factor
       SET enabled_at = NOW(), pending_expires_at = NULL, setup_attempts = 0
       WHERE user_id = $1 AND enabled_at IS NULL AND pending_expires_at > NOW()`,
      [userId],
    );
    return result.rowCount === 1 ? "enabled" : "expired";
  });

  if (outcome === "missing") {
    return new Response("No pending two-factor setup was found.", { status: 409 });
  }
  if (outcome === "expired") {
    return new Response("Two-factor setup expired. Start setup again.", { status: 410 });
  }
  if (outcome === "rate-limited") {
    return new Response("Too many invalid codes. Start setup again.", { status: 429 });
  }
  if (outcome === "invalid") {
    return new Response("Invalid two-factor code.", { status: 401 });
  }
  return Response.json({ success: true, enabled: true });
}

async function disableTwoFactor(
  userId: string,
  token: unknown,
): Promise<Response> {
  if (!isOtpToken(token)) {
    return new Response("Enter the six-digit verification code.", { status: 400 });
  }

  const rows = await queryDB<StoredTotpSecret>(
    `SELECT secret_ciphertext, secret_iv, secret_auth_tag, enabled_at,
            pending_expires_at, setup_attempts
     FROM user_two_factor
     WHERE user_id = $1 AND enabled_at IS NOT NULL`,
    userId,
  );
  const stored = rows[0];
  if (!stored) {
    return new Response("Two-factor authentication is not enabled.", { status: 409 });
  }
  if (!authenticator.check(token, decryptTotpSecret(stored))) {
    return new Response("Invalid two-factor code.", { status: 401 });
  }

  await executeDB(
    "DELETE FROM user_two_factor WHERE user_id = $1 AND enabled_at IS NOT NULL",
    userId,
  );
  return Response.json({ success: true, enabled: false });
}

async function verifyLoginChallenge(
  challengeId: unknown,
  token: unknown,
): Promise<Response> {
  if (!isUuid(challengeId)) {
    return new Response("Invalid or expired login challenge.", { status: 401 });
  }

  const result = await withTransaction(async (client) => {
    const rows = await client.query<
      StoredTotpSecret & { user_id: string; attempts: number }
    >(
      `SELECT c.user_id, c.attempts, t.secret_ciphertext, t.secret_iv,
              t.secret_auth_tag, t.enabled_at, t.pending_expires_at,
              t.setup_attempts
       FROM user_login_challenges c
       JOIN user_two_factor t ON t.user_id = c.user_id
       WHERE c.id = $1 AND c.expires_at > NOW() AND t.enabled_at IS NOT NULL
       FOR UPDATE OF c, t`,
      [challengeId],
    );
    const challenge = rows.rows[0];
    if (!challenge || challenge.attempts >= 5) return { verified: false };

    const valid = isOtpToken(token) &&
      authenticator.check(token, decryptTotpSecret(challenge));
    if (!valid) {
      const attempts = challenge.attempts + 1;
      if (attempts >= 5) {
        await client.query(
          "DELETE FROM user_login_challenges WHERE id = $1",
          [challengeId],
        );
      } else {
        await client.query(
          "UPDATE user_login_challenges SET attempts = $2 WHERE id = $1",
          [challengeId, attempts],
        );
      }
      return { verified: false };
    }

    await client.query(
      "DELETE FROM user_login_challenges WHERE id = $1",
      [challengeId],
    );
    return { verified: true, userId: challenge.user_id };
  });

  if (!result.verified || !result.userId) {
    return new Response("Invalid or expired login challenge.", { status: 401 });
  }

  const sessionId = await createSession(result.userId);
  const headers = new Headers();
  setSessionCookie(headers, sessionId);
  return Response.json({ success: true }, { headers });
}

export async function postTwoFactorResponse(
  request: Request,
): Promise<Response> {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return new Response("Invalid JSON", { status: 400 });
    }
    if (!isRecord(body) || typeof body.action !== "string") {
      return new Response("Invalid request", { status: 400 });
    }

    if (body.action === "login") {
      return await verifyLoginChallenge(body.challengeId, body.token);
    }

    const userId = await getSessionUser(request);
    if (!userId) return new Response("Unauthorized", { status: 401 });
    if (isDemoUser(userId)) {
      return new Response("Two-factor authentication requires a registered account.", {
        status: 403,
      });
    }

    if (body.action === "generate") return await generateSetup(userId);
    if (body.action === "verify") return await verifySetup(userId, body.token);
    if (body.action === "disable") return await disableTwoFactor(userId, body.token);
    return new Response("Invalid action", { status: 400 });
  } catch (error) {
    if (error instanceof TotpEncryptionConfigError) {
      console.error("Two-factor encryption is not configured:", error.message);
      return new Response(
        "Two-factor authentication is unavailable until server encryption is configured.",
        { status: 503 },
      );
    }
    console.error("Two-factor request failed:", error);
    return new Response("Internal Server Error", { status: 500 });
  }
}

export const Route = createFileRoute("/api/auth/2fa")({
  server: {
    handlers: {
      POST: async ({ request }) => await postTwoFactorResponse(request),
    },
  },
});
