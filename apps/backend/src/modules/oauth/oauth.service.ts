import crypto from 'node:crypto';
import { WebClient } from '@slack/web-api';
import { prisma } from '@slack-mcp/database';
import { AppError, ROLE_DEFAULT_PERMISSIONS } from '@slack-mcp/shared';
import { getEnv } from '../../config/env.js';
import { getRedis } from '../../config/redis.js';
import { tokenRepository } from '../vault/token.repository.js';
import { auditService } from '../audit/audit.service.js';
import { logger } from '../../config/logger.js';

interface OAuthStatePayload {
  userId: string;
  codeVerifier: string;
  createdAt: number;
}

const STATE_TTL_SECONDS = 600; // 10 minutes

export class SlackOAuthService {
  private generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto
      .createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');
    return { codeVerifier, codeChallenge };
  }

  async createAuthorizationUrl(userId: string): Promise<{ url: string; state: string }> {
    const env = getEnv();
    if (!env.SLACK_CLIENT_ID || !env.SLACK_CLIENT_SECRET) {
      throw new AppError(
        'Slack OAuth is not configured on the server (missing SLACK_CLIENT_ID/SECRET)',
        503,
        'SERVICE_UNAVAILABLE'
      );
    }

    const state = crypto.randomBytes(32).toString('hex');
    const { codeVerifier, codeChallenge } = this.generatePkcePair();

    const payload: OAuthStatePayload = {
      userId,
      codeVerifier,
      createdAt: Date.now(),
    };

    const redis = getRedis();
    await redis.set(
      `oauth:state:${state}`,
      JSON.stringify(payload),
      'EX',
      STATE_TTL_SECONDS
    );

    const params = new URLSearchParams({
      client_id: env.SLACK_CLIENT_ID,
      scope: env.SLACK_BOT_SCOPES,
      user_scope: env.SLACK_USER_SCOPES,
      redirect_uri: env.SLACK_REDIRECT_URI,
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });

    return {
      url: `https://slack.com/oauth/v2/authorize?${params.toString()}`,
      state,
    };
  }

  async handleCallback(params: {
    code?: string;
    state?: string;
    error?: string;
  }): Promise<{ workspaceId: string; teamId: string; teamName: string }> {
    if (params.error) {
      throw new AppError(
        `Slack authorization cancelled or failed: ${params.error}`,
        400,
        'OAUTH_ERROR'
      );
    }

    if (!params.code || !params.state) {
      throw new AppError('Missing OAuth code or state parameter', 400, 'OAUTH_ERROR');
    }

    const redis = getRedis();
    const stateKey = `oauth:state:${params.state}`;
    const rawState = await redis.get(stateKey);
    await redis.del(stateKey); // Single-use state

    if (!rawState) {
      throw new AppError('Invalid or expired OAuth state', 400, 'OAUTH_ERROR');
    }

    const stateData = JSON.parse(rawState) as OAuthStatePayload;
    const env = getEnv();
    const client = new WebClient();

    const oauthRes = await client.oauth.v2.access({
      client_id: env.SLACK_CLIENT_ID,
      client_secret: env.SLACK_CLIENT_SECRET,
      code: params.code,
      redirect_uri: env.SLACK_REDIRECT_URI,
      ...({ code_verifier: stateData.codeVerifier } as Record<string, string>),
    });

    if (!oauthRes.ok || !oauthRes.team?.id || !oauthRes.access_token) {
      throw new AppError(
        `Slack OAuth token exchange failed: ${oauthRes.error ?? 'unknown_error'}`,
        400,
        'OAUTH_ERROR'
      );
    }

    const teamId = oauthRes.team.id;
    const teamName = oauthRes.team.name ?? teamId;
    const botToken = oauthRes.access_token;
    const userToken = oauthRes.authed_user?.access_token ?? null;
    const refreshToken = oauthRes.refresh_token ?? null;
    const expiresIn = oauthRes.expires_in;
    const tokenExpiry = expiresIn ? new Date(Date.now() + expiresIn * 1000) : null;

    // Verify installation immediately with Slack API
    const authedClient = new WebClient(botToken);
    const authTest = await authedClient.auth.test();
    if (!authTest.ok) {
      throw new AppError('Slack installation verification failed', 502, 'OAUTH_ERROR');
    }

    let teamDomain: string | null = null;
    let iconUrl: string | null = null;
    try {
      const teamInfo = await authedClient.team.info({ team: teamId });
      teamDomain = teamInfo.team?.domain ?? null;
      iconUrl =
        teamInfo.team?.icon?.image_132 ??
        teamInfo.team?.icon?.image_88 ??
        teamInfo.team?.icon?.image_68 ??
        null;
    } catch {
      // Non-fatal if team:read wasn't granted
    }

    const botScopes = oauthRes.scope ? oauthRes.scope.split(',').filter(Boolean) : [];
    const userScopes = oauthRes.authed_user?.scope
      ? oauthRes.authed_user.scope.split(',').filter(Boolean)
      : [];

    // Upsert Workspace & Installation (supports reinstallation without losing workspace ID)
    const workspace = await prisma.workspace.upsert({
      where: { teamId },
      create: {
        teamId,
        teamName,
        teamDomain,
        iconUrl,
        isActive: true,
        healthStatus: 'healthy',
        lastHealthCheckAt: new Date(),
      },
      update: {
        teamName,
        ...(teamDomain ? { teamDomain } : {}),
        ...(iconUrl ? { iconUrl } : {}),
        isActive: true,
        healthStatus: 'healthy',
        lastHealthCheckAt: new Date(),
      },
    });

    const installationIdentifier = `${teamId}:${oauthRes.bot_user_id ?? 'app'}`;
    const installation = await prisma.slackInstallation.upsert({
      where: { installationId: installationIdentifier },
      create: {
        workspaceId: workspace.id,
        installationId: installationIdentifier,
        installerUserId: oauthRes.authed_user?.id ?? null,
        botUserId: oauthRes.bot_user_id ?? null,
        botScopes,
        userScopes,
        installationType: oauthRes.is_enterprise_install ? 'enterprise' : 'workspace',
        tokenExpiry,
        isRevoked: false,
      },
      update: {
        installerUserId: oauthRes.authed_user?.id ?? null,
        botUserId: oauthRes.bot_user_id ?? null,
        botScopes,
        userScopes,
        tokenExpiry,
        isRevoked: false,
      },
    });

    await tokenRepository.upsertEncryptedTokens({
      installationDbId: installation.id,
      botToken,
      userToken,
      refreshToken,
    });

    await prisma.workspaceMember.upsert({
      where: {
        userId_workspaceId: {
          userId: stateData.userId,
          workspaceId: workspace.id,
        },
      },
      create: {
        userId: stateData.userId,
        workspaceId: workspace.id,
        role: 'OWNER',
        permissions: ROLE_DEFAULT_PERMISSIONS.OWNER,
      },
      update: {
        role: 'OWNER',
        permissions: ROLE_DEFAULT_PERMISSIONS.OWNER,
      },
    });

    await auditService.log({
      userId: stateData.userId,
      workspaceId: workspace.id,
      action: 'workspace.oauth_connected',
      status: 'SUCCESS',
      metadata: { teamId, teamName, botScopes, userScopes },
    });

    logger.info('Connected Slack workspace via OAuth v2', {
      workspaceId: workspace.id,
      teamId,
    });

    return { workspaceId: workspace.id, teamId, teamName };
  }

  /**
   * Thread/worker-safe token refresh using a Redis distributed lock
   * so Slack's single-use refresh tokens never race and trigger invalid_grant.
   */
  async refreshInstallationToken(installationDbId: string, refreshToken: string): Promise<string> {
    const redis = getRedis();
    const lockKey = `lock:refresh:${installationDbId}`;
    const acquired = await redis.set(lockKey, '1', 'EX', 30, 'NX');

    if (!acquired) {
      // Another worker is refreshing; wait briefly and throw retryable error
      throw new AppError('Token refresh already in progress', 503, 'SERVICE_UNAVAILABLE');
    }

    try {
      const env = getEnv();
      const client = new WebClient();
      const res = await client.oauth.v2.access({
        client_id: env.SLACK_CLIENT_ID,
        client_secret: env.SLACK_CLIENT_SECRET,
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      });

      if (!res.ok || !res.access_token) {
        await prisma.slackInstallation.update({
          where: { id: installationDbId },
          data: { isRevoked: true },
        });
        throw new AppError(
          `Slack token refresh failed (${res.error ?? 'invalid_grant'}); workspace must be reconnected`,
          401,
          'TOKEN_REVOKED'
        );
      }

      const tokenExpiry = res.expires_in ? new Date(Date.now() + res.expires_in * 1000) : null;
      await prisma.slackInstallation.update({
        where: { id: installationDbId },
        data: { tokenExpiry, isRevoked: false },
      });

      await tokenRepository.upsertEncryptedTokens({
        installationDbId,
        botToken: res.access_token,
        refreshToken: res.refresh_token ?? null,
      });

      return res.access_token;
    } finally {
      await redis.del(lockKey);
    }
  }
}

export const slackOAuthService = new SlackOAuthService();
