import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { closeDb, getDb } from './client.js';
import { logger } from '../utils/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function migrate() {
  const db = await getDb();
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  const statements = sql
    .split(/;\s*\n/)
    .map((s) =>
      s
        .split('\n')
        .filter((line) => !line.trim().startsWith('--'))
        .join('\n')
        .trim(),
    )
    .filter((s) => s.length > 0);

  for (const statement of statements) {
    await db.execute(statement);
  }

  await db.execute(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    )
  `);
  const existing = await db.queryOne('SELECT id FROM schema_migrations WHERE id = ?', ['001_phonecloner']);
  if (!existing) {
    await db.execute('INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)', [
      '001_phonecloner',
      new Date().toISOString(),
    ]);
  }
  logger.info('Migrations applied successfully');
  await closeDb();
}

migrate().catch(async (err) => {
  logger.error('Migration failed', { message: err instanceof Error ? err.message : String(err) });
  await closeDb();
  process.exit(1);
});
