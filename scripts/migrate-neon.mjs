import postgres from "postgres";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is required. Set it to the PLUM TV Neon PostgreSQL connection string.");
  process.exit(1);
}
const ssl = process.env.DATABASE_SSL === "disable" ? false : "require";
const sql = postgres(url, { ssl, max: 1, prepare: false, connect_timeout: 15 });
const directory = fileURLToPath(new URL("../drizzle/migrations/", import.meta.url));
try {
  await sql`create table if not exists public.plum_schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
  const files = readdirSync(directory).filter((name) => /^00(?:0[2-9]|1[0-9])_.*\.sql$/.test(name)).sort();
  if (!files.length) throw new Error("No PLUM Neon migrations were found.");
  for (const name of files) {
    const done = await sql`select 1 from public.plum_schema_migrations where name = ${name} limit 1`;
    if (done.length) { console.log(`skip ${name}`); continue; }
    const contents = readFileSync(join(directory, name), "utf8");
    await sql.begin(async (tx) => {
      await tx.unsafe(contents);
      await tx`insert into public.plum_schema_migrations(name) values(${name})`;
    });
    console.log(`applied ${name}`);
  }
  console.log("PLUM Neon database migrations completed.");
} finally {
  await sql.end({ timeout: 5 });
}
