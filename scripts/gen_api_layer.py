#!/usr/bin/env python3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def w(rel: str, content: str) -> None:
    path = ROOT / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content.lstrip("\n"), encoding="utf-8")
    print("wrote", rel)


w(
    "backend/src/ws/hub.ts",
    r'''
import type { Server as HttpServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

type ClientMeta = {
  userId?: string;
  sessionId?: string;
  deviceId?: string;
  role?: string;
};

const rooms = new Map<string, Set<WebSocket>>();
const meta = new WeakMap<WebSocket, ClientMeta>();

export function broadcastSession(sessionId: string, payload: Record<string, unknown>) {
  const set = rooms.get(sessionId);
  if (!set) return;
  const msg = JSON.stringify({ sessionId, ...payload, at: new Date().toISOString() });
  for (const ws of set) {
    if (ws.readyState === WebSocket.OPEN) ws.send(msg);
  }
}

function joinRoom(sessionId: string, ws: WebSocket) {
  if (!rooms.has(sessionId)) rooms.set(sessionId, new Set());
  rooms.get(sessionId)!.add(ws);
}

function leaveRooms(ws: WebSocket) {
  for (const [sessionId, set] of rooms) {
    if (set.delete(ws) && set.size === 0) rooms.delete(sessionId);
  }
}

export function attachWebSocket(server: HttpServer) {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    try {
      const url = new URL(req.url ?? '', 'http://localhost');
      const token = url.searchParams.get('token');
      if (!token) {
        ws.close(4401, 'token required');
        return;
      }
      const decoded = jwt.verify(token, env.jwtAccessSecret) as {
        type?: string;
        sub?: string;
        userId?: string;
        sessionId?: string;
        deviceId?: string;
        role?: string;
      };
      const userId = decoded.type === 'device' ? decoded.userId : decoded.sub;
      const sessionId = url.searchParams.get('sessionId') ?? decoded.sessionId;
      if (!userId || !sessionId) {
        ws.close(4401, 'invalid token/session');
        return;
      }
      meta.set(ws, {
        userId,
        sessionId,
        deviceId: decoded.deviceId,
        role: decoded.role,
      });
      joinRoom(sessionId, ws);
      ws.send(JSON.stringify({ type: 'ws_connected', sessionId }));
    } catch (err) {
      logger.warn('WS auth failed', { err: err instanceof Error ? err.message : String(err) });
      ws.close(4401, 'unauthorized');
      return;
    }

    ws.on('message', (raw) => {
      const m = meta.get(ws);
      if (!m?.sessionId) return;
      let data: any;
      try {
        data = JSON.parse(String(raw));
      } catch {
        return;
      }
      // WebRTC signaling relay within the session room
      if (['signal_offer', 'signal_answer', 'signal_ice', 'transfer_control'].includes(data.type)) {
        broadcastSession(m.sessionId, {
          ...data,
          fromDeviceId: m.deviceId,
          fromRole: m.role,
        });
      }
    });

    ws.on('close', () => leaveRooms(ws));
  });

  logger.info('WebSocket hub attached at /ws');
  return wss;
}
''',
)

w(
    "backend/src/controllers/authController.ts",
    r'''
import type { Request, Response, NextFunction } from 'express';
import * as authService from '../services/authService.js';

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await authService.registerUser({ ...req.body, req }));
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, password } = req.body;
    res.json(await authService.loginWithPassword(email, password, req));
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await authService.refreshSession(req.body.refreshToken, req));
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    await authService.logout(req.body.refreshToken, req.user!.id, req);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function me(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await authService.getProfile(req.user!.id));
  } catch (err) {
    next(err);
  }
}
''',
)

w(
    "backend/src/controllers/migrationController.ts",
    r'''
import type { Request, Response, NextFunction } from 'express';
import * as migrationService from '../services/migrationService.js';
import { param } from '../utils/params.js';

export async function createSession(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await migrationService.createSession(req.user!.id, req));
  } catch (err) {
    next(err);
  }
}

export async function listSessions(req: Request, res: Response, next: NextFunction) {
  try {
    res.json({ sessions: await migrationService.listSessions(req.user!.id) });
  } catch (err) {
    next(err);
  }
}

export async function getSession(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await migrationService.getSession(req.user!.id, param(req, 'id')));
  } catch (err) {
    next(err);
  }
}

export async function createJoinToken(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await migrationService.createJoinToken(req.user!.id, param(req, 'id'), req));
  } catch (err) {
    next(err);
  }
}

export async function createSourceCode(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await migrationService.createSourcePairingCode(req.user!.id, param(req, 'id'), req));
  } catch (err) {
    next(err);
  }
}

export async function registerDevice(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(201).json(
      await migrationService.registerDeviceWithToken({
        token: req.body.token,
        deviceName: req.body.deviceName,
        model: req.body.model,
        manufacturer: req.body.manufacturer,
        osVersion: req.body.osVersion,
        appVersion: req.body.appVersion,
        deviceFingerprintHash: req.body.deviceFingerprintHash,
        preferredRole: req.body.preferredRole,
        req,
      }),
    );
  } catch (err) {
    next(err);
  }
}

export async function updatePermissions(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await migrationService.updatePermissions(req.user!.id, param(req, 'id'), req.body.permissions));
  } catch (err) {
    next(err);
  }
}

export async function selectCategories(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await migrationService.selectCategories(req.user!.id, param(req, 'id'), req.body.categories));
  } catch (err) {
    next(err);
  }
}

export async function startTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await migrationService.startTransfer(req.user!.id, param(req, 'id'), req.body.totals));
  } catch (err) {
    next(err);
  }
}

export async function updateProgress(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    res.json(
      await migrationService.updateProgress(userId, param(req, 'id'), req.body.progress, req.body.item),
    );
  } catch (err) {
    next(err);
  }
}

export async function completeTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await migrationService.completeTransfer(req.user!.id, param(req, 'id')));
  } catch (err) {
    next(err);
  }
}

export async function cancelTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await migrationService.cancelTransfer(req.user!.id, param(req, 'id'), req.body.reason));
  } catch (err) {
    next(err);
  }
}

export async function listItems(req: Request, res: Response, next: NextFunction) {
  try {
    res.json({ items: await migrationService.listTransferItems(req.user!.id, param(req, 'id')) });
  } catch (err) {
    next(err);
  }
}

export async function disconnectDevice(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await migrationService.disconnectDevice(req.user!.id, param(req, 'deviceId')));
  } catch (err) {
    next(err);
  }
}
''',
)

w(
    "backend/src/validators/authValidators.ts",
    r'''
import Joi from 'joi';

const email = Joi.string().email({ tlds: { allow: false } }).required();

export const registerSchema = Joi.object({
  email,
  password: Joi.string().min(10).max(128).required(),
  fullName: Joi.string().min(2).max(120).required(),
});

export const loginSchema = Joi.object({
  email,
  password: Joi.string().required(),
});

export const refreshSchema = Joi.object({
  refreshToken: Joi.string().required(),
});
''',
)

w(
    "backend/src/validators/migrationValidators.ts",
    r'''
import Joi from 'joi';

export const registerDeviceSchema = Joi.object({
  token: Joi.string().min(6).max(128).required(),
  deviceName: Joi.string().min(1).max(120).required(),
  model: Joi.string().max(120).allow('', null),
  manufacturer: Joi.string().max(120).allow('', null),
  osVersion: Joi.string().max(60).allow('', null),
  appVersion: Joi.string().max(60).allow('', null),
  deviceFingerprintHash: Joi.string().max(128).allow('', null),
  preferredRole: Joi.string().valid('source', 'destination'),
});

export const permissionsSchema = Joi.object({
  permissions: Joi.object().pattern(
    Joi.string(),
    Joi.string().valid('granted', 'denied', 'unavailable', 'pending'),
  ).required(),
});

export const categoriesSchema = Joi.object({
  categories: Joi.array()
    .items(
      Joi.string().valid(
        'contacts',
        'photos',
        'videos',
        'documents',
        'audio',
        'sms',
        'call_history',
      ),
    )
    .min(1)
    .required(),
});

export const progressSchema = Joi.object({
  progress: Joi.object().required(),
  item: Joi.object({
    itemKey: Joi.string().required(),
    category: Joi.string().required(),
    displayName: Joi.string().required(),
    status: Joi.string().valid('queued', 'transferring', 'completed', 'failed', 'skipped').required(),
    sizeBytes: Joi.number().integer().min(0),
    mimeType: Joi.string().allow('', null),
    errorMessage: Joi.string().allow('', null),
    metadata: Joi.object(),
  }),
});
''',
)

w(
    "backend/src/routes/index.ts",
    r'''
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { requireUserOrDevice } from '../middleware/deviceAuth.js';
import { validate } from '../middleware/validate.js';
import * as authValidators from '../validators/authValidators.js';
import * as migrationValidators from '../validators/migrationValidators.js';
import * as authController from '../controllers/authController.js';
import * as migrationController from '../controllers/migrationController.js';
import { ALL_CATEGORIES } from '../services/migrationService.js';

const authLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.authRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMIT', message: 'Too many auth attempts' } },
});

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'phone-cloner-api',
    time: new Date().toISOString(),
    policy: 'Authorized device migration only. No surveillance features.',
    categories: ALL_CATEGORIES,
  });
});

apiRouter.post('/auth/register', authLimiter, validate(authValidators.registerSchema), authController.register);
apiRouter.post('/auth/login', authLimiter, validate(authValidators.loginSchema), authController.login);
apiRouter.post('/auth/refresh', validate(authValidators.refreshSchema), authController.refresh);
apiRouter.post('/auth/logout', requireAuth, authController.logout);
apiRouter.get('/auth/me', requireAuth, authController.me);

apiRouter.post('/migrations', requireAuth, migrationController.createSession);
apiRouter.get('/migrations', requireAuth, migrationController.listSessions);
apiRouter.get('/migrations/:id', requireAuth, migrationController.getSession);
apiRouter.post('/migrations/:id/join-token', requireAuth, migrationController.createJoinToken);
apiRouter.post('/migrations/:id/source-code', requireAuth, migrationController.createSourceCode);
apiRouter.post(
  '/devices/register',
  validate(migrationValidators.registerDeviceSchema),
  migrationController.registerDevice,
);
apiRouter.post(
  '/migrations/:id/permissions',
  requireUserOrDevice,
  validate(migrationValidators.permissionsSchema),
  migrationController.updatePermissions,
);
apiRouter.post(
  '/migrations/:id/categories',
  requireUserOrDevice,
  validate(migrationValidators.categoriesSchema),
  migrationController.selectCategories,
);
apiRouter.post('/migrations/:id/start', requireUserOrDevice, migrationController.startTransfer);
apiRouter.post(
  '/migrations/:id/progress',
  requireUserOrDevice,
  validate(migrationValidators.progressSchema),
  migrationController.updateProgress,
);
apiRouter.post('/migrations/:id/complete', requireUserOrDevice, migrationController.completeTransfer);
apiRouter.post('/migrations/:id/cancel', requireUserOrDevice, migrationController.cancelTransfer);
apiRouter.get('/migrations/:id/items', requireAuth, migrationController.listItems);
apiRouter.post('/devices/:deviceId/disconnect', requireAuth, migrationController.disconnectDevice);
''',
)

w(
    "backend/src/app.ts",
    r'''
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { apiRouter } from './routes/index.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { generateCsrfToken } from './services/authService.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: env.corsOrigins, credentials: true }));
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use(morgan(env.isProd ? 'combined' : 'dev'));
  app.use(
    rateLimit({
      windowMs: env.rateLimitWindowMs,
      max: env.rateLimitMax,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );
  app.use((req, res, next) => {
    if (!req.cookies?.csrf_token) {
      res.cookie('csrf_token', generateCsrfToken(), {
        httpOnly: false,
        sameSite: 'lax',
        secure: env.isProd,
      });
    }
    next();
  });
  app.get('/', (_req, res) => {
    res.json({ name: 'Phone Cloner API', version: '1.0.0', docs: '/api/v1/health' });
  });
  app.use('/api/v1', apiRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
''',
)

w(
    "backend/src/server.ts",
    r'''
import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { getDb } from './db/client.js';
import { logger } from './utils/logger.js';
import { attachWebSocket } from './ws/hub.js';

async function main() {
  await getDb();
  const app = createApp();
  const server = http.createServer(app);
  attachWebSocket(server);
  server.listen(env.port, () => {
    logger.info(`Phone Cloner API listening on :${env.port}`);
  });
}

main().catch((err) => {
  logger.error('Failed to start server', { err });
  process.exit(1);
});
''',
)

w(
    "backend/src/db/seed.ts",
    r'''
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
''',
)

w(
    "backend/src/db/migrate.ts",
    r'''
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
''',
)

print("api layer written")
