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
    if (req.body.pairingToken) {
      res.status(201).json(await migrationService.registerDevice({ ...req.body, req }));
      return;
    }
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

export async function createPairingToken(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(201).json(
      await migrationService.createPairingToken(
        req.user!.id,
        param(req, 'sessionId'),
        req.body.role,
        req,
      ),
    );
  } catch (error) {
    next(error);
  }
}

export async function confirmPairing(req: Request, res: Response, next: NextFunction) {
  try {
    const device = req.device!;
    res.json(
      await migrationService.confirmPairing(
        device.userId,
        device.sessionId,
        device.deviceId,
        device.role,
      ),
    );
  } catch (error) {
    next(error);
  }
}

export async function updateDevicePermissions(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await migrationService.updatePermissions(req.device!.sessionId, req.body.permissions));
  } catch (error) {
    next(error);
  }
}

export async function selectSessionCategories(req: Request, res: Response, next: NextFunction) {
  try {
    const sessionId = param(req, 'sessionId');
    await migrationService.assertSessionOwner(req.user!.id, sessionId);
    res.json(await migrationService.selectCategories(sessionId, req.body.categories));
  } catch (error) {
    next(error);
  }
}

export async function updateDeviceProgress(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await migrationService.updateProgress(req.device!.sessionId, req.body.progress));
  } catch (error) {
    next(error);
  }
}

export async function upsertDeviceItems(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await migrationService.upsertTransferItems(req.device!.sessionId, req.body.items));
  } catch (error) {
    next(error);
  }
}
