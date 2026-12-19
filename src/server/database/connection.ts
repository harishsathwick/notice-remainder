import { executeNeonQuery } from "./neon";

// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace sql {
  export type ISqlType = any;
}

export const sql = {
  NVarChar: (_len?: number) => "NVarChar",
  VarChar: (_len?: number) => "VarChar",
  Int: "Int",
  BigInt: "BigInt",
  Bit: "Bit",
  DateTime2: "DateTime2",
  MAX: -1,
} as any;

export async function getPool(): Promise<any> {
  throw new Error("MSSQL is disabled. Use Neon PostgreSQL (executeNeonQuery) instead.");
}

export const getDbPool = getPool;

/**
 * Translates legacy @param / TOP N / SYSUTCDATETIME() queries to Neon PostgreSQL.
 */
export async function executeQuery<T = Record<string, any>>(
  queryText: string,
  params?: Record<string, { type: any; value: any }>
): Promise<T[]> {
  let pgQuery = queryText
    .replace(/SYSUTCDATETIME\(\)/gi, "NOW()")
    .replace(/GETUTCDATE\(\)/gi, "NOW()");

  // Convert SELECT TOP N ... -> SELECT ... LIMIT N
  const topMatch = pgQuery.match(/SELECT\s+TOP\s+(\d+)\s+/i);
  if (topMatch) {
    pgQuery = pgQuery.replace(/SELECT\s+TOP\s+\d+\s+/i, "SELECT ");
    if (!/\bLIMIT\b/i.test(pgQuery)) {
      pgQuery = `${pgQuery.trim().replace(/;$/, "")} LIMIT ${topMatch[1]}`;
    }
  }

  const values: any[] = [];
  if (params) {
    let idx = 1;
    for (const [key, param] of Object.entries(params)) {
      const regex = new RegExp(`@${key}\\b`, "g");
      if (regex.test(pgQuery)) {
        pgQuery = pgQuery.replace(regex, `$${idx}`);
        values.push(param?.value ?? null);
        idx++;
      }
    }
  }

  return executeNeonQuery<T>(pgQuery, values);
}

export async function closePool(): Promise<void> {
  // No-op
}
