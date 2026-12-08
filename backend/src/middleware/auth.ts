import type { NextFunction, Request, Response } from 'express';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env.js';
import { UnauthorizedError } from '../utils/errors.js';

export interface AuthUser {
  id: string;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function signAccessToken(user: AuthUser): string {
  return jwt.sign(
    { sub: user.id, email: user.email, type: 'access' },
    env.jwtAccessSecret,
    { expiresIn: env.jwtAccessExpires as SignOptions['expiresIn'] },
  );
}

export function signRefreshToken(userId: string): string {
  return jwt.sign({ sub: userId, type: 'refresh' }, env.jwtRefreshSecret, {
    expiresIn: env.jwtRefreshExpires as SignOptions['expiresIn'],
  });
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedError('Missing bearer token');
    const payload = jwt.verify(header.slice(7), env.jwtAccessSecret) as jwt.JwtPayload;
    if (payload.type !== 'access' || typeof payload.sub !== 'string') {
      throw new UnauthorizedError('Invalid token type');
    }
    req.user = { id: payload.sub, email: String(payload.email ?? '') };
    next();
  } catch (error) {
    next(
      error instanceof UnauthorizedError
        ? error
        : new UnauthorizedError('Invalid or expired token'),
    );
  }
}
