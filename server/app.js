import http from "node:http";
import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { asUser } from "./db.js";
import { inspect } from "./images.js";

const scrypt = promisify(scryptCb);
const SESSION_DAYS = 30;
const UUID = "([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})";

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const sha = (s) => createHash("sha256").update(s).digest();

export async function hashPassword(pw) {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}
async function checkPassword(pw, stored) {
  const [, salt, key] = stored.split("$");
  const want = Buffer.from(key, "base64");
  const got = await scrypt(pw, Buffer.from(salt, "base64"), want.length, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return timingSafeEqual(want, got);
}

function limiter(max, windowMs) {
  const hits = new Map();
  return (key) => {
    const now = Date.now();
    if (hits.size > 10000) for (const [k, v] of hits) if (v.until < now) hits.delete(k);
    let h = hits.get(key);
    if (!h || h.until < now) hits.set(key, (h = { n: 0, until: now + windowMs }));
    if (++h.n > max) throw new HttpError(429, "Too many requests. Try again shortly.");
  };
}

async function readBody(req, max) {
  const chunks = [];
  let n = 0;
  for await (const c of req) {
    n += c.length;
    if (n > max) throw new HttpError(413, "Too large.");
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

// ---- validation -----------------------------------------------------------
function str(v, name, max, { min = 0 } = {}) {
  if (v === undefined || v === null) v = "";
  if (typeof v !== "string") throw new HttpError(400, `${name} must be text.`);
  const t = v.trim();
  if (t.length < min || t.length > max) throw new HttpError(400, `${name} must be ${min}–${max} characters.`);
  return t;
}
const oneOf = (v, list, name) => {
  if (!list.includes(v)) throw new HttpError(400, `Invalid ${name}.`);
  return v;
};
const uuidOrNull = (v, name) => {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string" || !new RegExp(`^${UUID}$`).test(v)) throw new HttpError(400, `Invalid ${name}.`);
  return v;
};
function dateOrNull(v, name) {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString(); // an existing value being kept by PATCH
  if (typeof v !== "string" || Number.isNaN(Date.parse(v))) throw new HttpError(400, `Invalid ${name}.`);
  return v;
}

function postFields(b) {
  const visibility = oneOf(b.visibility ?? "private", ["private", "circle", "people"], "visibility");
  const meta = b.meta && typeof b.meta === "object" && !Array.isArray(b.meta) ? b.meta : {};
  return {
    kind: oneOf(b.kind, ["photo", "note", "letter", "poll", "event", "taste"], "kind"),
    title: str(b.title, "Title", 160),
    body: str(b.body, "Text", 20000),
    media_id: uuidOrNull(b.media_id, "photo"),
    visibility,
    circle_id: visibility === "circle" ? uuidOrNull(b.circle_id, "circle") : null,
    provenance: oneOf(b.provenance ?? "undeclared", ["human", "ai_assisted", "ai_generated", "mixed", "undeclared"], "provenance"),
    memory_date: dateOrNull(b.memory_date, "date"),
    place: str(b.place, "Place", 120),
    chapter: str(b.chapter, "Chapter", 120),
    discipline: str(b.discipline, "Discipline", 40),
    opens_at: dateOrNull(b.opens_at, "opening time"),
    meta: JSON.stringify(meta),
  };
}

// ---- everything the signed-in person is allowed to see --------------------
async function loadState(db, me) {
  const q = async (sql, p) => (await db.query(sql, p)).rows;
  const profile = (await q("select user_id id, display_name name, bio, world from profiles where user_id=$1", [me]))[0];
  const circles = await q("select id, name from circles order by created_at");
  const members = await q(
    `select m.circle_id, m.user_id id, m.role, coalesce(p.display_name,'Someone you blocked') name
     from memberships m left join profiles p using (user_id) order by m.joined_at`);
  const posts = await q(
    `select p.*, coalesce(pr.display_name,'Unknown') author_name,
       (select coalesce(json_agg(user_id),'[]') from post_viewers v where v.post_id=p.id) viewers,
       (select coalesce(json_agg(json_build_object('id',r.id,'author_id',r.author_id,'name',coalesce(rp.display_name,'Unknown'),'body',r.body,'created_at',r.created_at) order by r.created_at),'[]')
          from responses r left join profiles rp on rp.user_id=r.author_id where r.post_id=p.id) responses,
       (select coalesce(json_agg(json_build_object('user_id',c.user_id,'choice',c.choice)),'[]') from choices c where c.post_id=p.id) choices,
       (select coalesce(json_agg(coalesce(ap.display_name,'Someone')),'[]') from appreciations a left join profiles ap on ap.user_id=a.user_id where a.post_id=p.id and p.author_id=$1) appreciated_by,
       exists(select 1 from appreciations a where a.post_id=p.id and a.user_id=$1) appreciated
     from posts p left join profiles pr on pr.user_id=p.author_id
     order by p.created_at desc limit 300`, [me]);
  const invites = await q(
    "select id, circle_id, expires_at, used_at, revoked_at from invites where used_at is null and revoked_at is null and expires_at > now() order by expires_at");
  const blocks = await q("select blocked id from blocks");
  const reports = await q("select id, post_id, reason, created_at from reports order by created_at desc limit 50");
  return {
    me: profile,
    circles: circles.map((c) => ({ ...c, members: members.filter((m) => m.circle_id === c.id) })),
    posts, invites, blocks: blocks.map((b) => b.id), reports,
  };
}

export function createApp({ pool, distDir, secureCookies = false, trustProxy = false }) {
  const authLimit = limiter(Number(process.env.AUTH_LIMIT || 20), 10 * 60_000);
  const apiLimit = limiter(Number(process.env.API_LIMIT || 600), 60_000);

  async function startSession(res, userId) {
    const token = randomBytes(32).toString("base64url");
    await pool.query(`insert into sessions(token_hash,user_id,expires_at) values($1,$2, now() + interval '${SESSION_DAYS} days')`, [sha(token), userId]);
    res.setHeader("Set-Cookie", cookie(token, SESSION_DAYS * 86400));
  }
  const cookie = (value, age) =>
    `lattice_session=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${secureCookies ? "; Secure" : ""}`;
  const tokenOf = (req) => /(?:^|;\s*)lattice_session=([\w-]+)/.exec(req.headers.cookie || "")?.[1];
  async function userOf(req) {
    const t = tokenOf(req);
    if (!t) return null;
    const r = await pool.query("select user_id from sessions where token_hash=$1 and expires_at>now()", [sha(t)]);
    return r.rows[0]?.user_id ?? null;
  }

  // ---- public routes ------------------------------------------------------
  async function register(req, res, body) {
    const email = str(body.email, "Email", 254, { min: 3 }).toLowerCase();
    if (!/^[^@\s]+@[^@\s]+$/.test(email)) throw new HttpError(400, "Enter a valid email.");
    if (typeof body.password !== "string" || body.password.length < 10 || body.password.length > 200)
      throw new HttpError(400, "Use a password of at least 10 characters.");
    const name = str(body.name, "Name", 60, { min: 1 });
    const hash = await hashPassword(body.password);
    const invite = typeof body.invite === "string" ? body.invite.trim() : "";
    const c = await pool.connect();
    let id;
    try {
      await c.query("begin");
      await c.query("select pg_advisory_xact_lock(727272)");
      const first = !(await c.query("select 1 from accounts limit 1")).rowCount;
      // Invite-only: after the founder, an account can only be created with a live invite.
      if (!first && !invite) throw new HttpError(403, "This Lattice is invite-only. Ask a member for an invite.");
      const made = await c.query("insert into accounts(email,password_hash) values($1,$2) on conflict do nothing returning id", [email, hash]);
      if (!made.rowCount) throw new HttpError(409, "That account cannot be created.");
      id = made.rows[0].id;
      await c.query("insert into profiles(user_id,display_name) values($1,$2)", [id, name]);
      if (invite) {
        await c.query("select set_config('lattice.uid',$1,true)", [id]);
        await c.query("select redeem_invite($1)", [sha(invite)]);
      }
      await c.query("commit");
    } catch (e) {
      await c.query("rollback").catch(() => {});
      throw e;
    } finally {
      c.release();
    }
    await startSession(res, id);
    return { ok: true };
  }

  const DUMMY = hashPassword("timing-equaliser");
  async function login(req, res, body) {
    const email = String(body.email || "").trim().toLowerCase();
    const row = (await pool.query("select id,password_hash from accounts where email=$1", [email])).rows[0];
    const ok = await checkPassword(String(body.password || "").slice(0, 200), row?.password_hash ?? (await DUMMY));
    if (!row || !ok) throw new HttpError(401, "Email or password is incorrect.");
    await startSession(res, row.id);
    return { ok: true };
  }

  // ---- signed-in routes ---------------------------------------------------
  const routes = [
    ["GET", "/api/state", (db, me) => loadState(db, me)],
    ["PUT", "/api/profile", async (db, me, _m, b) => {
      const world = b.world && typeof b.world === "object" ? JSON.stringify(b.world) : null;
      await db.query(
        "update profiles set display_name=coalesce($2,display_name), bio=coalesce($3,bio), world=coalesce($4::jsonb,world) where user_id=$1",
        [me, b.name === undefined ? null : str(b.name, "Name", 60, { min: 1 }), b.bio === undefined ? null : str(b.bio, "Bio", 500), world]);
    }],
    ["POST", "/api/circles", async (db, _me, _m, b) =>
      ({ id: (await db.query("select create_circle($1) id", [str(b.name, "Circle name", 64, { min: 1 })])).rows[0].id })],
    ["POST", `/api/circles/${UUID}/invites`, async (db, _me, [circle]) => {
      const token = randomBytes(32).toString("base64url"); // 256 bits; only the hash is stored
      await db.query("select create_invite($1,$2)", [circle, sha(token)]);
      return { token };
    }],
    ["DELETE", `/api/invites/${UUID}`, async (db, _me, [id]) =>
      must(await db.query("update invites set revoked_at=now() where id=$1", [id]))],
    ["POST", "/api/invites/redeem", async (db, _me, _m, b) =>
      ({ circle: (await db.query("select redeem_invite($1) id", [sha(str(b.token, "Invite", 200, { min: 1 }))])).rows[0].id })],
    ["DELETE", `/api/circles/${UUID}/members/${UUID}`, async (db, _me, [circle, user]) =>
      must(await db.query("delete from memberships where circle_id=$1 and user_id=$2", [circle, user]))],

    ["POST", "/api/posts", async (db, me, _m, b) => {
      const f = postFields(b);
      const keys = Object.keys(f);
      const r = await db.query(
        `insert into posts(author_id,${keys}) values($1,${keys.map((_, i) => `$${i + 2}`)}) returning id`,
        [me, ...Object.values(f)]);
      if (f.visibility === "people") await setViewers(db, r.rows[0].id, b.viewers);
      return { id: r.rows[0].id };
    }],
    ["PATCH", `/api/posts/${UUID}`, async (db, _me, [id], b) => {
      const cur = (await db.query("select * from posts where id=$1", [id])).rows[0];
      if (!cur) throw new HttpError(404, "Not found.");
      const f = postFields({ ...cur, ...b, kind: cur.kind });
      delete f.kind;
      const keys = Object.keys(f);
      must(await db.query(`update posts set ${keys.map((k, i) => `${k}=$${i + 2}`)} where id=$1`, [id, ...Object.values(f)]));
      if (b.visibility !== undefined || b.viewers !== undefined) {
        await db.query("delete from post_viewers where post_id=$1", [id]);
        if (f.visibility === "people") await setViewers(db, id, b.viewers);
      }
    }],
    ["DELETE", `/api/posts/${UUID}`, async (db, me, [id]) => {
      const gone = await db.query("delete from posts where id=$1 returning media_id", [id]);
      must(gone);
      // "Delete" includes the photograph, unless another of your posts still carries it.
      const media = gone.rows[0].media_id;
      if (media) await db.query(
        "delete from media where id=$1 and owner_id=$2 and not exists(select 1 from posts where media_id=$1)", [media, me]);
    }],
    ["POST", `/api/posts/${UUID}/responses`, async (db, me, [id], b) => {
      await db.query("insert into responses(post_id,author_id,body) values($1,$2,$3)", [id, me, str(b.body, "Response", 4000, { min: 1 })]);
    }],
    ["PUT", `/api/posts/${UUID}/appreciation`, async (db, me, [id], b) => {
      if (b.on) await db.query("insert into appreciations(post_id,user_id) values($1,$2) on conflict do nothing", [id, me]);
      else await db.query("delete from appreciations where post_id=$1 and user_id=$2", [id, me]);
    }],
    ["PUT", `/api/posts/${UUID}/choice`, async (db, me, [id], b) => {
      if (!Number.isInteger(b.choice) || b.choice < 0 || b.choice > 7)
        await db.query("delete from choices where post_id=$1 and user_id=$2", [id, me]);
      else await db.query("insert into choices(post_id,user_id,choice) values($1,$2,$3) on conflict (post_id,user_id) do update set choice=excluded.choice", [id, me, b.choice]);
    }],
    ["POST", `/api/posts/${UUID}/report`, async (db, me, [id], b) => {
      await db.query("insert into reports(reporter,post_id,reason) values($1,$2,$3)", [me, id, str(b.reason, "Reason", 1000, { min: 1 })]);
    }],
    ["PUT", `/api/blocks/${UUID}`, async (db, me, [id], b) => {
      if (b.on) await db.query("insert into blocks(blocker,blocked) values($1,$2) on conflict do nothing", [me, id]);
      else await db.query("delete from blocks where blocker=$1 and blocked=$2", [me, id]);
    }],
  ];
  const must = (r) => { if (!r.rowCount) throw new HttpError(404, "Not found."); };
  async function setViewers(db, post, viewers) {
    if (!Array.isArray(viewers) || viewers.length === 0 || viewers.length > 50) throw new HttpError(400, "Choose who can see this.");
    for (const v of viewers)
      await db.query("insert into post_viewers(post_id,user_id) values($1,$2) on conflict do nothing", [post, uuidOrNull(v, "person")]);
  }

  // ---- export and deletion ------------------------------------------------
  // Reads by explicit authorship rather than through the feed, so nothing you made is
  // left out: not older posts, not replies on posts you can no longer open.
  async function exportArchive(me) {
    const q = async (sql) => (await pool.query(sql, [me])).rows;
    return {
      format: "lattice-export/1",
      exported_at: new Date().toISOString(),
      note: "Your profile, everything you authored, and your own photographs. Other people's content is not included.",
      profile: (await q("select display_name name, bio, world from profiles where user_id=$1"))[0],
      circles: await q("select c.id, c.name from circles c join memberships m on m.circle_id=c.id where m.user_id=$1"),
      posts: await q(`select p.*, (select coalesce(json_agg(user_id),'[]') from post_viewers v where v.post_id=p.id) viewers
                      from posts p where p.author_id=$1 order by p.created_at`),
      responses: await q("select id, post_id, body, created_at from responses where author_id=$1 order by created_at"),
      media: await q("select id, mime, translate(encode(bytes,'base64'), E'\\n', '') base64, created_at from media where owner_id=$1"),
    };
  }

  const send = (res, status, data, headers = {}) => {
    const body = Buffer.isBuffer(data) ? data : JSON.stringify(data);
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers });
    res.end(body);
  };

  async function api(req, res, url) {
    // Behind our own reverse proxy the last X-Forwarded-For entry is the real client.
    // Never trust the header otherwise: anyone could set it to dodge the limits.
    const ip = (trustProxy && req.headers["x-forwarded-for"]?.split(",").pop().trim()) || req.socket.remoteAddress;
    apiLimit(ip);
    const method = req.method;
    // A custom header forces a CORS preflight, which we never approve: no cross-site writes.
    if (method !== "GET" && req.headers["x-lattice"] !== "1") throw new HttpError(403, "Missing request header.");
    const json = async () => {
      const raw = await readBody(req, 256 * 1024);
      if (!raw.length) return {};
      try {
        const v = JSON.parse(raw);
        if (v && typeof v === "object") return v;
      } catch { /* fall through */ }
      throw new HttpError(400, "Invalid JSON.");
    };

    if (url === "/api/health") return send(res, 200, { ok: true, service: "lattice" });
    if (url === "/api/auth/register" && method === "POST") { authLimit(ip); return send(res, 201, await register(req, res, await json())); }
    if (url === "/api/auth/login" && method === "POST") { authLimit(ip); return send(res, 200, await login(req, res, await json())); }

    const me = await userOf(req);
    if (!me) throw new HttpError(401, "Sign in first.");

    if (url === "/api/auth/logout" && method === "POST") {
      await pool.query("delete from sessions where token_hash=$1", [sha(tokenOf(req))]);
      res.setHeader("Set-Cookie", cookie("", 0));
      return send(res, 200, { ok: true });
    }
    if (url === "/api/auth/logout-all" && method === "POST") {
      await pool.query("delete from sessions where user_id=$1", [me]);
      res.setHeader("Set-Cookie", cookie("", 0));
      return send(res, 200, { ok: true });
    }
    if (url === "/api/media" && method === "POST") {
      const raw = await readBody(req, 8 * 1024 * 1024);
      let img;
      try { img = inspect(raw); } catch { img = null; }
      if (!img) throw new HttpError(415, "Only JPEG, PNG or WebP photographs.");
      const id = await asUser(pool, me, async (db) =>
        (await db.query("insert into media(owner_id,mime,bytes) values($1,$2,$3) returning id", [me, img.mime, img.clean])).rows[0].id);
      return send(res, 201, { id });
    }
    const m = new RegExp(`^/api/media/${UUID}$`).exec(url);
    if (m && method === "GET") {
      const row = await asUser(pool, me, async (db) => (await db.query("select mime,bytes from media where id=$1", [m[1]])).rows[0]);
      if (!row) throw new HttpError(404, "Not found.");
      // Never cached by shared caches; revoked access takes effect on the next request.
      return send(res, 200, row.bytes, { "Content-Type": row.mime, "Cache-Control": "private, no-store" });
    }
    if (url === "/api/export" && method === "GET") {
      const data = await exportArchive(me);
      return send(res, 200, data, { "Content-Disposition": 'attachment; filename="lattice-export.json"' });
    }
    if (url === "/api/account" && method === "DELETE") {
      const b = await json();
      const row = (await pool.query("select password_hash from accounts where id=$1", [me])).rows[0];
      authLimit(ip);
      if (!(await checkPassword(String(b.password || "").slice(0, 200), row.password_hash))) throw new HttpError(401, "Password is incorrect.");
      await pool.query("delete from accounts where id=$1", [me]);
      res.setHeader("Set-Cookie", cookie("", 0));
      return send(res, 200, { ok: true });
    }

    for (const [verb, pattern, handler] of routes) {
      const hit = verb === method && new RegExp(`^${pattern}$`).exec(url);
      if (!hit) continue;
      const body = method === "GET" ? {} : await json();
      const out = await asUser(pool, me, (db) => handler(db, me, hit.slice(1), body));
      return send(res, 200, out ?? { ok: true });
    }
    throw new HttpError(404, "Not found.");
  }

  // ---- static files -------------------------------------------------------
  const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".woff": "font/woff", ".svg": "image/svg+xml", ".json": "application/json" };
  async function statics(res, url) {
    if (!distDir) throw new HttpError(404, "Not found.");
    let file = path.join(distDir, path.normalize(url));
    if (!file.startsWith(distDir) || url === "/") file = path.join(distDir, "index.html");
    let data;
    try { data = await readFile(file); }
    catch { file = path.join(distDir, "index.html"); data = await readFile(file); }
    res.writeHead(200, {
      "Content-Type": TYPES[path.extname(file)] || "application/octet-stream",
      "Cache-Control": file.includes(`${path.sep}assets${path.sep}`) ? "public, max-age=31536000, immutable" : "no-cache",
    });
    res.end(data);
  }

  return http.createServer(async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    res.setHeader("Content-Security-Policy",
      "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    try {
      const url = new URL(req.url, "http://x").pathname;
      if (url.startsWith("/api/")) await api(req, res, url);
      else await statics(res, url);
    } catch (e) {
      // PostgreSQL: 42501 RLS/privilege, 23xxx constraint, 22xxx bad input, P0001 raised by our functions.
      const status = e.status ?? (e.code === "42501" ? 403 : e.code === "P0001" ? 400 : /^2[23]/.test(e.code ?? "") ? 400 : 500);
      const message = e.status ? e.message
        : e.code === "P0001" ? e.message
        : status === 403 ? "You do not have access to that."
        : status === 400 ? "That request is not valid."
        : "Something went wrong.";
      if (status === 500) console.error(e.code || "", e.message);
      if (!res.headersSent) send(res, status, { error: message });
      else res.end();
    }
  });
}
