import { v4 as uuid } from 'uuid';
import type { Request } from 'express';
import { getDb } from '../db/client.js';
import { env } from '../config/env.js';
import { generatePairingCode, randomToken, sha256 } from '../utils/crypto.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../utils/errors.js';
import { signDeviceToken } from '../middleware/deviceAuth.js';
import { writeAuditLog } from './auditService.js';
import { broadcastSession } from '../ws/hub.js';

export type MigrationCategory =
  | 'contacts'
  | 'photos'
  | 'videos'
  | 'documents'
  | 'audio'
  | 'sms'
  | 'call_history';

export const ALL_CATEGORIES: MigrationCategory[] = [
  'contacts',
  'photos',
  'videos',
  'documents',
  'audio',
  'sms',
  'call_history',
];
export const CATEGORIES = ALL_CATEGORIES;

export type PairingRole = 'join' | 'destination';

export async function assertSessionOwner(userId: string, sessionId: string): Promise<void> {
  await getSession(userId, sessionId);
}

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function createSession(userId: string, req?: Request) {
  const db = await getDb();
  const id = uuid();
  const now = new Date().toISOString();
  await db.execute(
    `INSERT INTO migration_sessions
     (id, user_id, status, selected_categories_json, permission_state_json, totals_json, progress_json, created_at, updated_at)
     VALUES (?, ?, 'created', '[]', '{}', '{}', '{}', ?, ?)`,
    [id, userId, now, now],
  );
  await writeAuditLog({
    actorUserId: userId,
    action: 'migration.session_created',
    resourceType: 'migration_session',
    resourceId: id,
    req,
  });
  return getSession(userId, id);
}

export async function listSessions(userId: string) {
  const db = await getDb();
  const rows = await db.query(
    `SELECT id, status, source_device_id, destination_device_id, selected_categories_json, progress_json, created_at, updated_at, completed_at
     FROM migration_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`,
    [userId],
  );
  return rows.map((r: any) => ({
    id: r.id,
    status: r.status,
    sourceDeviceId: r.source_device_id,
    destinationDeviceId: r.destination_device_id,
    selectedCategories: parseJson(r.selected_categories_json, []),
    progress: parseJson(r.progress_json, {}),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    completedAt: r.completed_at,
  }));
}

export async function getSession(userId: string, sessionId: string) {
  const db = await getDb();
  const row = await db.queryOne<any>('SELECT * FROM migration_sessions WHERE id = ? AND user_id = ?', [
    sessionId,
    userId,
  ]);
  if (!row) throw new NotFoundError('Migration session not found');

  const devices: any[] = [];
  for (const id of [row.source_device_id, row.destination_device_id].filter(Boolean)) {
    const d = await db.queryOne(
      'SELECT id, role, device_name, model, manufacturer, os_version, status, paired_at, last_seen_at FROM devices WHERE id = ?',
      [id],
    );
    if (d) devices.push(d);
  }

  return {
    id: row.id,
    status: row.status,
    sourceDeviceId: row.source_device_id,
    destinationDeviceId: row.destination_device_id,
    selectedCategories: parseJson(row.selected_categories_json, [] as string[]),
    permissionState: parseJson(row.permission_state_json, {} as Record<string, string>),
    totals: parseJson(row.totals_json, {} as Record<string, unknown>),
    progress: parseJson(row.progress_json, {} as Record<string, unknown>),
    errorMessage: row.error_message,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    devices,
  };
}

export async function createJoinToken(userId: string, sessionId: string, req?: Request) {
  await getSession(userId, sessionId);
  const db = await getDb();
  const plain = randomToken(16);
  const id = uuid();
  const expires = new Date(Date.now() + env.pairingTokenTtlMinutes * 60 * 1000).toISOString();
  await db.execute(
    `INSERT INTO pairing_tokens (id, user_id, session_id, token_hash, role, expires_at, created_at)
     VALUES (?, ?, ?, ?, 'join', ?, ?)`,
    [id, userId, sessionId, sha256(plain), expires, new Date().toISOString()],
  );
  await db.execute(`UPDATE migration_sessions SET status = 'pairing', updated_at = ? WHERE id = ?`, [
    new Date().toISOString(),
    sessionId,
  ]);
  await writeAuditLog({
    actorUserId: userId,
    action: 'migration.join_token_created',
    resourceType: 'migration_session',
    resourceId: sessionId,
    req,
  });
  return {
    token: plain,
    expiresAt: expires,
    joinPath: `/connect/join?token=${plain}`,
    qrPayload: `${env.frontendUrl}/connect/join?token=${plain}`,
  };
}

export async function createPairingToken(
  userId: string,
  sessionId: string,
  role: PairingRole,
  req?: Request,
) {
  await getSession(userId, sessionId);
  const db = await getDb();
  const token = randomToken(32);
  const now = new Date().toISOString();
  const expiresAt = new Date(
    Date.now() + env.pairingTokenTtlMinutes * 60 * 1000,
  ).toISOString();
  await db.withTransaction(async (tx) => {
    await tx.execute(
      `INSERT INTO pairing_tokens
       (id, user_id, session_id, token_hash, role, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [uuid(), userId, sessionId, sha256(token), role, expiresAt, now],
    );
    await tx.execute(
      `UPDATE migration_sessions SET status = 'pairing', updated_at = ? WHERE id = ?`,
      [now, sessionId],
    );
  });
  await writeAuditLog({
    actorUserId: userId,
    action: 'migration.pairing_token_created',
    resourceType: 'migration_session',
    resourceId: sessionId,
    req,
    metadata: { role },
  });
  return { pairingToken: token, role, expiresAt };
}

/** Short numeric code for source device registration into a session. */
export async function createSourcePairingCode(userId: string, sessionId: string, req?: Request) {
  await getSession(userId, sessionId);
  const db = await getDb();
  const code = generatePairingCode();
  const expires = new Date(Date.now() + env.pairingTokenTtlMinutes * 60 * 1000).toISOString();
  await db.execute(
    `INSERT INTO pairing_tokens (id, user_id, session_id, token_hash, role, expires_at, created_at)
     VALUES (?, ?, ?, ?, 'source', ?, ?)`,
    [uuid(), userId, sessionId, sha256(code), expires, new Date().toISOString()],
  );
  await writeAuditLog({
    actorUserId: userId,
    action: 'migration.source_code_created',
    resourceType: 'migration_session',
    resourceId: sessionId,
    req,
  });
  return { pairingCode: code, expiresAt: expires };
}

export async function registerDeviceWithToken(input: {
  token: string;
  deviceName: string;
  model?: string;
  manufacturer?: string;
  osVersion?: string;
  appVersion?: string;
  deviceFingerprintHash?: string;
  preferredRole?: 'source' | 'destination';
  req?: Request;
}) {
  const db = await getDb();
  const tokenHash = sha256(input.token);
  const row = await db.queryOne<any>(
    `SELECT * FROM pairing_tokens WHERE token_hash = ? ORDER BY created_at DESC LIMIT 1`,
    [tokenHash],
  );
  if (!row || row.consumed_at || new Date(row.expires_at) < new Date()) {
    throw new ValidationError('Invalid or expired pairing token');
  }
  if (!row.session_id) throw new ValidationError('Pairing token is not bound to a session');

  const session = await db.queryOne<any>('SELECT * FROM migration_sessions WHERE id = ?', [row.session_id]);
  if (!session) throw new NotFoundError('Session not found');

  let role: 'source' | 'destination' = row.role === 'source' ? 'source' : 'destination';
  if (row.role === 'join') {
    role = input.preferredRole === 'source' && !session.source_device_id ? 'source' : 'destination';
    if (role === 'destination' && session.destination_device_id) {
      throw new ValidationError('Destination device already paired');
    }
    if (role === 'source' && session.source_device_id) {
      throw new ValidationError('Source device already paired');
    }
  }

  const now = new Date().toISOString();
  const deviceId = uuid();
  await db.withTransaction(async (tx) => {
    await tx.execute('UPDATE pairing_tokens SET consumed_at = ? WHERE id = ?', [now, row.id]);
    await tx.execute(
      `INSERT INTO devices
       (id, user_id, role, device_name, platform, model, manufacturer, os_version, app_version,
        device_fingerprint_hash, status, paired_at, last_seen_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'android', ?, ?, ?, ?, ?, 'paired', ?, ?, ?, ?)`,
      [
        deviceId,
        row.user_id,
        role,
        input.deviceName,
        input.model ?? null,
        input.manufacturer ?? null,
        input.osVersion ?? null,
        input.appVersion ?? null,
        input.deviceFingerprintHash ?? null,
        now,
        now,
        now,
        now,
      ],
    );
    if (role === 'source') {
      await tx.execute(
        `UPDATE migration_sessions SET source_device_id = ?, status = 'pairing', updated_at = ? WHERE id = ?`,
        [deviceId, now, row.session_id],
      );
    } else {
      await tx.execute(
        `UPDATE migration_sessions SET destination_device_id = ?, status = 'pairing', updated_at = ? WHERE id = ?`,
        [deviceId, now, row.session_id],
      );
    }
  });

  const deviceToken = signDeviceToken({
    deviceId,
    userId: row.user_id,
    sessionId: row.session_id,
    role,
  });

  await writeAuditLog({
    actorUserId: row.user_id,
    action: 'migration.device_paired',
    resourceType: 'device',
    resourceId: deviceId,
    req: input.req,
    metadata: { role, sessionId: row.session_id },
  });

  broadcastSession(row.session_id, {
    type: 'device_paired',
    role,
    deviceId,
    deviceName: input.deviceName,
  });

  return {
    deviceId,
    sessionId: row.session_id,
    role,
    deviceToken,
    userId: row.user_id,
  };
}

export async function registerDevice(input: {
  pairingToken: string;
  role: 'source' | 'destination';
  deviceName: string;
  platform?: string;
  model?: string;
  manufacturer?: string;
  osVersion?: string;
  appVersion?: string;
  deviceFingerprint?: string;
  req?: Request;
}) {
  return registerDeviceWithToken({
    token: input.pairingToken,
    preferredRole: input.role,
    deviceName: input.deviceName,
    model: input.model,
    manufacturer: input.manufacturer,
    osVersion: input.osVersion,
    appVersion: input.appVersion,
    deviceFingerprintHash: input.deviceFingerprint
      ? sha256(input.deviceFingerprint)
      : undefined,
    req: input.req,
  });
}

export async function confirmPairing(
  userId: string,
  sessionId: string,
  deviceId: string,
  role: 'source' | 'destination',
) {
  const session = await getSession(userId, sessionId);
  const expectedDeviceId =
    role === 'source' ? session.sourceDeviceId : session.destinationDeviceId;
  if (expectedDeviceId !== deviceId) throw new ForbiddenError('Device is not assigned to session');
  const state = {
    ...session.permissionState,
    pairingConfirmations: {
      ...((session.permissionState.pairingConfirmations as unknown as Record<string, boolean> | undefined) ??
        {}),
      [role]: true,
    },
  };
  const confirmations = state.pairingConfirmations;
  const bothConfirmed = confirmations.source === true && confirmations.destination === true;
  const db = await getDb();
  const now = new Date().toISOString();
  await db.withTransaction(async (tx) => {
    await tx.execute(
      `UPDATE devices SET status = 'paired', paired_at = ?, last_seen_at = ?, updated_at = ?
       WHERE id = ?`,
      [now, now, now, deviceId],
    );
    await tx.execute(
      `UPDATE migration_sessions SET permission_state_json = ?, status = ?, updated_at = ?
       WHERE id = ?`,
      [JSON.stringify(state), bothConfirmed ? 'permissions' : 'pairing', now, sessionId],
    );
  });
  broadcastSession(sessionId, { type: 'pairing_confirmed', role, bothConfirmed });
  return { confirmed: true, bothConfirmed };
}

export async function updatePermissions(
  userIdOrSessionId: string,
  sessionIdOrState:
    | string
    | Record<string, 'granted' | 'denied' | 'unavailable' | 'pending'>,
  suppliedState?: Record<string, 'granted' | 'denied' | 'unavailable' | 'pending'>,
) {
  const sessionId =
    typeof sessionIdOrState === 'string' ? sessionIdOrState : userIdOrSessionId;
  const permissionState =
    typeof sessionIdOrState === 'string' ? suppliedState ?? {} : sessionIdOrState;
  const owner = await (await getDb()).queryOne<{ user_id: string }>(
    'SELECT user_id FROM migration_sessions WHERE id = ?',
    [sessionId],
  );
  if (!owner) throw new NotFoundError('Migration session not found');
  const userId = typeof sessionIdOrState === 'string' ? userIdOrSessionId : owner.user_id;
  await getSession(userId, sessionId);
  const db = await getDb();
  await db.execute(
    `UPDATE migration_sessions SET permission_state_json = ?, status = 'permissions', updated_at = ? WHERE id = ?`,
    [JSON.stringify(permissionState), new Date().toISOString(), sessionId],
  );
  broadcastSession(sessionId, { type: 'permissions_updated', permissionState });
  return getSession(owner.user_id, sessionId);
}

export async function selectCategories(
  userIdOrSessionId: string,
  sessionIdOrCategories: string | MigrationCategory[],
  suppliedCategories?: MigrationCategory[],
) {
  const sessionId =
    typeof sessionIdOrCategories === 'string' ? sessionIdOrCategories : userIdOrSessionId;
  const categories =
    typeof sessionIdOrCategories === 'string'
      ? suppliedCategories ?? []
      : sessionIdOrCategories;
  const invalid = categories.filter((c) => !ALL_CATEGORIES.includes(c));
  if (invalid.length) throw new ValidationError(`Unsupported categories: ${invalid.join(', ')}`);
  const db = await getDb();
  const owner = await db.queryOne<{ user_id: string }>(
    'SELECT user_id FROM migration_sessions WHERE id = ?',
    [sessionId],
  );
  if (!owner) throw new NotFoundError('Migration session not found');
  const userId =
    typeof sessionIdOrCategories === 'string' ? userIdOrSessionId : owner.user_id;
  await getSession(userId, sessionId);
  await db.execute(
    `UPDATE migration_sessions SET selected_categories_json = ?, status = 'selecting', updated_at = ? WHERE id = ?`,
    [JSON.stringify(categories), new Date().toISOString(), sessionId],
  );
  broadcastSession(sessionId, { type: 'categories_selected', categories });
  return getSession(userId, sessionId);
}

export async function startTransfer(
  userIdOrSessionId: string,
  suppliedSessionId?: string,
  totals?: Record<string, unknown>,
) {
  const sessionId = suppliedSessionId ?? userIdOrSessionId;
  const owner = await (await getDb()).queryOne<{ user_id: string }>(
    'SELECT user_id FROM migration_sessions WHERE id = ?',
    [sessionId],
  );
  if (!owner) throw new NotFoundError('Migration session not found');
  const userId = suppliedSessionId ? userIdOrSessionId : owner.user_id;
  const session = await getSession(userId, sessionId);
  if (!session.sourceDeviceId || !session.destinationDeviceId) {
    throw new ValidationError('Both source and destination devices must be paired');
  }
  if (!session.selectedCategories.length) {
    throw new ValidationError('Select at least one data category');
  }
  const db = await getDb();
  const now = new Date().toISOString();
  const progress = {
    percent: 0,
    bytesTransferred: 0,
    bytesTotal: Number(totals?.bytesTotal ?? 0),
    filesCompleted: 0,
    filesFailed: 0,
    filesTotal: Number(totals?.filesTotal ?? 0),
    speedBps: 0,
  };
  await db.execute(
    `UPDATE migration_sessions
     SET status = 'transferring', totals_json = ?, progress_json = ?, started_at = ?, updated_at = ?, error_message = NULL
     WHERE id = ?`,
    [JSON.stringify(totals ?? {}), JSON.stringify(progress), now, now, sessionId],
  );
  broadcastSession(sessionId, { type: 'transfer_started', progress, totals: totals ?? {} });
  return getSession(userId, sessionId);
}

export async function updateProgress(
  userIdOrSessionId: string,
  sessionIdOrProgress: string | Record<string, unknown>,
  suppliedProgress?: Record<string, unknown>,
  item?: {
    itemKey: string;
    category: MigrationCategory;
    displayName: string;
    status: 'queued' | 'transferring' | 'completed' | 'failed' | 'skipped';
    sizeBytes?: number;
    mimeType?: string;
    errorMessage?: string;
    metadata?: Record<string, unknown>;
  },
) {
  const sessionId =
    typeof sessionIdOrProgress === 'string' ? sessionIdOrProgress : userIdOrSessionId;
  const progress =
    typeof sessionIdOrProgress === 'string' ? suppliedProgress ?? {} : sessionIdOrProgress;
  const owner = await (await getDb()).queryOne<{ user_id: string }>(
    'SELECT user_id FROM migration_sessions WHERE id = ?',
    [sessionId],
  );
  if (!owner) throw new NotFoundError('Migration session not found');
  const userId =
    typeof sessionIdOrProgress === 'string' ? userIdOrSessionId : owner.user_id;
  const session = await getSession(userId, sessionId);
  const db = await getDb();
  const now = new Date().toISOString();
  await db.execute(`UPDATE migration_sessions SET progress_json = ?, updated_at = ? WHERE id = ?`, [
    JSON.stringify(progress),
    now,
    sessionId,
  ]);
  if (item) {
    const existing = await db.queryOne<any>(
      'SELECT id FROM transfer_items WHERE session_id = ? AND item_key = ?',
      [sessionId, item.itemKey],
    );
    if (existing) {
      await db.execute(
        `UPDATE transfer_items SET status = ?, error_message = ?, updated_at = ? WHERE id = ?`,
        [item.status, item.errorMessage ?? null, now, existing.id],
      );
    } else {
      await db.execute(
        `INSERT INTO transfer_items
         (id, session_id, category, item_key, display_name, mime_type, size_bytes, status, error_message, metadata_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          uuid(),
          sessionId,
          item.category,
          item.itemKey,
          item.displayName,
          item.mimeType ?? null,
          item.sizeBytes ?? 0,
          item.status,
          item.errorMessage ?? null,
          item.metadata ? JSON.stringify(item.metadata) : null,
          now,
          now,
        ],
      );
    }
  }
  broadcastSession(sessionId, { type: 'transfer_progress', progress, item: item ?? null });
  return { ok: true, sessionId: session.id };
}

export async function completeTransfer(userId: string, sessionId: string) {
  await getSession(userId, sessionId);
  const db = await getDb();
  const now = new Date().toISOString();
  await db.execute(
    `UPDATE migration_sessions SET status = 'completed', completed_at = ?, updated_at = ? WHERE id = ?`,
    [now, now, sessionId],
  );
  broadcastSession(sessionId, { type: 'transfer_completed' });
  return getSession(userId, sessionId);
}

export async function cancelTransfer(userId: string, sessionId: string, reason?: string) {
  await getSession(userId, sessionId);
  const db = await getDb();
  await db.execute(
    `UPDATE migration_sessions SET status = 'cancelled', error_message = ?, updated_at = ? WHERE id = ?`,
    [reason ?? 'Cancelled by user', new Date().toISOString(), sessionId],
  );
  broadcastSession(sessionId, { type: 'transfer_cancelled', reason: reason ?? 'Cancelled by user' });
  return getSession(userId, sessionId);
}

export const complete = async (sessionId: string) => {
  const owner = await (await getDb()).queryOne<{ user_id: string }>(
    'SELECT user_id FROM migration_sessions WHERE id = ?',
    [sessionId],
  );
  if (!owner) throw new NotFoundError('Migration session not found');
  return completeTransfer(owner.user_id, sessionId);
};

export const cancel = async (sessionId: string) => {
  const owner = await (await getDb()).queryOne<{ user_id: string }>(
    'SELECT user_id FROM migration_sessions WHERE id = ?',
    [sessionId],
  );
  if (!owner) throw new NotFoundError('Migration session not found');
  return cancelTransfer(owner.user_id, sessionId);
};

export async function listTransferItems(userIdOrSessionId: string, suppliedSessionId?: string) {
  const sessionId = suppliedSessionId ?? userIdOrSessionId;
  const owner = await (await getDb()).queryOne<{ user_id: string }>(
    'SELECT user_id FROM migration_sessions WHERE id = ?',
    [sessionId],
  );
  if (!owner) throw new NotFoundError('Migration session not found');
  const userId = suppliedSessionId ? userIdOrSessionId : owner.user_id;
  await getSession(userId, sessionId);
  const db = await getDb();
  return db.query(
    `SELECT id, category, item_key, display_name, mime_type, size_bytes, status, error_message, created_at, updated_at
     FROM transfer_items WHERE session_id = ? ORDER BY created_at ASC`,
    [sessionId],
  );
}

export async function upsertTransferItems(
  sessionId: string,
  items: Array<{
    itemKey: string;
    category: MigrationCategory;
    displayName: string;
    status?: 'queued' | 'transferring' | 'completed' | 'failed' | 'skipped';
    sizeBytes?: number;
    mimeType?: string;
    errorMessage?: string;
    metadata?: Record<string, unknown>;
  }>,
) {
  const owner = await (await getDb()).queryOne<{ user_id: string }>(
    'SELECT user_id FROM migration_sessions WHERE id = ?',
    [sessionId],
  );
  if (!owner) throw new NotFoundError('Migration session not found');
  for (const item of items) {
    await updateProgress(owner.user_id, sessionId, {}, {
      ...item,
      status: item.status ?? 'queued',
    });
  }
  return { upserted: items.length };
}

export async function disconnectDevice(userId: string, deviceId: string) {
  const db = await getDb();
  const device = await db.queryOne<any>('SELECT * FROM devices WHERE id = ? AND user_id = ?', [deviceId, userId]);
  if (!device) throw new NotFoundError('Device not found');
  await db.execute(
    `UPDATE devices SET status = 'disconnected', updated_at = ? WHERE id = ?`,
    [new Date().toISOString(), deviceId],
  );
  return { disconnected: true };
}

export function assertSessionAccess(sessionUserId: string, requesterId: string) {
  if (sessionUserId !== requesterId) throw new ForbiddenError();
}
