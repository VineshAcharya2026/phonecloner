#!/usr/bin/env python3
"""Generate Phone Cloner core source files (replaces CyberGuard modules)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def w(rel: str, content: str) -> None:
    path = ROOT / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content.lstrip("\n"), encoding="utf-8")
    print(f"wrote {rel}")


def main() -> None:
    w(
        "backend/src/middleware/auth.ts",
        r'''
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { UnauthorizedError } from '../utils/errors.js';

export interface AuthUser {
  id: string;
  email: string;
}

export interface AccessTokenPayload {
  sub: string;
  email: string;
  type: 'access';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      deviceId?: string;
      sessionId?: string;
      deviceRole?: 'source' | 'destination';
    }
  }
}

export function signAccessToken(user: AuthUser): string {
  const payload: AccessTokenPayload = { sub: user.id, email: user.email, type: 'access' };
  return jwt.sign(payload, env.jwtAccessSecret, { expiresIn: env.jwtAccessExpires } as jwt.SignOptions);
}

export function signRefreshToken(userId: string): string {
  return jwt.sign({ sub: userId, type: 'refresh' }, env.jwtRefreshSecret, {
    expiresIn: env.jwtRefreshExpires,
  } as jwt.SignOptions);
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedError('Missing bearer token');
    const decoded = jwt.verify(header.slice(7), env.jwtAccessSecret) as AccessTokenPayload;
    if (decoded.type !== 'access') throw new UnauthorizedError('Invalid token type');
    req.user = { id: decoded.sub, email: decoded.email };
    next();
  } catch (err) {
    next(err instanceof UnauthorizedError ? err : new UnauthorizedError('Invalid or expired token'));
  }
}
''',
    )

    w(
        "backend/src/middleware/deviceAuth.ts",
        r'''
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { UnauthorizedError } from '../utils/errors.js';

export interface DeviceTokenPayload {
  type: 'device';
  deviceId: string;
  userId: string;
  sessionId: string;
  role: 'source' | 'destination';
}

export function signDeviceToken(payload: Omit<DeviceTokenPayload, 'type'>): string {
  return jwt.sign({ ...payload, type: 'device' }, env.jwtAccessSecret, { expiresIn: '7d' });
}

export function requireDevice(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedError('Missing bearer token');
    const decoded = jwt.verify(header.slice(7), env.jwtAccessSecret) as DeviceTokenPayload;
    if (decoded.type !== 'device') throw new UnauthorizedError('Device token required');
    req.user = { id: decoded.userId, email: 'device@phonecloner.local' };
    req.deviceId = decoded.deviceId;
    req.sessionId = decoded.sessionId;
    req.deviceRole = decoded.role;
    next();
  } catch (err) {
    next(err instanceof UnauthorizedError ? err : new UnauthorizedError('Invalid device token'));
  }
}

export function requireUserOrDevice(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedError('Missing bearer token');
    const decoded = jwt.verify(header.slice(7), env.jwtAccessSecret) as {
      type?: string;
      sub?: string;
      email?: string;
      deviceId?: string;
      userId?: string;
      sessionId?: string;
      role?: 'source' | 'destination';
    };
    if (decoded.type === 'device' && decoded.deviceId && decoded.userId && decoded.sessionId && decoded.role) {
      req.user = { id: decoded.userId, email: 'device@phonecloner.local' };
      req.deviceId = decoded.deviceId;
      req.sessionId = decoded.sessionId;
      req.deviceRole = decoded.role;
      return next();
    }
    if (decoded.type === 'access' && decoded.sub) {
      req.user = { id: decoded.sub, email: decoded.email ?? '' };
      return next();
    }
    throw new UnauthorizedError('Invalid token');
  } catch (err) {
    next(err instanceof UnauthorizedError ? err : new UnauthorizedError('Invalid token'));
  }
}
''',
    )

    print("auth middleware done")


if __name__ == "__main__":
    main()
