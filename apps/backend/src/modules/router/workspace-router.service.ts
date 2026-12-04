import {
  AppError,
  RateLimitError,
  type MultiWorkspaceResult,
  type WorkspaceExecutionError,
  type WorkspacePermission,
} from '@slack-mcp/shared';
import { getRedis } from '../../config/redis.js';
import { permissionService } from '../permissions/permission.service.js';
import { tokenRepository, type DecryptedCredentials } from '../vault/token.repository.js';
import { slackOAuthService } from '../oauth/oauth.service.js';
import { slackApiClient } from '../slack/slack.client.js';
import { auditService } from '../audit/audit.service.js';

export interface WorkspaceExecutionContext {
  userId: string;
  credentials: DecryptedCredentials;
  botToken: string;
  userToken: string | null;
}

const DEFAULT_RATE_LIMIT_PER_MIN = 45;

export class WorkspaceRouter {
  private async enforceWorkspaceRateLimit(workspaceId: string): Promise<void> {
    try {
      const redis = getRedis();
      const bucket = Math.floor(Date.now() / 60000);
      const key = `ratelimit:ws:${workspaceId}:${bucket}`;
      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, 65);
      }
      if (count > DEFAULT_RATE_LIMIT_PER_MIN) {
        throw new RateLimitError(
          `Workspace ${workspaceId} rate limit exceeded (${DEFAULT_RATE_LIMIT_PER_MIN}/min)`,
          60
        );
      }
    } catch (err) {
      if (err instanceof RateLimitError) throw err;
      // If Redis is temporarily unavailable, fail open rather than blocking all Slack calls
    }
  }

  async checkIdempotency(scopeKey: string, idempotencyKey?: string): Promise<boolean> {
    if (!idempotencyKey) return true;
    try {
      const redis = getRedis();
      const key = `idempotency:${scopeKey}:${idempotencyKey}`;
      const acquired = await redis.set(key, '1', 'EX', 300, 'NX');
      return acquired === 'OK';
    } catch {
      return true;
    }
  }

  async executeSingle<T>(
    userId: string,
    workspaceId: string,
    requiredPermission: WorkspacePermission,
    actionName: string,
    handler: (ctx: WorkspaceExecutionContext) => Promise<T>,
    toolName?: string
  ): Promise<T> {
    const start = Date.now();
    await permissionService.assertWorkspacePermission(userId, workspaceId, requiredPermission);
    await this.enforceWorkspaceRateLimit(workspaceId);

    const creds = await tokenRepository.getCredentialsForWorkspace(userId, workspaceId);
    let botToken = creds.botToken;

    // Proactively refresh rotating token if expiring within 5 minutes
    if (
      creds.tokenExpiry &&
      creds.refreshToken &&
      creds.tokenExpiry.getTime() - Date.now() < 5 * 60 * 1000
    ) {
      botToken = await slackOAuthService.refreshInstallationToken(
        creds.installationId,
        creds.refreshToken
      );
    }

    if (!botToken) {
      throw new AppError(
        `Workspace ${creds.teamName} has no active bot token`,
        401,
        'TOKEN_REVOKED'
      );
    }

    try {
      const result = await handler({
        userId,
        credentials: creds,
        botToken,
        userToken: creds.userToken,
      });

      await auditService.log({
        userId,
        workspaceId,
        action: actionName,
        toolName,
        status: 'SUCCESS',
        durationMs: Date.now() - start,
      });

      return result;
    } catch (err) {
      const durationMs = Date.now() - start;
      await auditService.log({
        userId,
        workspaceId,
        action: actionName,
        toolName,
        status: 'FAILURE',
        durationMs,
        metadata: { error: err instanceof Error ? err.message : 'Unknown error' },
      });

      if (err instanceof AppError) throw err;
      return slackApiClient.mapAndThrowSlackError(err, creds.installationId);
    }
  }

  async executeMany<T>(
    userId: string,
    workspaceIds: string[] | undefined,
    requiredPermission: WorkspacePermission,
    actionName: string,
    handler: (ctx: WorkspaceExecutionContext) => Promise<T[]>,
    opts: { concurrency?: number; toolName?: string } = {}
  ): Promise<MultiWorkspaceResult<T>> {
    const authorizedIds = await permissionService.getAuthorizedWorkspaceIds(
      userId,
      requiredPermission,
      workspaceIds
    );

    if (authorizedIds.length === 0) {
      return {
        results: [],
        errors: [],
        queriedWorkspaces: 0,
        succeededWorkspaces: 0,
        failedWorkspaces: 0,
      };
    }

    const concurrency = Math.max(1, Math.min(opts.concurrency ?? 4, 10));
    const results: T[] = [];
    const errors: WorkspaceExecutionError[] = [];
    let succeededWorkspaces = 0;

    // Bounded concurrency batches with Promise.allSettled
    for (let i = 0; i < authorizedIds.length; i += concurrency) {
      const batch = authorizedIds.slice(i, i + concurrency);
      const settled = await Promise.allSettled(
        batch.map(async (wsId) => {
          const items = await this.executeSingle(
            userId,
            wsId,
            requiredPermission,
            actionName,
            handler,
            opts.toolName
          );
          return { wsId, items };
        })
      );

      for (let j = 0; j < settled.length; j++) {
        const outcome = settled[j]!;
        const wsId = batch[j]!;
        if (outcome.status === 'fulfilled') {
          results.push(...outcome.value.items);
          succeededWorkspaces += 1;
        } else {
          const reason = outcome.reason;
          errors.push({
            workspaceId: wsId,
            workspaceName: wsId,
            code: reason instanceof AppError ? reason.code : 'SLACK_API_ERROR',
            message: reason instanceof Error ? reason.message : 'Workspace request failed',
          });
        }
      }
    }

    return {
      results,
      errors,
      queriedWorkspaces: authorizedIds.length,
      succeededWorkspaces,
      failedWorkspaces: errors.length,
    };
  }
}

export const workspaceRouter = new WorkspaceRouter();
