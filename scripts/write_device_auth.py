from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
(ROOT / "backend/src/middleware/deviceAuth.ts").write_text(
    """import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { UnauthorizedError } from '../utils/errors.js';

export type DeviceRole = 'source' | 'destination';

export interface DeviceTokenPayload {
  type: 'device';
  deviceId: string;
  userId: string;
  sessionId: string;
  role: DeviceRole;
}

declare global {
  namespace Express {
    interface Request {
      device?: Omit<DeviceTokenPayload, 'type'>;
      deviceId?: string;
      sessionId?: string;
      deviceRole?: DeviceRole;
    }
  }
}

export function signDeviceToken(payload: Omit<DeviceTokenPayload, 'type'>): string {
  return jwt.sign({ ...payload, type: 'device' }, env.jwtAccessSecret, { expiresIn: '7d' });
}

export function requireDeviceAuth(req: Request, _res: Response, next: NextFunction): void {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedError('Missing bearer token');
    const decoded = jwt.verify(header.slice(7), env.jwtAccessSecret) as DeviceTokenPayload;
    if (decoded.type !== 'device') throw new UnauthorizedError('Device token required');
    req.device = {
      deviceId: decoded.deviceId,
      userId: decoded.userId,
      sessionId: decoded.sessionId,
      role: decoded.role,
    };
    req.user = { id: decoded.userId, email: 'device@phonecloner.local' };
    req.deviceId = decoded.deviceId;
    req.sessionId = decoded.sessionId;
    req.deviceRole = decoded.role;
    next();
  } catch (error) {
    next(error instanceof UnauthorizedError ? error : new UnauthorizedError('Invalid device token'));
  }
}

export const requireDevice = requireDeviceAuth;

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
      role?: DeviceRole;
    };
    if (
      decoded.type === 'device' &&
      decoded.deviceId &&
      decoded.userId &&
      decoded.sessionId &&
      decoded.role
    ) {
      req.user = { id: decoded.userId, email: 'device@phonecloner.local' };
      req.device = {
        deviceId: decoded.deviceId,
        userId: decoded.userId,
        sessionId: decoded.sessionId,
        role: decoded.role,
      };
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
""",
    encoding="utf-8",
)
print("ok")
