import { config } from "dotenv";
import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import process from "node:process";
import { Pool } from "pg";

config({ path: ".env.local" });
config({ path: ".env" });

const connectionString = process.env.DIRECT_DATABASE_URL?.trim() ||
  process.env.DATABASE_URL?.trim();
if (!connectionString) {
  throw new Error(
    "DIRECT_DATABASE_URL or DATABASE_URL must be set before running migrations",
  );
}

const projectRoot = resolve(import.meta.dirname, "..");
const schemaPath = resolve(projectRoot, "database/schema.sql");
const schema = await readFile(schemaPath, "utf8");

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
const client = await pool.connect();

try {
  await client.query("BEGIN");
  await client.query(schema);
  await client.query("COMMIT");
  console.log("Muse Supabase schema and private Storage bucket are up to date.");
} catch (error) {
  try {
    await client.query("ROLLBACK");
  } catch (rollbackError) {
    console.error("Database migration rollback failed:", rollbackError);
  }
  console.error("Database schema migration failed:", error);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
