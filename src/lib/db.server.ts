import postgres from "postgres";

let sql: ReturnType<typeof postgres> | undefined;

/** Neon PostgreSQL connection. This module is server-only; never import it from browser code. */
export function getDb() {
  const url = process.env["DATABASE_URL"];
  if (!url) throw new Error("DATABASE_URL is not configured for PLUM TV.");
  if (!sql) {
    sql = postgres(url, {
      max: 5,
      idle_timeout: 20,
      connect_timeout: 10,
      prepare: false,
      ssl: "require",
    });
  }
  return sql;
}

export async function closeDb() {
  if (!sql) return;
  const current = sql;
  sql = undefined;
  await current.end({ timeout: 5 });
}
