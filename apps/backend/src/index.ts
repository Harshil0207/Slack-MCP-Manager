import { prisma } from '@slack-mcp/database';
import { createApp } from './app.js';
import { getEnv } from './config/env.js';
import { logger } from './config/logger.js';
import { closeRedis } from './config/redis.js';
import { startBackgroundWorkers, stopBackgroundWorkers } from './modules/jobs/queues.js';

async function main(): Promise<void> {
  const env = getEnv();
  const app = createApp();

  if (env.NODE_ENV !== 'test') {
    startBackgroundWorkers();
  }

  const server = app.listen(env.BACKEND_PORT, () => {
    logger.info('Backend & MCP Gateway listening', {
      port: env.BACKEND_PORT,
      env: env.NODE_ENV,
    });
  });

  const shutdown = async () => {
    logger.info('Graceful shutdown initiated');
    server.close();
    await stopBackgroundWorkers().catch(() => {});
    await closeRedis().catch(() => {});
    await prisma.$disconnect().catch(() => {});
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  logger.error('Failed to start backend server', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
