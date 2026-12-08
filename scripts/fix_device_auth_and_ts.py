from pathlib import Path

Path("backend/src/middleware/deviceAuth.ts").write_text(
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

export function verifyDeviceToken(token: string): DeviceTokenPayload {
  const decoded = jwt.verify(token, env.jwtAccessSecret) as Partial<DeviceTokenPayload>;
  if (
    decoded.type !== 'device' ||
    !decoded.deviceId ||
    !decoded.userId ||
    !decoded.sessionId ||
    !['source', 'destination'].includes(decoded.role ?? '')
  ) {
    throw new UnauthorizedError('Invalid device token');
  }
  return decoded as DeviceTokenPayload;
}

export function requireDeviceAuth(req: Request, _res: Response, next: NextFunction): void {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedError('Missing bearer token');
    const { type: _type, ...device } = verifyDeviceToken(header.slice(7));
    req.device = device;
    req.user = { id: device.userId, email: 'device@phonecloner.local' };
    req.deviceId = device.deviceId;
    req.sessionId = device.sessionId;
    req.deviceRole = device.role;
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
    if (decoded.type === 'device' && decoded.deviceId && decoded.userId && decoded.sessionId && decoded.role) {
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

# Fix confirmPairing TS cast
p = Path("backend/src/services/migrationService.ts")
text = p.read_text(encoding="utf-8")
text = text.replace(
    "...((session.permissionState.pairingConfirmations as Record<string, boolean> | undefined) ??\n        {}),",
    "...(((session.permissionState.pairingConfirmations as unknown as Record<string, boolean> | undefined) ??\n        {})),",
)
# Also ensure ALL_CATEGORIES exported (routes import it)
if "export const ALL_CATEGORIES" not in text and "export const CATEGORIES" in text:
    text = text.replace(
        "export const CATEGORIES = ALL_CATEGORIES;",
        "export const ALL_CATEGORIES: MigrationCategory[] = CATEGORIES;\nexport const CATEGORIES = ALL_CATEGORIES;",
    )
# Fix if CATEGORIES is the only export
if "export const ALL_CATEGORIES" not in text:
    text = text.replace(
        "export const CATEGORIES",
        "export const ALL_CATEGORIES = [\n  'contacts',\n  'photos',\n  'videos',\n  'documents',\n  'audio',\n  'sms',\n  'call_history',\n] as const;\nexport type MigrationCategory = (typeof ALL_CATEGORIES)[number];\nexport const CATEGORIES",
    )

p.write_text(text, encoding="utf-8")
print("fixed deviceAuth + migrationService cast")
