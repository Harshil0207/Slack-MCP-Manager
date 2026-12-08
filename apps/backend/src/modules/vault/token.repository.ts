import { asStringArray } from '../../config/json.js';
import { prisma } from '@slack-mcp/database';
import { AppError, NotFoundError } from '@slack-mcp/shared';
import { encryptionService } from './encryption.service.js';
import { permissionService } from '../permissions/permission.service.js';

export interface DecryptedCredentials {
  installationId: string;
  workspaceId: string;
  teamId: string;
  teamName: string;
  botToken: string | null;
  userToken: string | null;
  refreshToken: string | null;
  tokenExpiry: Date | null;
  botScopes: string[];
  userScopes: string[];
}

export interface StoreTokensInput {
  installationDbId: string;
  botToken?: string | null;
  userToken?: string | null;
  refreshToken?: string | null;
}

export class TokenRepository {
  async upsertEncryptedTokens(input: StoreTokensInput): Promise<void> {
    const version = encryptionService.getActiveVersion();
    const bot = input.botToken ? encryptionService.encrypt(input.botToken, version) : null;
    const user = input.userToken ? encryptionService.encrypt(input.userToken, version) : null;
    const refresh = input.refreshToken
      ? encryptionService.encrypt(input.refreshToken, version)
      : null;

    await prisma.encryptedToken.upsert({
      where: { installationId: input.installationDbId },
      create: {
        installationId: input.installationDbId,
        encryptionVersion: version,
        encryptedBotToken: bot?.ciphertext ?? null,
        botNonce: bot?.nonce ?? null,
        botAuthTag: bot?.authTag ?? null,
        encryptedUserToken: user?.ciphertext ?? null,
        userNonce: user?.nonce ?? null,
        userAuthTag: user?.authTag ?? null,
        encryptedRefreshToken: refresh?.ciphertext ?? null,
        refreshNonce: refresh?.nonce ?? null,
        refreshAuthTag: refresh?.authTag ?? null,
      },
      update: {
        encryptionVersion: version,
        ...(bot
          ? {
              encryptedBotToken: bot.ciphertext,
              botNonce: bot.nonce,
              botAuthTag: bot.authTag,
            }
          : {}),
        ...(user
          ? {
              encryptedUserToken: user.ciphertext,
              userNonce: user.nonce,
              userAuthTag: user.authTag,
            }
          : {}),
        ...(refresh
          ? {
              encryptedRefreshToken: refresh.ciphertext,
              refreshNonce: refresh.nonce,
              refreshAuthTag: refresh.authTag,
            }
          : {}),
      },
    });
  }

  /**
   * Validates workspace ownership/permission BEFORE decrypting and returning credentials.
   */
  async getCredentialsForWorkspace(
    userId: string,
    workspaceId: string
  ): Promise<DecryptedCredentials> {
    await permissionService.assertWorkspacePermission(userId, workspaceId, 'read');

    const installation = await prisma.slackInstallation.findFirst({
      where: { workspaceId, isRevoked: false },
      orderBy: { updatedAt: 'desc' },
      include: {
        workspace: { select: { id: true, teamId: true, teamName: true, isActive: true } },
        encryptedToken: true,
      },
    });

    if (!installation || !installation.encryptedToken) {
      throw new NotFoundError(
        `No active Slack installation found for workspace ${workspaceId}`
      );
    }

    if (installation.isRevoked) {
      throw new AppError(
        'Slack installation has been revoked; please reconnect the workspace',
        401,
        'TOKEN_REVOKED'
      );
    }

    const tokenRow = installation.encryptedToken;
    const version = tokenRow.encryptionVersion;

    const botToken =
      tokenRow.encryptedBotToken && tokenRow.botNonce && tokenRow.botAuthTag
        ? encryptionService.decrypt({
            ciphertext: tokenRow.encryptedBotToken,
            nonce: tokenRow.botNonce,
            authTag: tokenRow.botAuthTag,
            version,
          })
        : null;

    const userToken =
      tokenRow.encryptedUserToken && tokenRow.userNonce && tokenRow.userAuthTag
        ? encryptionService.decrypt({
            ciphertext: tokenRow.encryptedUserToken,
            nonce: tokenRow.userNonce,
            authTag: tokenRow.userAuthTag,
            version,
          })
        : null;

    const refreshToken =
      tokenRow.encryptedRefreshToken && tokenRow.refreshNonce && tokenRow.refreshAuthTag
        ? encryptionService.decrypt({
            ciphertext: tokenRow.encryptedRefreshToken,
            nonce: tokenRow.refreshNonce,
            authTag: tokenRow.refreshAuthTag,
            version,
          })
        : null;

    return {
      installationId: installation.id,
      workspaceId: installation.workspace.id,
      teamId: installation.workspace.teamId,
      teamName: installation.workspace.teamName,
      botToken,
      userToken,
      refreshToken,
      tokenExpiry: installation.tokenExpiry,
      botScopes: asStringArray(installation.botScopes),
      userScopes: asStringArray(installation.userScopes),
    };
  }

  async deleteTokensForWorkspace(workspaceId: string): Promise<void> {
    const installations = await prisma.slackInstallation.findMany({
      where: { workspaceId },
      select: { id: true },
    });
    const ids = installations.map((i) => i.id);
    if (ids.length === 0) return;

    await prisma.$transaction([
      prisma.encryptedToken.deleteMany({
        where: { installationId: { in: ids } },
      }),
      prisma.slackInstallation.updateMany({
        where: { id: { in: ids } },
        data: { isRevoked: true },
      }),
    ]);
  }
}

export const tokenRepository = new TokenRepository();
