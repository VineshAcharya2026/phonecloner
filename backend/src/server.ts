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
