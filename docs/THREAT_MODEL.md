# Threat model

One Lattice server serves one group. This says what is protected, and from whom.

## Enforced, with tests in `test/authorization.test.js`

- Private by default; circle and chosen-people sharing enforced by row-level security.
- Invite-only registration; invites are 256-bit, single-use, expire in 72 h, stored as hashes, revocable.
- Photographs are readable only through a post you can see; location and camera metadata stripped.
- Passwords hashed with scrypt; session tokens stored hashed; HttpOnly, SameSite=Strict cookie; server-side logout.
- Writes require a custom header (blocks cross-site form posts); strict same-origin CSP.
- Blocking hides both directions. Removing a member withdraws access.
- Account deletion and a complete export of what you authored.

## Who can still read your content

**The server operator, anyone with database or backup access, and anyone who
compromises the host.** Letters and journals are stored unencrypted. TLS protects
traffic only as far as Caddy.

## Other limits

- Revocation cannot recall screenshots, downloads or memories.
- People you share with can copy what they see.
- Rate limits are in memory and per address; they reset on restart.
- No password reset, email verification or second factor.
- Registering with an existing email returns a distinct error, so an invite holder could test whether an email has an account.
- Reports are visible to the reporter and circle owners. There is no moderation workflow.
- World layouts are not size-validated on the server beyond the request limit.
- Photographs uploaded but never attached to a post stay until the account is deleted.
- Deleted data persists in any backup made earlier.
- Development tooling (Vite/esbuild) has known advisories affecting the dev server only; `npm audit --omit=dev` reports none.
- No independent security review has been done.

## Before public discovery or minors

Moderation queue, community standards, age safeguards, impersonation reporting and
abuse limits are all missing. Discovery stays closed until they exist.
