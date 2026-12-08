#!/usr/bin/env python3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def w(rel: str, content: str) -> None:
    path = ROOT / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content.lstrip("\n"), encoding="utf-8")
    print("wrote", rel)


w(
    "backend/src/db/client.ts",
    r'''
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

export type SqlParams = Array<string | number | boolean | null | Date | Buffer>;

export interface DbClient {
  driver: 'mysql' | 'sqlite';
  query<T = Record<string, unknown>>(sql: string, params?: SqlParams): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: SqlParams): Promise<T | null>;
  execute(sql: string, params?: SqlParams): Promise<{ changes: number; lastId?: number | string }>;
  withTransaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

let singleton: DbClient | null = null;

function resolveSqlJsWasm(file: string): string {
  const candidates = [
    path.resolve(process.cwd(), 'node_modules/sql.js/dist', file),
    path.resolve(process.cwd(), '../node_modules/sql.js/dist', file),
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../node_modules/sql.js/dist', file),
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../node_modules/sql.js/dist', file),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`Unable to locate sql.js wasm file: ${file}`);
}

async function createMysqlClient(): Promise<DbClient> {
  const mysql = await import('mysql2/promise');
  const pool = mysql.createPool(env.mysqlUrl);
  const wrap = (conn: any): DbClient => ({
    driver: 'mysql',
    async query<T>(sql: string, params: SqlParams = []) {
      const [rows] = await conn.query(sql, params);
      return rows as T[];
    },
    async queryOne<T>(sql: string, params: SqlParams = []) {
      const rows = await this.query<T>(sql, params);
      return rows[0] ?? null;
    },
    async execute(sql: string, params: SqlParams = []) {
      const [result] = await conn.execute(sql, params);
      return { changes: result.affectedRows ?? 0, lastId: result.insertId };
    },
    async withTransaction<T>(fn: (tx: DbClient) => Promise<T>) {
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const out = await fn(wrap(connection));
        await connection.commit();
        return out;
      } catch (err) {
        await connection.rollback();
        throw err;
      } finally {
        connection.release();
      }
    },
    async close() {
      await pool.end();
    },
  });
  await pool.query('SELECT 1');
  logger.info('Connected to MySQL');
  return wrap(pool);
}

async function createSqliteClient(): Promise<DbClient> {
  const initSqlJs = (await import('sql.js')).default;
  const SQL = await initSqlJs({ locateFile: (file) => resolveSqlJsWasm(file) });
  fs.mkdirSync(path.dirname(env.sqlitePath), { recursive: true });
  const db = fs.existsSync(env.sqlitePath)
    ? new SQL.Database(fs.readFileSync(env.sqlitePath))
    : new SQL.Database();

  let txDepth = 0;
  const persist = () => {
    if (txDepth > 0) return;
    fs.writeFileSync(env.sqlitePath, Buffer.from(db.export()));
  };

  const client: DbClient = {
    driver: 'sqlite',
    async query<T>(sql: string, params: SqlParams = []) {
      const stmt = db.prepare(sql);
      if (params.length) stmt.bind(params as Array<string | number | null>);
      const rows: T[] = [];
      while (stmt.step()) rows.push(stmt.getAsObject() as T);
      stmt.free();
      return rows;
    },
    async queryOne<T>(sql: string, params: SqlParams = []) {
      const rows = await this.query<T>(sql, params);
      return rows[0] ?? null;
    },
    async execute(sql: string, params: SqlParams = []) {
      if (!params.length) db.run(sql);
      else db.run(sql, params as Array<string | number | null>);
      const changes = db.getRowsModified();
      persist();
      return { changes };
    },
    async withTransaction<T>(fn: (tx: DbClient) => Promise<T>) {
      db.run('BEGIN');
      txDepth += 1;
      try {
        const out = await fn(client);
        db.run('COMMIT');
        txDepth -= 1;
        persist();
        return out;
      } catch (err) {
        db.run('ROLLBACK');
        txDepth -= 1;
        persist();
        throw err;
      }
    },
    async close() {
      persist();
      db.close();
    },
  };
  logger.info(`Using sql.js SQLite at ${env.sqlitePath}`);
  return client;
}

export async function getDb(): Promise<DbClient> {
  if (singleton) return singleton;
  singleton = env.mysqlUrl ? await createMysqlClient() : await createSqliteClient();
  return singleton;
}

export async function closeDb(): Promise<void> {
  if (singleton) {
    await singleton.close();
    singleton = null;
  }
}
''',
)

w(
    "backend/src/services/auditService.ts",
    r'''
import { v4 as uuid } from 'uuid';
import type { Request } from 'express';
import { getDb } from '../db/client.js';

export async function writeAuditLog(opts: {
  actorUserId?: string | null;
  action: string;
  resourceType?: string;
  resourceId?: string;
  req?: Request;
  metadata?: Record<string, unknown>;
}) {
  const db = await getDb();
  await db.execute(
    `INSERT INTO audit_logs
     (id, actor_user_id, action, resource_type, resource_id, ip_address, user_agent, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      uuid(),
      opts.actorUserId ?? null,
      opts.action,
      opts.resourceType ?? null,
      opts.resourceId ?? null,
      opts.req?.ip ?? null,
      opts.req?.get('user-agent') ?? null,
      opts.metadata ? JSON.stringify(opts.metadata) : null,
      new Date().toISOString(),
    ],
  );
}
''',
)

w(
    "backend/src/services/authService.ts",
    r'''
import { v4 as uuid } from 'uuid';
import type { Request } from 'express';
import { getDb } from '../db/client.js';
import { hashPassword, randomToken, sha256, verifyPassword } from '../utils/crypto.js';
import { AppError, UnauthorizedError, ValidationError } from '../utils/errors.js';
import { signAccessToken, signRefreshToken, type AuthUser } from '../middleware/auth.js';
import { writeAuditLog } from './auditService.js';

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  is_active: number;
}

export async function registerUser(input: {
  email: string;
  password: string;
  fullName: string;
  req?: Request;
}) {
  const db = await getDb();
  const existing = await db.queryOne('SELECT id FROM users WHERE email = ?', [input.email.toLowerCase()]);
  if (existing) throw new ValidationError('Email already registered');

  const now = new Date().toISOString();
  const id = uuid();
  await db.execute(
    `INSERT INTO users (id, email, password_hash, full_name, is_active, email_verified, created_at, updated_at)
     VALUES (?, ?, ?, ?, 1, 0, ?, ?)`,
    [id, input.email.toLowerCase(), await hashPassword(input.password), input.fullName, now, now],
  );
  await writeAuditLog({ actorUserId: id, action: 'user.register', resourceType: 'user', resourceId: id, req: input.req });
  return loginWithPassword(input.email, input.password, input.req);
}

export async function loginWithPassword(email: string, password: string, req?: Request) {
  const db = await getDb();
  const user = await db.queryOne<UserRow>('SELECT * FROM users WHERE email = ?', [email.toLowerCase()]);
  if (!user || !user.is_active) throw new UnauthorizedError('Invalid credentials');
  if (!(await verifyPassword(user.password_hash, password))) throw new UnauthorizedError('Invalid credentials');

  const authUser: AuthUser = { id: user.id, email: user.email };
  const accessToken = signAccessToken(authUser);
  const refreshToken = signRefreshToken(user.id);
  await db.execute(
    `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, user_agent, ip_address, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      uuid(),
      user.id,
      sha256(refreshToken),
      new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      req?.get('user-agent') ?? null,
      req?.ip ?? null,
      new Date().toISOString(),
    ],
  );
  await db.execute('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?', [
    new Date().toISOString(),
    new Date().toISOString(),
    user.id,
  ]);
  await writeAuditLog({ actorUserId: user.id, action: 'auth.login', req });
  return {
    user: { id: user.id, email: user.email, fullName: user.full_name },
    accessToken,
    refreshToken,
  };
}

export async function refreshSession(refreshToken: string, req?: Request) {
  const db = await getDb();
  const row = await db.queryOne<{ id: string; user_id: string; expires_at: string; revoked_at: string | null }>(
    'SELECT * FROM refresh_tokens WHERE token_hash = ?',
    [sha256(refreshToken)],
  );
  if (!row || row.revoked_at || new Date(row.expires_at) < new Date()) throw new UnauthorizedError('Invalid refresh token');
  const user = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = ? AND is_active = 1', [row.user_id]);
  if (!user) throw new UnauthorizedError('User inactive');
  await db.execute('UPDATE refresh_tokens SET revoked_at = ? WHERE id = ?', [new Date().toISOString(), row.id]);
  const accessToken = signAccessToken({ id: user.id, email: user.email });
  const newRefresh = signRefreshToken(user.id);
  await db.execute(
    `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, user_agent, ip_address, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      uuid(),
      user.id,
      sha256(newRefresh),
      new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      req?.get('user-agent') ?? null,
      req?.ip ?? null,
      new Date().toISOString(),
    ],
  );
  return { accessToken, refreshToken: newRefresh };
}

export async function logout(refreshToken: string | undefined, userId: string, req?: Request) {
  const db = await getDb();
  if (refreshToken) {
    await db.execute('UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ? AND user_id = ?', [
      new Date().toISOString(),
      sha256(refreshToken),
      userId,
    ]);
  }
  await writeAuditLog({ actorUserId: userId, action: 'auth.logout', req });
}

export async function getProfile(userId: string) {
  const db = await getDb();
  const user = await db.queryOne<{
    id: string;
    email: string;
    full_name: string;
    last_login_at: string | null;
    created_at: string;
  }>('SELECT id, email, full_name, last_login_at, created_at FROM users WHERE id = ?', [userId]);
  if (!user) throw new AppError('User not found', 404);
  return {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    lastLoginAt: user.last_login_at,
    createdAt: user.created_at,
  };
}

export function generateCsrfToken(): string {
  return randomToken(24);
}
''',
)

print("core services written")
