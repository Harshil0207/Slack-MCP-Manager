import { WebClient } from '@slack/web-api';
import { prisma } from '@slack-mcp/database';
import { SlackApiError } from '@slack-mcp/shared';

interface SlackErrorShape {
  code?: string;
  data?: {
    error?: string;
    needed?: string;
    provided?: string;
  };
  headers?: Record<string, string>;
  message?: string;
}

export class SlackApiClient {
  createClient(token: string): WebClient {
    return new WebClient(token, {
      retryConfig: { retries: 0 }, // Rate limits and retries are controlled by WorkspaceRouter / BullMQ
    });
  }

  async mapAndThrowSlackError(err: unknown, installationId?: string): Promise<never> {
    if (err instanceof SlackApiError) throw err;

    const e = err as SlackErrorShape;
    const slackCode = e?.data?.error;

    if (slackCode === 'token_revoked' || slackCode === 'invalid_auth' || slackCode === 'account_inactive') {
      if (installationId) {
        await prisma.slackInstallation
          .update({ where: { id: installationId }, data: { isRevoked: true } })
          .catch(() => {});
      }
      throw new SlackApiError(
        `Slack credentials are invalid or revoked (${slackCode}). Please reconnect the workspace.`,
        'TOKEN_REVOKED',
        401,
        { slackError: slackCode }
      );
    }

    if (slackCode === 'token_expired') {
      throw new SlackApiError(
        'Slack access token expired.',
        'TOKEN_EXPIRED',
        401,
        { slackError: slackCode }
      );
    }

    if (slackCode === 'ratelimited' || e?.code === 'slack_webapi_rate_limited_error') {
      const retryAfter = Number(e?.headers?.['retry-after'] ?? 30);
      throw new SlackApiError(
        `Slack API rate limit reached; retry after ${retryAfter}s`,
        'RATE_LIMITED',
        429,
        { slackError: 'ratelimited' },
        Number.isFinite(retryAfter) ? retryAfter : 30
      );
    }

    if (slackCode === 'missing_scope') {
      throw new SlackApiError(
        `Missing required Slack OAuth scope: ${e?.data?.needed ?? 'unknown'}`,
        'FORBIDDEN',
        403,
        { slackError: slackCode, needed: e?.data?.needed }
      );
    }

    if (slackCode === 'not_allowed_token_type') {
      throw new SlackApiError(
        'This Slack API method requires a User Token (xoxp-) with search:read scope.',
        'FORBIDDEN',
        403,
        { slackError: slackCode }
      );
    }

    throw new SlackApiError(
      slackCode ? `Slack API error: ${slackCode}` : e?.message ?? 'Slack API request failed',
      'SLACK_API_ERROR',
      502,
      slackCode ? { slackError: slackCode } : undefined
    );
  }
}

export const slackApiClient = new SlackApiClient();
