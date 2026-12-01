import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { existsSync, readFileSync } from "node:fs";
import { Pool } from "pg";

config({ path: ".env.local" });
config({ path: ".env" });

const apply = process.argv.includes("--apply");
const invalidArgs = process.argv.slice(2).filter((arg) => arg !== "--apply");
if (invalidArgs.length) {
  throw new Error(`Unknown option: ${invalidArgs[0]}`);
}

const connectionString = process.env.DIRECT_DATABASE_URL?.trim() ||
  process.env.DATABASE_URL?.trim();
if (!connectionString) {
  throw new Error(
    "DIRECT_DATABASE_URL or DATABASE_URL must point to the Muse database.",
  );
}

const projectUrl = process.env.SUPABASE_URL?.trim();
const apiKey = process.env.SUPABASE_SECRET_KEY?.trim() ||
  process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
if (!projectUrl || !apiKey) {
  throw new Error(
    "SUPABASE_URL and a server-only Supabase secret key are required.",
  );
}

const supabaseUrl = new URL(projectUrl);
if (
  (supabaseUrl.protocol !== "https:" && supabaseUrl.hostname !== "localhost" &&
    supabaseUrl.hostname !== "127.0.0.1") ||
  supabaseUrl.search ||
  supabaseUrl.hash
) {
  throw new Error("SUPABASE_URL must use HTTPS outside local development.");
}
const storageUrl =
  `${supabaseUrl.origin}${supabaseUrl.pathname.replace(/\/$/, "")}/storage/v1`;
const bucket = "muse-private-media";

const mediaFolders = {
  avatar: "avatars",
  "room-cover": "room-covers",
  "thread-cover": "thread-covers",
  "journal-attachment": "journal-attachments",
};
const maxBytes = {
  avatar: 2 * 1024 * 1024,
  "room-cover": 50 * 1024 * 1024,
  "thread-cover": 50 * 1024 * 1024,
  "journal-attachment": 15_000_000,
};
const mimeExtensions = {
  "image/avif": "avif",
  "image/gif": "gif",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
  "audio/aac": "aac",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/webm": "webm",
  "application/pdf": "pdf",
  "application/json": "json",
  "application/zip": "zip",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation":
    "pptx",
  "text/csv": "csv",
  "text/plain": "txt",
};

function poolOptions(connectionString) {
  const url = new URL(connectionString);
  if (!url.hostname.endsWith(".supabase.com") &&
    !url.hostname.endsWith(".supabase.co")) {
    return { connectionString, max: 1 };
  }

  const caPath = process.env.PGSSLROOTCERT ||
    [
      "/etc/ssl/certs/ca-certificates.crt",
      "/etc/ssl/cert.pem",
      "/etc/pki/tls/certs/ca-bundle.crt",
    ].find((candidate) => existsSync(candidate));
  if (!caPath || !existsSync(caPath)) {
    throw new Error(
      "A trusted system CA bundle is required for verified Supabase TLS. Set PGSSLROOTCERT to its path.",
    );
  }

  url.searchParams.delete("sslmode");
  url.searchParams.delete("sslrootcert");
  return {
    connectionString: url.toString(),
    ssl: {
      ca: readFileSync(caPath, "utf8"),
      rejectUnauthorized: true,
    },
    max: 1,
  };
}

const pool = new Pool(poolOptions(connectionString));
let migrated = 0;
let skipped = 0;

function authHeaders() {
  return {
    apikey: apiKey,
    Authorization: `Bearer ${apiKey}`,
  };
}

async function uploadDataUrl(dataUrl, userId, purpose) {
  const match = /^data:([^;,]+);base64,([A-Za-z0-9+/]*={0,2})$/.exec(dataUrl);
  if (!match) throw new Error(`Unsupported data URL for ${purpose}.`);

  const contentType = match[1].split(";")[0].trim().toLowerCase();
  const extension = mimeExtensions[contentType];
  if (!extension || (purpose !== "journal-attachment" && !contentType.startsWith("image/"))) {
    throw new Error(`Unsupported media type for ${purpose}: ${contentType}.`);
  }
  const bytes = Buffer.from(match[2], "base64");
  if (
    !bytes.length ||
    bytes.toString("base64").replace(/=+$/, "") !==
      match[2].replace(/=+$/, "")
  ) {
    throw new Error("Invalid base64 media data.");
  }
  if (bytes.length > maxBytes[purpose]) {
    throw new Error(`Media exceeds the configured size limit for ${purpose}.`);
  }

  const path =
    `${userId}/${mediaFolders[purpose]}/${randomUUID()}.${extension}`;
  const response = await fetch(
    `${storageUrl}/object/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`,
    {
      method: "POST",
      headers: {
        ...authHeaders(),
        "Content-Type": contentType,
        "cache-control": "max-age=3600",
        "x-upsert": "false",
      },
      body: bytes,
    },
  );
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(
      `Supabase Storage upload failed (${response.status}): ${detail.slice(0, 300)}`,
    );
  }
  return { path, reference: `muse-storage://${bucket}/${path}` };
}

async function removeUploadedObjects(paths) {
  if (paths.length === 0) return;
  const response = await fetch(`${storageUrl}/object/${bucket}`, {
    method: "DELETE",
    headers: {
      ...authHeaders(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ prefixes: paths }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(
      `Unable to remove an unreferenced upload (${response.status}): ${detail.slice(0, 300)}`,
    );
  }
}

async function migrateField(rows, purpose, field, update) {
  for (const row of rows) {
    if (typeof row[field] !== "string" || !row[field].startsWith("data:")) {
      continue;
    }
    if (!apply) {
      skipped += 1;
      continue;
    }

    const uploaded = await uploadDataUrl(row[field], row.user_id ?? row.id, purpose);
    try {
      const result = await update(row, uploaded.reference);
      if (result.rowCount !== 1) {
        await removeUploadedObjects([uploaded.path]);
        skipped += 1;
        continue;
      }
      migrated += 1;
    } catch (error) {
      await removeUploadedObjects([uploaded.path]);
      throw error;
    }
  }
}

try {
  const [users, rooms, threads, journals, blobAttachments] = await Promise.all([
    pool.query(
      "SELECT id, avatar_url FROM users WHERE avatar_url LIKE 'data:%'",
    ),
    pool.query(
      "SELECT id, user_id, cover_image FROM rooms WHERE cover_image LIKE 'data:%'",
    ),
    pool.query(
      "SELECT id, user_id, cover_image FROM threads WHERE cover_image LIKE 'data:%'",
    ),
    pool.query(
      `SELECT id, user_id, synthesized_context
       FROM journal_entries
       WHERE EXISTS (
         SELECT 1
         FROM jsonb_array_elements(
           CASE
             WHEN jsonb_typeof(synthesized_context->'attachments') = 'array'
               THEN synthesized_context->'attachments'
             ELSE '[]'::jsonb
           END
         ) AS attachment(item)
         WHERE item->>'url' LIKE 'data:%'
       )`,
    ),
    pool.query(
      `SELECT COUNT(*)::int AS count
       FROM journal_entries
       WHERE EXISTS (
         SELECT 1
         FROM jsonb_array_elements(
           CASE
             WHEN jsonb_typeof(synthesized_context->'attachments') = 'array'
               THEN synthesized_context->'attachments'
             ELSE '[]'::jsonb
           END
         ) AS attachment(item)
         WHERE item->>'url' LIKE 'blob:%'
       )`,
    ),
  ]);
  const journalAttachments = journals.rows.flatMap((row) =>
    Array.isArray(row.synthesized_context?.attachments)
      ? row.synthesized_context.attachments
        .filter((attachment) =>
          typeof attachment?.url === "string" &&
          attachment.url.startsWith("data:")
        )
      : []
  );
  const total = users.rows.length + rooms.rows.length + threads.rows.length +
    journalAttachments.length;
  console.log(
    `${apply ? "Applying" : "Dry run"}: found ${total} data-URL media item(s) ` +
      `(${users.rows.length} avatars, ${rooms.rows.length} room covers, ` +
      `${threads.rows.length} thread covers, ${journalAttachments.length} journal attachments).`,
  );
  if (blobAttachments.rows[0]?.count) {
    console.warn(
      `${blobAttachments.rows[0].count} journal entry/entries contain browser-local blob URLs; their file bytes were not persisted and cannot be migrated by this script.`,
    );
  }

  await migrateField(users.rows, "avatar", "avatar_url", (row, reference) =>
    pool.query(
      "UPDATE users SET avatar_url = $1 WHERE id = $2 AND avatar_url = $3",
      [reference, row.id, row.avatar_url],
    )
  );
  await migrateField(rooms.rows, "room-cover", "cover_image", (row, reference) =>
    pool.query(
      "UPDATE rooms SET cover_image = $1 WHERE id = $2 AND cover_image = $3",
      [reference, row.id, row.cover_image],
    )
  );
  await migrateField(
    threads.rows,
    "thread-cover",
    "cover_image",
    (row, reference) =>
      pool.query(
        "UPDATE threads SET cover_image = $1 WHERE id = $2 AND cover_image = $3",
        [reference, row.id, row.cover_image],
      ),
  );

  for (const row of journals.rows) {
    const context = row.synthesized_context;
    if (!Array.isArray(context?.attachments)) continue;
    const changed = context.attachments.some((attachment) =>
      typeof attachment?.url === "string" && attachment.url.startsWith("data:")
    );
    if (!changed) continue;
    if (!apply) {
      skipped += context.attachments.filter((attachment) =>
        typeof attachment?.url === "string" && attachment.url.startsWith("data:")
      ).length;
      continue;
    }

    const uploadedPaths = [];
    const updatedContext = { ...context, attachments: [...context.attachments] };
    try {
      for (let index = 0; index < updatedContext.attachments.length; index += 1) {
        const attachment = updatedContext.attachments[index];
        if (
          typeof attachment?.url !== "string" ||
          !attachment.url.startsWith("data:")
        ) {
          continue;
        }
        const uploaded = await uploadDataUrl(
          attachment.url,
          row.user_id,
          "journal-attachment",
        );
        uploadedPaths.push(uploaded.path);
        updatedContext.attachments[index] = {
          ...attachment,
          url: uploaded.reference,
        };
      }

      const result = await pool.query(
        `UPDATE journal_entries
         SET synthesized_context = $1::jsonb
         WHERE id = $2 AND user_id = $3
           AND synthesized_context IS NOT DISTINCT FROM $4::jsonb`,
        [
          JSON.stringify(updatedContext),
          row.id,
          row.user_id,
          JSON.stringify(context),
        ],
      );
      if (result.rowCount !== 1) {
        await removeUploadedObjects(uploadedPaths);
        skipped += uploadedPaths.length;
        continue;
      }
      migrated += uploadedPaths.length;
    } catch (error) {
      await removeUploadedObjects(uploadedPaths);
      throw error;
    }
  }

  if (apply) {
    console.log(`Migrated ${migrated} media item(s); skipped ${skipped}.`);
  } else {
    console.log("No data was changed. Pass --apply to upload and update these records.");
  }
} finally {
  await pool.end();
}
