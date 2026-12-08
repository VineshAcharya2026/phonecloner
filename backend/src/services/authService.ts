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
