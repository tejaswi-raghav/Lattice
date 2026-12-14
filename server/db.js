import pg from "pg";
import { readdir, readFile } from "node:fs/promises";

pg.types.setTypeParser(1082, (v) => v); // keep `date` as YYYY-MM-DD, no timezone shifts

export function createPool(connectionString) {
  return new pg.Pool({ connectionString, max: 10 });
}

export async function migrate(pool) {
  const c = await pool.connect();
  try {
    await c.query("select pg_advisory_lock(727271)");
    await c.query("create table if not exists schema_migrations(name text primary key, at timestamptz default now())");
    const dir = new URL("../db/migrations/", import.meta.url);
    for (const name of (await readdir(dir)).filter((n) => n.endsWith(".sql")).sort()) {
      const done = await c.query("select 1 from schema_migrations where name=$1", [name]);
      if (done.rowCount) continue;
      await c.query("begin");
      try {
        await c.query(await readFile(new URL(name, dir), "utf8"));
        await c.query("insert into schema_migrations(name) values($1)", [name]);
        await c.query("commit");
      } catch (e) {
        await c.query("rollback");
        throw e;
      }
    }
  } finally {
    await c.query("select pg_advisory_unlock(727271)").catch(() => {});
    c.release();
  }
}

/** Run `fn` as an end user: PostgreSQL row-level security applies to every query. */
export async function asUser(pool, userId, fn) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query("select set_config('lattice.uid', $1, true)", [userId]);
    await c.query("set local role lattice_user");
    const out = await fn(c);
    await c.query("commit");
    return out;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
