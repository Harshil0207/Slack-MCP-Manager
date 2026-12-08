import { asStringArray } from '../../config/json.js';
import { prisma, withUserContext } from '@slack-mcp/database';
import {
  NotFoundError,
  type WorkspacePermission,
  type WorkspaceRole,
  type WorkspaceSummary,
} from '@slack-mcp/shared';
import { permissionService } from '../permissions/permission.service.js';
import { tokenRepository } from '../vault/token.repository.js';
import { auditService } from '../audit/audit.service.js';
import { WebClient } from '@slack/web-api';

export class WorkspaceService {
  async listWorkspaces(userId: string, includeInactive = false): Promise<WorkspaceSummary[]> {
    const memberships = await withUserContext(userId, (tx) =>
      tx.workspaceMember.findMany({
        where: {
          userId,
          ...(includeInactive ? {} : { workspace: { isActive: true } }),
        },
        include: {
          workspace: {
            include: {
              installations: {
                orderBy: { updatedAt: 'desc' },
                take: 1,
                select: {
                  botScopes: true,
                  userScopes: true,
                  isRevoked: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      })
    );

    return memberships.map((m) => {
      const inst = m.workspace.installations[0];
      return {
        id: m.workspace.id,
        teamId: m.workspace.teamId,
        teamName: m.workspace.teamName,
        teamDomain: m.workspace.teamDomain,
        iconUrl: m.workspace.iconUrl,
        isActive: m.workspace.isActive,
        healthStatus: m.workspace.healthStatus,
        lastHealthCheckAt: m.workspace.lastHealthCheckAt?.toISOString() ?? null,
        botScopes: asStringArray(inst?.botScopes),
        userScopes: asStringArray(inst?.userScopes),
        isRevoked: inst?.isRevoked ?? true,
        role: m.role as WorkspaceRole,
        permissions: asStringArray(m.permissions) as WorkspacePermission[],
        createdAt: m.workspace.createdAt.toISOString(),
        updatedAt: m.workspace.updatedAt.toISOString(),
      };
    });
  }

  async getWorkspace(userId: string, workspaceId: string): Promise<WorkspaceSummary> {
    await permissionService.assertWorkspacePermission(userId, workspaceId, 'read');
    const all = await this.listWorkspaces(userId, true);
    const found = all.find((w) => w.id === workspaceId);
    if (!found) {
      throw new NotFoundError(`Workspace ${workspaceId} not found`);
    }
    return found;
  }

  async setWorkspaceStatus(userId: string, workspaceId: string, isActive: boolean) {
    await permissionService.assertWorkspacePermission(userId, workspaceId, 'admin');
    const updated = await prisma.workspace.update({
      where: { id: workspaceId },
      data: { isActive },
    });
    await auditService.log({
      userId,
      workspaceId,
      action: isActive ? 'workspace.enabled' : 'workspace.disabled',
      status: 'SUCCESS',
    });
    return updated;
  }

  async disconnectWorkspace(userId: string, workspaceId: string): Promise<void> {
    await permissionService.assertWorkspacePermission(userId, workspaceId, 'admin');

    // Best-effort Slack token revocation
    try {
      const creds = await tokenRepository.getCredentialsForWorkspace(userId, workspaceId);
      if (creds.botToken) {
        const client = new WebClient(creds.botToken);
        await client.auth.revoke();
      }
    } catch {
      // Continue deleting local encrypted credentials even if Slack revoke fails
    }

    await tokenRepository.deleteTokensForWorkspace(workspaceId);
    await prisma.workspace.update({
      where: { id: workspaceId },
      data: { isActive: false, healthStatus: 'disconnected' },
    });

    await auditService.log({
      userId,
      workspaceId,
      action: 'workspace.disconnected',
      status: 'SUCCESS',
    });
  }

  async checkWorkspaceHealth(userId: string, workspaceId: string) {
    await permissionService.assertWorkspacePermission(userId, workspaceId, 'read');
    try {
      const creds = await tokenRepository.getCredentialsForWorkspace(userId, workspaceId);
      if (!creds.botToken) {
        throw new Error('Missing bot token');
      }
      const client = new WebClient(creds.botToken);
      const res = await client.auth.test();
      const healthy = Boolean(res.ok);

      await prisma.workspace.update({
        where: { id: workspaceId },
        data: {
          healthStatus: healthy ? 'healthy' : 'unhealthy',
          lastHealthCheckAt: new Date(),
        },
      });

      return {
        workspaceId,
        teamId: creds.teamId,
        teamName: creds.teamName,
        status: healthy ? 'healthy' : 'unhealthy',
        checkedAt: new Date().toISOString(),
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Health check failed';
      await prisma.workspace.update({
        where: { id: workspaceId },
        data: {
          healthStatus: 'error',
          lastHealthCheckAt: new Date(),
        },
      });
      return {
        workspaceId,
        status: 'error',
        error: msg,
        checkedAt: new Date().toISOString(),
      };
    }
  }
}

export const workspaceService = new WorkspaceService();
