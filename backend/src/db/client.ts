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
