# Lattice

**Everyone is a universe.** A private, self-hosted, invite-only social space for
memories, letters and creative work, presented as a surreal world you move through.
No ads, no ranking, no like counts, no infinite scroll.

![Arrival](docs/screenshots/arrival.jpg)

| | |
|---|---|
| ![Crossroads](docs/screenshots/crossroads.jpg) | ![My World](docs/screenshots/my-world.jpg) |
| ![Gallery](docs/screenshots/gallery.jpg) | ![Letters](docs/screenshots/letters.jpg) |

## What works

| Place | What you can do |
|---|---|
| Crossroads | Chronological, finite feed of what was shared with you; order and origin filters; event ledger; every page you wrote under **My pages** |
| My World | A room you edit (add, drag, move, turn, resize, recolour, remove), six skies, optional upside-down twin; saved to your account |
| Constellations | Circles drawn from real memberships; single-use 72-hour invites; remove, leave, revoke |
| Museum | Dated memories on a river of time; filter by year, chapter, place; download your archive |
| Gallery | Your photographs and tastes hung in halls by discipline or chapter |
| Letters | Slower, sealed-envelope writing, optionally unopenable until a date |
| Unknown | Public discovery, deliberately **not built**; says why |

Everything is private until you choose a circle or specific people. Accounts,
permissions and photographs are enforced by the server and PostgreSQL row-level
security. **Messages are not end-to-end encrypted**: see
[the threat model](docs/THREAT_MODEL.md).

## Run it locally

Needs Node 20+ and PostgreSQL 16.

```bash
npm ci
createdb lattice
export DATABASE_URL=postgres://localhost/lattice   # a role allowed to create roles
npm run server          # API on :8787, applies migrations
npm run dev             # second terminal: http://localhost:5173
```

The first account created on an empty server is the founder. Every later account
needs an invite. **Register the founder right after deploying.**

Without a server, `npm run dev` opens a clearly labelled demo with sample data;
nothing is saved.

```bash
npm test                # authorization suite on a throwaway PostgreSQL cluster
npm run build && npm start   # production build served by the API server
```

## Self-host

```bash
cp .env.example .env    # set POSTGRES_PASSWORD and DOMAIN
docker compose up -d --build
```

Caddy terminates TLS. The compose stack has **not been run yet** (no Docker was
available when it was written), so treat the first start as a test.

Back up and restore:

```bash
docker compose exec -T postgres pg_dump -U postgres -Fc lattice > lattice.dump
docker compose exec -T postgres pg_restore -U postgres -d lattice --clean < lattice.dump
```

## More

[Architecture](docs/ARCHITECTURE.md) · [Threat model](docs/THREAT_MODEL.md) ·
[Design language](docs/DESIGN.md) · [THE LAB mapping](docs/LAB.md) ·
[Assets and licences](docs/ASSETS.md) · [Development ledger](docs/LEDGER.md)

MIT licensed. See [LICENSE](LICENSE).
