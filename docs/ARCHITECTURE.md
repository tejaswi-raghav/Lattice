# Architecture

```
browser (React 18 + three.js)
   │  same origin, cookie session
   ▼
server/ (Node http + pg)  ──►  PostgreSQL 16 with row-level security
```

| Path | Role |
|---|---|
| `src/universe/` | One WebGL renderer; `places.js` builds each environment, `engine.js` flies between them and applies the film pass |
| `src/ui/` | The readable layer: every place works from this panel without 3D |
| `src/data/` | `api.js` (real server) and `demo.js` (in-memory sample) share one interface |
| `server/` | API, image metadata stripping, migrations runner |
| `db/migrations/` | Schema, row-level security policies, permission functions |
| `test/` | End-to-end authorization tests over real HTTP and PostgreSQL |

## Decisions

- **One small server replaces the GoTrue / PostgREST / Storage scaffold.** The
  scaffold had no schema and was not connected to the UI. One process is easier to
  audit and test. It is reversible: the schema and policies are plain SQL.
- **Permissions live in the database.** Each signed-in request runs as
  `lattice_user` with `lattice.uid` set. Registration, login, sessions, export and
  account deletion use the owning role and filter by user explicitly.
- **Photographs are stored in PostgreSQL** (8 MB limit), so one backup covers all.
  Move to object storage if the database grows large.
- **Worlds are data, never code.** `src/data/world.js` allow-lists and clamps every
  field.
- **One canvas, one place at a time.** Places are disposed on leaving. Slow devices
  get a lower render resolution; hidden tabs stop rendering.

## Measurements

Headless Chromium, software rendering, 1440×900. Frame rates from this setup mean
nothing for real devices and have not been measured.

| Item | Value |
|---|---|
| JavaScript | 820 kB (227 kB gzip), of which three.js is the bulk; not code-split |
| CSS / fonts fetched on first load | 25 kB / 115 kB |
| Draw calls per frame | 14 (Unknown) to 333 (Gallery) |
| Triangles per frame | 14k to 65k |
| Live textures and buffers over 4 laps of all places | flat (no leak seen) |

## Not built

End-to-end or post-quantum encryption, homomorphic search, Gaussian splats, depth
estimation, WebXR, voice, live presence, realtime chat, notifications, Google
sign-in, password reset, email verification, public discovery, moderation queue,
shared or visitable worlds, payments.
