import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { createApp } from "./server.js";
import { MemoryStore, PostgresStore, SCHEMA_SQL } from "./store.js";
import { seedStore } from "./seed.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// main.ts runs from server/dist/src: public is server/public, evidence is the project-root evidence dir.
const evidenceDir = path.resolve(__dirname, "..", "..", "..", "evidence");
const publicDir = path.resolve(__dirname, "..", "..", "public");

async function main(): Promise<void> {
  let store;
  if (process.env.DATABASE_URL) {
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
    await pool.query(SCHEMA_SQL);
    store = new PostgresStore(pool);
  } else {
    store = new MemoryStore();
  }
  await seedStore(store);
  const app = createApp(store, { evidenceDir, publicDir });
  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, () => {
    console.log(
      `ShortForge listening on http://localhost:${port} (store: ${process.env.DATABASE_URL ? "postgres" : "memory"})`,
    );
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
