import { asStringArray } from '../../config/json.js';
import { prisma, withUserContext } from '@slack-mcp/database';
import {
  ForbiddenError,
  NotFoundError,
  ROLE_DEFAULT_PERMISSIONS,
  type WorkspacePermission,
  type WorkspaceRole,
} from '@slack-mcp/shared';

export class PermissionService {
  async assertWorkspacePermission(
    userId: string,
    workspaceId: string,
    required: WorkspacePermission
  ): Promise<{ role: WorkspaceRole; permissions: WorkspacePermission[] }> {
    const member = await withUserContext(userId, (tx) =>
      tx.workspaceMember.findUnique({
        where: { userId_workspaceId: { userId, workspaceId } },
        include: { workspace: { select: { id: true, isActive: true } } },
      })
    );

    if (!member) {
      throw new NotFoundError(`Workspace ${workspaceId} not found or access denied`);
    }

    if (!member.workspace.isActive && required !== 'admin') {
      throw new ForbiddenError('This workspace is currently disabled');
    }

    const effectivePermissions = new Set<WorkspacePermission>(
      asStringArray(member.permissions).length > 0
        ? (asStringArray(member.permissions) as WorkspacePermission[])
        : (ROLE_DEFAULT_PERMISSIONS[member.role as WorkspaceRole] ?? [])
    );

    if (!effectivePermissions.has(required)) {
      throw new ForbiddenError(
        `Missing '${required}' permission on workspace ${workspaceId}`
      );
    }

    return {
      role: member.role as WorkspaceRole,
      permissions: Array.from(effectivePermissions),
    };
  }

  async getAuthorizedWorkspaceIds(
    userId: string,
    required: WorkspacePermission = 'read',
    filterIds?: string[]
  ): Promise<string[]> {
    const memberships = await withUserContext(userId, (tx) =>
      tx.workspaceMember.findMany({
        where: {
          userId,
          ...(filterIds && filterIds.length > 0 ? { workspaceId: { in: filterIds } } : {}),
          workspace: { isActive: true },
        },
        select: { workspaceId: true, role: true, permissions: true },
      })
    );

    return memberships
      .filter((m) => {
        const effective = new Set<WorkspacePermission>(
          asStringArray(m.permissions).length > 0
            ? (asStringArray(m.permissions) as WorkspacePermission[])
            : (ROLE_DEFAULT_PERMISSIONS[m.role as WorkspaceRole] ?? [])
        );
        return effective.has(required);
      })
      .map((m) => m.workspaceId);
  }

  async updateMemberPermissions(
    actorUserId: string,
    workspaceId: string,
    targetUserId: string,
    role: WorkspaceRole,
    permissions?: WorkspacePermission[]
  ) {
    const existing = await prisma.workspaceMember.findUnique({
      where: { userId_workspaceId: { userId: actorUserId, workspaceId } },
    });
    if (!existing) {
      throw new NotFoundError(`Workspace ${workspaceId} not found or access denied`);
    }
    if (existing.role !== 'OWNER') {
      await this.assertWorkspacePermission(actorUserId, workspaceId, 'admin');
    }

    const finalPermissions = permissions ?? ROLE_DEFAULT_PERMISSIONS[role];
    return prisma.workspaceMember.update({
      where: { userId_workspaceId: { userId: targetUserId, workspaceId } },
      data: { role, permissions: finalPermissions },
    });
  }
}

export const permissionService = new PermissionService();
