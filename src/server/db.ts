import "dotenv/config";
import {
  Pool,
  type PoolClient,
  type QueryResult,
  type QueryResultRow,
} from "pg";
import { existsSync, readFileSync } from "node:fs";
import process from "node:process";

let pool: Pool | undefined;

function getPoolOptions(
  connectionString: string,
): ConstructorParameters<typeof Pool>[0] {
  const url = new URL(connectionString);
  if (
    !url.hostname.endsWith(".supabase.com") &&
    !url.hostname.endsWith(".supabase.co")
  ) {
    return { connectionString, max: 3 };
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
    max: 3,
  };
}

function getPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL must be set to access the Muse database");
  }

  pool ??= new Pool(getPoolOptions(connectionString));
  return pool;
}

export async function queryDB<T extends QueryResultRow = QueryResultRow>(
  query: string,
  ...values: unknown[]
): Promise<T[]> {
  const result = await getPool().query<T>(query, values);
  return result.rows;
}

export async function executeDB(
  query: string,
  ...values: unknown[]
): Promise<QueryResult> {
  return await getPool().query(query, values);
}

export async function withTransaction<T>(
  operation: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await operation(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Database transaction rollback failed:", rollbackError);
    }
    throw error;
  } finally {
    client.release();
  }
}
