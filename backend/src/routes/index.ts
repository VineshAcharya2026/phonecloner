import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { requireDeviceAuth, requireUserOrDevice } from '../middleware/deviceAuth.js';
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

// Opaque-token/device-auth API used by Phone Cloner mobile clients.
apiRouter.post(
  '/migrations/:sessionId/pairing-tokens',
  requireAuth,
  validate(migrationValidators.pairingTokenSchema),
  migrationController.createPairingToken,
);
apiRouter.post('/device/pairing/confirm', requireDeviceAuth, migrationController.confirmPairing);
apiRouter.patch(
  '/device/permissions',
  requireDeviceAuth,
  validate(migrationValidators.permissionsSchema),
  migrationController.updateDevicePermissions,
);
apiRouter.put(
  '/migrations/:sessionId/categories',
  requireAuth,
  validate(migrationValidators.categoriesSchema),
  migrationController.selectSessionCategories,
);
apiRouter.patch(
  '/device/transfer/progress',
  requireDeviceAuth,
  validate(migrationValidators.progressSchema),
  migrationController.updateDeviceProgress,
);
apiRouter.put(
  '/device/transfer/items',
  requireDeviceAuth,
  validate(migrationValidators.itemsSchema),
  migrationController.upsertDeviceItems,
);
