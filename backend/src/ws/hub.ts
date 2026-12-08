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
