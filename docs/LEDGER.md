# Development ledger

## 2026-12-14: surreal universe milestone (branch `surreal-universe`)

**Start.** A single-file UI prototype with mocked data, claiming post-quantum
encryption, homomorphic filtering, forensic watermarking and 3DGS that did not exist.

**Done.** New server, schema and row-level security; 3D universe with arrival and
seven places; rewritten UI; demo mode; authorization tests; docs.

**Removed on purpose.** The false security claims; mocked lobby, chat, Google
sign-in and join preview; autoplaying stories; upvoting.

**Not carried over yet.** Pinned media board, event reminders and countdowns, the
seven old vibe presets (replaced by six skies), 360° canvas upload, ambient edge
glow.

**Verified.** Authorization suite; a two-person browser flow against the real
server; demo at phone, tablet and desktop widths; motion, interrupted travel,
reduced motion, missing WebGL. **Not verified:** Docker stack, real GPUs and
phones, Safari and Firefox, screen readers, contrast ratios, load, backup restore.

## Continuation plan, in order

1. Run the compose stack on a real host; rehearse backup and restore.
2. Try it with three or four real people for a week before adding features.
3. Password reset (operator-issued link) and storage quotas.
4. Test on real phones; code-split three.js; screen-reader and contrast pass.
5. Shared albums and a pinned board; dated events with countdowns.
6. Lighting and material controls in the room; visitable worlds for circle members.
7. Replace hero assets with licensed photographic cut-outs.
8. Encryption for letters using a reviewed protocol, designed with key recovery first.

## Deployment note

The repository is linked to a Vercel project that deploys `main` to production and
other branches to protected previews. `vercel.json` builds the static app with the
same security headers as `server/`. Vercel does not run `server/`, so a Vercel
deployment is always the unsaved demo. Real accounts need a host running the server
and PostgreSQL. To undo a release, promote the previous deployment in Vercel.
