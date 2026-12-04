import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { prisma } from '@slack-mcp/database';
import { getEnv } from '../config/env.js';
import { logger } from '../config/logger.js';
import { closeRedis } from '../config/redis.js';
import { createSlackMcpServer } from './server.js';

async function resolveLocalUserId(): Promise<string> {
  const env = getEnv();
  if (env.MCP_LOCAL_USER_ID) {
    return env.MCP_LOCAL_USER_ID;
  }
  const firstUser = await prisma.user.findFirst({
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  if (!firstUser) {
    throw new Error(
      'No user found in database. Register a user in the dashboard or set MCP_LOCAL_USER_ID.'
    );
  }
  return firstUser.id;
}

async function main(): Promise<void> {
  const userId = await resolveLocalUserId();
  const server = createSlackMcpServer(userId);
  const transport = new StdioServerTransport();

  await server.connect(transport);
  logger.info('Slack MCP stdio server started', { userId });

  const shutdown = async () => {
    logger.info('Shutting down Slack MCP stdio server');
    await server.close().catch(() => {});
    await closeRedis().catch(() => {});
    await prisma.$disconnect().catch(() => {});
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  logger.error('Fatal stdio MCP error', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
