import { neon } from "@neondatabase/serverless";
import { getServerConfig } from "../config";

let cachedSql: ReturnType<typeof neon> | null = null;

/**
 * Returns a Neon serverless SQL client configured from DATABASE_URL.
 */
export function getNeonSql() {
  if (cachedSql) return cachedSql;
  const { NEON_DB_STRING, DATABASE_URL } = getServerConfig();
  const connStr = NEON_DB_STRING || DATABASE_URL;
  if (!connStr) {
    throw new Error("NEON_DB_STRING (or DATABASE_URL) is not configured in .env.local");
  }
  cachedSql = neon(connStr);
  return cachedSql;
}

/**
 * Execute a parameterized SQL query against Neon PostgreSQL.
 */
export async function executeNeonQuery<T = Record<string, any>>(
  query: string,
  params: any[] = []
): Promise<T[]> {
  const sql = getNeonSql() as any;
  const rows = await sql.query(query, params);
  return (Array.isArray(rows) ? rows : rows?.rows || []) as T[];
}
