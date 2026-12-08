import { v4 as uuid } from 'uuid';
import type { Request } from 'express';
import { getDb } from '../db/client.js';

export async function writeAuditLog(opts: {
  actorUserId?: string | null;
  action: string;
  resourceType?: string;
  resourceId?: string;
  req?: Request;
  metadata?: Record<string, unknown>;
}) {
  const db = await getDb();
  await db.execute(
    `INSERT INTO audit_logs
     (id, actor_user_id, action, resource_type, resource_id, ip_address, user_agent, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      uuid(),
      opts.actorUserId ?? null,
      opts.action,
      opts.resourceType ?? null,
      opts.resourceId ?? null,
      opts.req?.ip ?? null,
      opts.req?.get('user-agent') ?? null,
      opts.metadata ? JSON.stringify(opts.metadata) : null,
      new Date().toISOString(),
    ],
  );
}
