// End-to-end authorization tests: real HTTP server, real PostgreSQL, real RLS.
// TEST_DATABASE_URL must point at an EMPTY throwaway database (see scripts/test.sh).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createPool, migrate, asUser } from "../server/db.js";
import { createApp } from "../server/app.js";

process.env.AUTH_LIMIT = "1000";
process.env.API_LIMIT = "100000";

let pool, server, base;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpV3QAAAABJRU5ErkJggg==", "base64");

function client() {
  let cookie = "";
  const call = async (method, path, body, headers = {}) => {
    const raw = Buffer.isBuffer(body);
    const res = await fetch(base + path, {
      method,
      headers: { "x-lattice": "1", cookie, ...(body && !raw ? { "content-type": "application/json" } : {}), ...headers },
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const type = res.headers.get("content-type") || "";
    return { status: res.status, headers: res.headers, data: type.includes("json") ? await res.json() : Buffer.from(await res.arrayBuffer()) };
  };
  call.cookie = () => cookie;
  return call;
}
const ids = {};
const a = client(), b = client(), c = client(), anon = client();
const join = async (who, name, invite) => {
  const r = await who("POST", "/api/auth/register", { email: `${name}@example.test`, password: "correct horse battery", name, invite });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  ids[name] = (await who("GET", "/api/state")).data.me.id;
};
const inviteTo = async (owner, circle) => (await owner("POST", `/api/circles/${circle}/invites`, {})).data.token;
const post = async (who, body) => {
  const r = await who("POST", "/api/posts", { kind: "note", ...body });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return r.data.id;
};
const sees = async (who, id) => (await who("GET", "/api/state")).data.posts.some((p) => p.id === id);

before(async () => {
  pool = createPool(process.env.TEST_DATABASE_URL);
  await migrate(pool);
  server = createApp({ pool });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
  await join(a, "asha");
  ids.friends = (await a("POST", "/api/circles", { name: "Friends" })).data.id;
  await join(b, "bo", await inviteTo(a, ids.friends));
  // cleo gets in through her own circle, sharing none with bo
  ids.family = (await a("POST", "/api/circles", { name: "Family" })).data.id;
  await join(c, "cleo", await inviteTo(a, ids.family));
});
after(async () => { server.close(); await pool.end(); });

test("registration is invite-only after the founder", async () => {
  const r = await anon("POST", "/api/auth/register", { email: "eve@example.test", password: "correct horse battery", name: "eve" });
  assert.equal(r.status, 403);
});

test("signed-out requests get nothing", async () => {
  for (const path of ["/api/state", "/api/export", `/api/media/${ids.asha}`]) assert.equal((await anon("GET", path)).status, 401);
});

test("writes without the anti-CSRF header are refused", async () => {
  const res = await fetch(base + "/api/circles", { method: "POST", headers: { cookie: a.cookie() }, body: '{"name":"x"}' });
  assert.equal(res.status, 403);
});

test("invites are single-use, expiring and revocable; only the hash is stored", async () => {
  const used = await inviteTo(a, ids.friends);
  assert.equal((await c("POST", "/api/invites/redeem", { token: used })).status, 200);
  await a("DELETE", `/api/circles/${ids.friends}/members/${ids.cleo}`);
  assert.equal((await c("POST", "/api/invites/redeem", { token: used })).status, 400, "reuse");

  const stale = await inviteTo(a, ids.friends);
  await pool.query("update invites set expires_at = now() - interval '1 second' where used_at is null and revoked_at is null");
  assert.equal((await c("POST", "/api/invites/redeem", { token: stale })).status, 400, "expired");

  const dropped = await inviteTo(a, ids.friends);
  const pending = (await a("GET", "/api/state")).data.invites;
  assert.equal((await a("DELETE", `/api/invites/${pending.at(-1).id}`)).status, 200);
  assert.equal((await c("POST", "/api/invites/redeem", { token: dropped })).status, 400, "revoked");

  const rows = (await pool.query("select encode(token_hash,'hex') h from invites")).rows;
  assert.ok(rows.every((r) => !r.h.includes(Buffer.from(used).toString("hex"))));
});

test("concurrent redemption admits exactly one person", async () => {
  const circle = (await a("POST", "/api/circles", { name: "Race" })).data.id;
  const token = await inviteTo(a, circle);
  const [x, y] = await Promise.all([b("POST", "/api/invites/redeem", { token }), c("POST", "/api/invites/redeem", { token })]);
  assert.deepEqual([x.status, y.status].sort(), [200, 400]);
});

test("only an owner can invite", async () => {
  assert.equal((await b("POST", `/api/circles/${ids.friends}/invites`, {})).status, 400);
});

test("private is the default and stays private", async () => {
  const id = await post(a, { body: "journal" });
  assert.equal(await sees(a, id), true);
  assert.equal(await sees(b, id), false);
  assert.equal((await b("POST", `/api/posts/${id}/responses`, { body: "hi" })).status, 403);
  assert.equal((await b("PATCH", `/api/posts/${id}`, { visibility: "private" })).status, 404);
  assert.equal((await b("DELETE", `/api/posts/${id}`)).status, 404);
});

test("circle posts are invisible to other circles", async () => {
  const id = await post(a, { visibility: "circle", circle_id: ids.friends, body: "for friends" });
  assert.equal(await sees(b, id), true);
  assert.equal(await sees(c, id), false);
  assert.equal((await c("POST", `/api/posts/${id}/responses`, { body: "x" })).status, 403);
  assert.equal((await c("PUT", `/api/posts/${id}/appreciation`, { on: true })).status, 403);
  assert.equal((await c("PUT", `/api/posts/${id}/choice`, { choice: 0 })).status, 403);
});

test("nobody can post into a circle they are not in", async () => {
  const r = await c("POST", "/api/posts", { kind: "note", visibility: "circle", circle_id: ids.friends });
  assert.equal(r.status, 403);
});

test("selective sharing reaches only the chosen people, and only people you share a circle with", async () => {
  const id = await post(a, { visibility: "people", viewers: [ids.cleo], kind: "letter" });
  assert.equal(await sees(c, id), true);
  assert.equal(await sees(b, id), false);
  const r = await b("POST", "/api/posts", { kind: "note", visibility: "people", viewers: [ids.cleo] });
  assert.equal(r.status, 403);
});

test("time capsules stay sealed until their date", async () => {
  const id = await post(a, { visibility: "circle", circle_id: ids.friends, opens_at: new Date(Date.now() + 86400000).toISOString() });
  assert.equal(await sees(a, id), true);
  assert.equal(await sees(b, id), false);
});

test("photographs follow the post that carries them", async () => {
  const up = await a("POST", "/api/media", PNG, { "content-type": "image/png" });
  assert.equal(up.status, 201);
  const url = `/api/media/${up.data.id}`;
  assert.equal((await b("GET", url)).status, 404, "unattached photo is owner-only");
  assert.equal((await b("POST", "/api/posts", { kind: "photo", media_id: up.data.id })).status, 403, "cannot attach another's photo");
  const id = await post(a, { kind: "photo", media_id: up.data.id, visibility: "circle", circle_id: ids.friends });
  assert.equal((await b("GET", url)).status, 200);
  assert.equal((await c("GET", url)).status, 404);
  assert.equal((await a("PATCH", `/api/posts/${id}`, { visibility: "private" })).status, 200);
  assert.equal((await b("GET", url)).status, 404, "revoked");
});

test("uploads must really be images, and metadata is stripped", async () => {
  assert.equal((await a("POST", "/api/media", Buffer.from("<svg onload=alert(1)>"), { "content-type": "image/png" })).status, 415);
  const exif = Buffer.from("GPS:25.2048N");
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, exif.length + 2]), exif, Buffer.from([0xff, 0xda, 0, 2, 0xff, 0xd9])]);
  const up = await a("POST", "/api/media", jpeg);
  const got = await a("GET", `/api/media/${up.data.id}`);
  assert.equal(got.data.includes("GPS:"), false);
});

test("blocking hides both directions", async () => {
  const id = await post(b, { visibility: "circle", circle_id: ids.friends, body: "from bo" });
  assert.equal(await sees(a, id), true);
  await a("PUT", `/api/blocks/${ids.bo}`, { on: true });
  assert.equal(await sees(a, id), false);
  const mine = await post(a, { visibility: "circle", circle_id: ids.friends });
  assert.equal(await sees(b, mine), false);
  await a("PUT", `/api/blocks/${ids.bo}`, { on: false });
  assert.equal(await sees(b, mine), true);
});

test("appreciation is visible to the author only, with no public count", async () => {
  const id = await post(a, { visibility: "circle", circle_id: ids.friends });
  await b("PUT", `/api/posts/${id}/appreciation`, { on: true });
  const forAuthor = (await a("GET", "/api/state")).data.posts.find((p) => p.id === id);
  const forReader = (await b("GET", "/api/state")).data.posts.find((p) => p.id === id);
  assert.deepEqual(forAuthor.appreciated_by, ["bo"]);
  assert.deepEqual(forReader.appreciated_by, []);
});

test("the database itself enforces access, without the API", async () => {
  const id = await post(a, { body: "sql-level secret" });
  const rows = await asUser(pool, ids.bo, async (db) => (await db.query("select * from posts where id=$1", [id])).rows);
  assert.equal(rows.length, 0);
  for (const table of ["accounts", "sessions"])
    await assert.rejects(asUser(pool, ids.bo, (db) => db.query(`select * from ${table}`)), /permission denied/);
  await assert.rejects(asUser(pool, ids.bo, (db) => db.query("insert into memberships values($1,$2)", [ids.family, ids.bo])), /permission denied/);
});

test("removing a member withdraws access and their shares", async () => {
  const theirs = await post(b, { visibility: "circle", circle_id: ids.friends, body: "leaving soon" });
  const ours = await post(a, { visibility: "circle", circle_id: ids.friends });
  assert.equal((await a("DELETE", `/api/circles/${ids.friends}/members/${ids.bo}`)).status, 200);
  assert.equal(await sees(b, ours), false);
  assert.equal(await sees(a, theirs), false);
  assert.equal(await sees(b, theirs), true, "the author keeps their own memory");
});

test("export contains only your own material", async () => {
  const data = (await c("GET", "/api/export")).data;
  assert.equal(data.format, "lattice-export/1");
  assert.ok(data.posts.every((p) => p.author_id === ids.cleo));
});

test("export is complete: nothing is capped, and your replies are included", async () => {
  await pool.query("insert into posts(author_id,kind,title) select $1,'note','bulk' from generate_series(1,320)", [ids.cleo]);
  const theirs = await post(a, { title: "for family", visibility: "circle", circle_id: ids.family });
  assert.equal((await c("POST", `/api/posts/${theirs}/responses`, { body: "my own words" })).status, 200);
  const out = (await c("GET", "/api/export")).data;
  assert.ok(out.posts.filter((p) => p.title === "bulk").length === 320);
  assert.ok(out.posts.every((p) => p.author_id === ids.cleo));
  assert.ok(out.responses.some((r) => r.body === "my own words"));
  await pool.query("delete from posts where title='bulk'");
});

test("forwarded addresses count only behind a trusted proxy", async () => {
  process.env.AUTH_LIMIT = "2";
  for (const [trustProxy, expected] of [[false, 429], [true, 401]]) {
    const s = createApp({ pool, trustProxy });
    await new Promise((r) => s.listen(0, "127.0.0.1", r));
    let status;
    for (let n = 1; n <= 3; n++)
      status = (await fetch(`http://127.0.0.1:${s.address().port}/api/auth/login`, {
        method: "POST", headers: { "x-lattice": "1", "x-forwarded-for": `10.0.0.${n}`, "content-type": "application/json" },
        body: JSON.stringify({ email: "nobody@example.test", password: "wrong" }),
      })).status;
    s.close();
    assert.equal(status, expected);
  }
  process.env.AUTH_LIMIT = "1000";
});

test("an author can withdraw a share, including a sealed one", async () => {
  const later = new Date(Date.now() + 86400000).toISOString();
  const id = await post(a, { title: "sealed share", visibility: "circle", circle_id: ids.family, opens_at: later });
  const open = await post(a, { title: "open share", visibility: "circle", circle_id: ids.family });
  assert.ok(await sees(c, open));
  for (const p of [id, open]) assert.equal((await a("PATCH", `/api/posts/${p}`, { visibility: "private" })).status, 200);
  assert.ok(!(await sees(c, open)));
  assert.ok(await sees(a, id));
  assert.equal((await c("PATCH", `/api/posts/${open}`, { visibility: "private" })).status, 404);
});

test("deleting a post removes its photograph once nothing else uses it", async () => {
  const media = (await c("POST", "/api/media", PNG, { "content-type": "image/png" })).data.id;
  const one = await post(c, { kind: "photo", media_id: media });
  const two = await post(c, { kind: "photo", media_id: media });
  const stored = async () => (await pool.query("select 1 from media where id=$1", [media])).rowCount;
  assert.equal((await c("DELETE", `/api/posts/${one}`, {})).status, 200);
  assert.equal(await stored(), 1);
  assert.equal((await c("DELETE", `/api/posts/${two}`, {})).status, 200);
  assert.equal(await stored(), 0);
});

test("logout ends the session server-side", async () => {
  const d = client();
  await d("POST", "/api/auth/login", { email: "cleo@example.test", password: "correct horse battery" });
  const stolen = d.cookie();
  await d("POST", "/api/auth/logout", {});
  const res = await fetch(base + "/api/state", { headers: { cookie: stolen } });
  assert.equal(res.status, 401);
});

test("account deletion removes the person and their data, and hands on ownership", async () => {
  await join(b, "drew", await inviteTo(a, ids.friends));
  assert.equal((await a("DELETE", "/api/account", { password: "wrong password!" })).status, 401);
  assert.equal((await a("DELETE", "/api/account", { password: "correct horse battery" })).status, 200);
  const left = await pool.query("select (select count(*) from posts where author_id=$1)::int p, (select count(*) from media where owner_id=$1)::int m", [ids.asha]);
  assert.deepEqual(left.rows[0], { p: 0, m: 0 });
  const friends = (await b("GET", "/api/state")).data.circles.find((x) => x.id === ids.friends);
  assert.equal(friends.members[0].role, "owner");
});
