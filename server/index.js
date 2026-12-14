import { fileURLToPath } from "node:url";
import { createPool, migrate } from "./db.js";
import { createApp } from "./app.js";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Set DATABASE_URL (see .env.example).");
  process.exit(1);
}
const pool = createPool(url);
await migrate(pool);
const port = Number(process.env.PORT || 8787);
createApp({
  pool,
  distDir: fileURLToPath(new URL("../dist", import.meta.url)),
  secureCookies: process.env.SECURE_COOKIES === "true",
  trustProxy: process.env.TRUST_PROXY === "true",
}).listen(port, process.env.HOST || "127.0.0.1", () => console.log(`Lattice listening on :${port}`));
