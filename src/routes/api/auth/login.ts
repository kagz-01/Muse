import { createFileRoute } from "@tanstack/react-router";
import {
  comparePassword,
  createSession,
  setSessionCookie,
} from "../../../server/auth";
import { queryDB } from "../../../server/db";

export async function postLoginResponse(request: Request): Promise<Response> {
  try {
    const form = await request.formData();
    const email = form.get("email")?.toString();
    const password = form.get("password")?.toString();

    if (!email || !password) {
      return new Response("Missing fields", { status: 400 });
    }

    const users = await queryDB<{
      id: string;
      password_hash: string | null;
    }>(
      "SELECT id, password_hash FROM users WHERE email = $1",
      email,
    );
    const user = users[0];
    if (!user) {
      return new Response("Invalid email or password", { status: 401 });
    }

    if (!user.password_hash) {
      return new Response(
        "Please login with your connected provider (e.g., Google)",
        { status: 401 },
      );
    }

    if (!await comparePassword(password, user.password_hash)) {
      return new Response("Invalid email or password", { status: 401 });
    }

    const twoFactor = await queryDB<{ enabled_at: Date | null }>(
      "SELECT enabled_at FROM user_two_factor WHERE user_id = $1 AND enabled_at IS NOT NULL",
      user.id,
    );
    if (twoFactor.length > 0) {
      const challengeId = crypto.randomUUID();
      await queryDB(
        "DELETE FROM user_login_challenges WHERE expires_at <= NOW()",
      );
      await queryDB(
        `INSERT INTO user_login_challenges (id, user_id, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '5 minutes')`,
        challengeId,
        user.id,
      );
      return Response.json({ twoFactorRequired: true, challengeId });
    }

    const sessionId = await createSession(user.id);
    const headers = new Headers();
    setSessionCookie(headers, sessionId);
    headers.set("location", "/dashboard");
    return new Response(null, { status: 303, headers });
  } catch (error) {
    console.error("Login failed:", error);
    return new Response("Internal Server Error", { status: 500 });
  }
}

export const Route = createFileRoute("/api/auth/login")({
  server: {
    handlers: {
      POST: async ({ request }) => await postLoginResponse(request),
    },
  },
});
