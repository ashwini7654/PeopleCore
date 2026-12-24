import { Pool } from "pg";
import { logger } from "./logger";

let pool: Pool | null = null;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

export function getPool(): Pool | null {
  if (!isDatabaseConfigured()) {
    return null;
  }
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 3_000,
    });
    pool.on("error", (err) => {
      logger.error("pg_pool_error", { message: err.message });
    });
  }
  return pool;
}

export async function checkDatabaseHealth(): Promise<{
  connected: boolean;
  mode: "postgresql" | "in-memory-fallback";
}> {
  const activePool = getPool();
  if (!activePool) {
    return { connected: false, mode: "in-memory-fallback" };
  }
  try {
    await activePool.query("SELECT 1");
    return { connected: true, mode: "postgresql" };
  } catch {
    return { connected: false, mode: "in-memory-fallback" };
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
