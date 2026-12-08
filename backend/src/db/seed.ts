import { v4 as uuid } from 'uuid';
import { closeDb, getDb } from './client.js';
import { hashPassword } from '../utils/crypto.js';
import { logger } from '../utils/logger.js';

async function seed() {
  const db = await getDb();
  const existing = await db.queryOne('SELECT id FROM users WHERE email = ?', ['user@phonecloner.local']);
  if (existing) {
    logger.info('Seed skipped – demo user exists');
    await closeDb();
    return;
  }
  const now = new Date().toISOString();
  await db.execute(
    `INSERT INTO users (id, email, password_hash, full_name, is_active, email_verified, created_at, updated_at)
     VALUES (?, ?, ?, ?, 1, 1, ?, ?)`,
    [uuid(), 'user@phonecloner.local', await hashPassword('ChangeMe!User1'), 'Demo User', now, now],
  );
  logger.info('Seed complete: user@phonecloner.local / ChangeMe!User1');
  await closeDb();
}

seed().catch(async (err) => {
  logger.error('Seed failed', { err });
  await closeDb();
  process.exit(1);
});
