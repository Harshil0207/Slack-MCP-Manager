import { prisma } from '@slack-mcp/database';
import { WebClient } from '@slack/web-api';
import { logger } from '../../config/logger.js';
import { encryptionService } from '../vault/encryption.service.js';
import { slackOAuthService } from '../oauth/oauth.service.js';

const HEALTH_CHECK_INTERVAL_MS = 15 * 60 * 1000;
let healthTimer: NodeJS.Timeout | null = null;
let running = false;

async function checkAllWorkspaces(): Promise<void> {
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

async function runHealthCheck(): Promise<void> {
  if (running) return; // never overlap runs
  running = true;
  try {
    await checkAllWorkspaces();
  } catch (err) {
    logger.error('Background health check failed', {
      error: err instanceof Error ? err.message : String(err),
    });
  } finally {
    running = false;
  }
}

/** Periodic workspace health checks, run in-process (no external queue needed). */
export function startBackgroundWorkers(): void {
  if (healthTimer) return;
  healthTimer = setInterval(() => void runHealthCheck(), HEALTH_CHECK_INTERVAL_MS);
  healthTimer.unref?.();
  setTimeout(() => void runHealthCheck(), 30_000).unref?.();
}

export async function stopBackgroundWorkers(): Promise<void> {
  if (healthTimer) clearInterval(healthTimer);
  healthTimer = null;
}
