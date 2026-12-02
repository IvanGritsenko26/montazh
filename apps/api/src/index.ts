/** Точка входа сервера: миграция схемы и запуск HTTP на PORT. */
import { loadConfig } from './config.js';
import { createPgDb, migrate } from './db.js';
import { buildApp } from './server.js';

const cfg = loadConfig();
const db = await createPgDb(cfg.databaseUrl);
await migrate(db);
const app = await buildApp(db, cfg, { logger: true });
await app.listen({ port: cfg.port, host: '0.0.0.0' });

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, async () => {
    await app.close();
    await db.close();
    process.exit(0);
  });
}
