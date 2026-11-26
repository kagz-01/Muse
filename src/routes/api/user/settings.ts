import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser, isDemoUser } from "../../../server/auth";
import { DEMO_USER } from "../../../server/demo-user";
import { executeDB, queryDB } from "../../../server/db";

type SettingsRecord = Record<string, unknown>;

function isRecord(value: unknown): value is SettingsRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function mergeSettingsPreferences(
  existing: unknown,
  updates: SettingsRecord,
): SettingsRecord {
  const merged: SettingsRecord = isRecord(existing) ? { ...existing } : {};

  for (const [key, value] of Object.entries(updates)) {
    if (
      (key === "privacySecurity" || key === "profile") &&
      isRecord(value)
    ) {
      const current = isRecord(merged[key]) ? merged[key] : {};
      merged[key] = { ...current, ...value };
      continue;
    }

    merged[key] = value;
  }

  return merged;
}

export const Route = createFileRoute("/api/user/settings")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const userId = await getSessionUser(request);
        if (!userId) return new Response("Unauthorized", { status: 401 });
        if (isDemoUser(userId)) {
          return Response.json({
            name: DEMO_USER.name,
            bio: DEMO_USER.bio,
            avatarUrl: DEMO_USER.avatarUrl,
            preferences: {
              profile: {
                location: DEMO_USER.location,
                timezone: DEMO_USER.timezone,
              },
              privacySecurity: {
                accountVisibility: DEMO_USER.accountVisibility,
              },
            },
          });
        }

        const rows = await queryDB(
          "SELECT name, bio, avatar_url, preferences FROM users WHERE id = $1",
          userId,
        );
        const user = rows[0];
        if (!user) return new Response("Not found", { status: 404 });

        return Response.json({
          name: user.name || "",
          bio: user.bio || "",
          avatarUrl: user.avatar_url || "",
          preferences: user.preferences || {},
        });
      },
      PUT: async ({ request }) => {
        const userId = await getSessionUser(request);
        if (!userId) return new Response("Unauthorized", { status: 401 });
        if (isDemoUser(userId)) return Response.json({ success: true });

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return new Response("Invalid JSON", { status: 400 });
        }
        if (!isRecord(body)) return new Response("Invalid JSON", { status: 400 });

        if (typeof body.username === "string" && body.username) {
          const conflicts = await queryDB(
            "SELECT id FROM users WHERE username = $1 AND id != $2",
            body.username,
            userId,
          );
          if (conflicts.length > 0) {
            return new Response("Username already taken", { status: 409 });
          }
        }
        if (typeof body.email === "string" && body.email) {
          const conflicts = await queryDB(
            "SELECT id FROM users WHERE email = $1 AND id != $2",
            body.email,
            userId,
          );
          if (conflicts.length > 0) {
            return new Response("Email already taken", { status: 409 });
          }
        }

        const columns: Record<string, string> = {
          name: "name",
          bio: "bio",
          avatarUrl: "avatar_url",
          username: "username",
          email: "email",
        };
        const clauses: string[] = [];
        const values: unknown[] = [];

        for (const [key, column] of Object.entries(columns)) {
          if (body[key] === undefined) continue;
          clauses.push(`${column} = $${values.length + 1}`);
          values.push(body[key]);
        }

        if (body.preferences !== undefined) {
          if (!isRecord(body.preferences)) {
            return new Response("Preferences must be an object", { status: 400 });
          }
          const existingRows = await queryDB(
            "SELECT preferences FROM users WHERE id = $1",
            userId,
          );
          const existing = isRecord(existingRows[0]?.preferences)
            ? existingRows[0].preferences
            : {};
          clauses.push(`preferences = $${values.length + 1}`);
          values.push(mergeSettingsPreferences(existing, body.preferences));
        }

        if (clauses.length === 0) {
          return new Response("No valid fields", { status: 400 });
        }

        values.push(userId);
        await executeDB(
          `UPDATE users SET ${clauses.join(", ")} WHERE id = $${values.length}`,
          ...values,
        );
        return Response.json({ success: true });
      },
    },
  },
});
