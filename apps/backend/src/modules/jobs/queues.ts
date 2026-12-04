import { Queue, Worker, type Job } from 'bullmq';
import { prisma } from '@slack-mcp/database';
import { WebClient } from '@slack/web-api';
import { getRedis } from '../../config/redis.js';
import { logger } from '../../config/logger.js';
import { encryptionService } from '../vault/encryption.service.js';
import { slackOAuthService } from '../oauth/oauth.service.js';

export const HEALTH_QUEUE_NAME = 'workspace-health-checks';
export const DLQ_NAME = 'workspace-dead-letter';

let healthQueue: Queue | null = null;
let healthWorker: Worker | null = null;

export function startBackgroundWorkers(): void {
  const connection = getRedis();

  healthQueue = new Queue(HEALTH_QUEUE_NAME, {
    connection,
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: 100,
      removeOnFail: 500,
    },
  });

  const dlq = new Queue(DLQ_NAME, { connection });

  healthWorker = new Worker(
    HEALTH_QUEUE_NAME,
    async (job: Job) => {
      if (job.name === 'check-all-workspaces') {
        const installations = await prisma.slackInstallation.findMany({
          where: { isRevoked: false, workspace: { isActive: true } },
          include: { encryptedToken: true, workspace: true },
        });

        for (const inst of installations) {
          if (!inst.encryptedToken?.encryptedBotToken || !inst.encryptedToken.botNonce || !inst.encryptedToken.botAuthTag) {
            continue;
          }

          let botToken = encryptionService.decrypt({
            ciphertext: inst.encryptedToken.encryptedBotToken,
            nonce: inst.encryptedToken.botNonce,
            authTag: inst.encryptedToken.botAuthTag,
            version: inst.encryptedToken.encryptionVersion,
          });

          // Proactive refresh if expiring within 15 minutes
          if (
            inst.tokenExpiry &&
            inst.tokenExpiry.getTime() - Date.now() < 15 * 60 * 1000 &&
            inst.encryptedToken.encryptedRefreshToken &&
            inst.encryptedToken.refreshNonce &&
            inst.encryptedToken.refreshAuthTag
          ) {
            const refreshToken = encryptionService.decrypt({
              ciphertext: inst.encryptedToken.encryptedRefreshToken,
              nonce: inst.encryptedToken.refreshNonce,
              authTag: inst.encryptedToken.refreshAuthTag,
              version: inst.encryptedToken.encryptionVersion,
            });
            botToken = await slackOAuthService.refreshInstallationToken(inst.id, refreshToken);
          }

          try {
            const client = new WebClient(botToken);
            const res = await client.auth.test();
            await prisma.workspace.update({
              where: { id: inst.workspaceId },
              data: {
                healthStatus: res.ok ? 'healthy' : 'unhealthy',
                lastHealthCheckAt: new Date(),
              },
            });
          } catch (err) {
            await prisma.workspace.update({
              where: { id: inst.workspaceId },
              data: { healthStatus: 'error', lastHealthCheckAt: new Date() },
            });
            logger.warn('Workspace health check failed', {
              workspaceId: inst.workspaceId,
              error: err instanceof Error ? err.message : 'unknown',
            });
          }
        }
      }
    },
    { connection, concurrency: 2 }
  );

  healthQueue.on('error', (err) => {
    logger.warn('BullMQ queue error', { error: err.message });
  });

  healthWorker.on('error', (err) => {
    logger.warn('BullMQ worker error', { error: err.message });
  });

  healthWorker.on('failed', async (job, err) => {
    logger.error('Background job failed', { jobId: job?.id, error: err.message });
    if (job && job.attemptsMade >= (job.opts.attempts ?? 3)) {
      await dlq
        .add('dead-letter', {
          originalQueue: HEALTH_QUEUE_NAME,
          jobName: job.name,
          data: job.data,
          failedReason: err.message,
        })
        .catch(() => {});
    }
  });

  // Schedule repeatable health check every 15 minutes
  void healthQueue
    .add(
      'check-all-workspaces',
      {},
      { repeat: { every: 15 * 60 * 1000 }, jobId: 'periodic-health-check' }
    )
    .catch((err) => {
      logger.warn('Could not schedule periodic health check (Redis unavailable)', {
        error: err instanceof Error ? err.message : String(err),
      });
    });
}

export async function stopBackgroundWorkers(): Promise<void> {
  await healthWorker?.close();
  await healthQueue?.close();
  healthWorker = null;
  healthQueue = null;
}
