import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AppError, ForbiddenError } from '@slack-mcp/shared';
import { WorkspaceRouter } from '../src/modules/router/workspace-router.service.js';
import { permissionService } from '../src/modules/permissions/permission.service.js';
import { tokenRepository } from '../src/modules/vault/token.repository.js';
import { auditService } from '../src/modules/audit/audit.service.js';

describe('WorkspaceRouter (Multi-Workspace Isolation & Partial Failures)', () => {
  const router = new WorkspaceRouter();

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(auditService, 'log').mockResolvedValue();
    vi.spyOn(
      router as unknown as { enforceWorkspaceRateLimit: (id: string) => Promise<void> },
      'enforceWorkspaceRateLimit'
    ).mockResolvedValue();
  });

  it('routes single-workspace execution with isolated credentials per workspace', async () => {
    vi.spyOn(permissionService, 'assertWorkspacePermission').mockResolvedValue({
      role: 'OWNER',
      permissions: ['read', 'search', 'write', 'delete', 'admin'],
    });

    const getCredsSpy = vi.spyOn(tokenRepository, 'getCredentialsForWorkspace');
    getCredsSpy.mockImplementation(async (_userId, wsId) => ({
      installationId: `inst-${wsId}`,
      workspaceId: wsId,
      teamId: `T-${wsId}`,
      teamName: `Workspace ${wsId}`,
      botToken: `xoxb-token-for-${wsId}`,
      userToken: `xoxp-token-for-${wsId}`,
      refreshToken: null,
      tokenExpiry: null,
      botScopes: ['chat:write'],
      userScopes: ['search:read'],
    }));

    const usedTokens: string[] = [];
    await router.executeSingle('user-1', 'ws-A', 'write', 'test.send', async (ctx) => {
      usedTokens.push(ctx.botToken);
      return true;
    });
    await router.executeSingle('user-1', 'ws-B', 'write', 'test.send', async (ctx) => {
      usedTokens.push(ctx.botToken);
      return true;
    });

    expect(usedTokens).toEqual(['xoxb-token-for-ws-A', 'xoxb-token-for-ws-B']);
  });

  it('enforces workspace permissions and blocks unauthorized write attempts', async () => {
    vi.spyOn(permissionService, 'assertWorkspacePermission').mockRejectedValue(
      new ForbiddenError("Missing 'write' permission")
    );

    await expect(
      router.executeSingle('user-viewer', 'ws-A', 'write', 'test.send', async () => true)
    ).rejects.toThrow(ForbiddenError);
  });

  it('handles partial failures across 3 workspaces without failing the entire operation', async () => {
    vi.spyOn(permissionService, 'getAuthorizedWorkspaceIds').mockResolvedValue([
      'ws-1',
      'ws-2',
      'ws-3',
    ]);
    vi.spyOn(permissionService, 'assertWorkspacePermission').mockResolvedValue({
      role: 'OWNER',
      permissions: ['read', 'search'],
    });

    vi.spyOn(tokenRepository, 'getCredentialsForWorkspace').mockImplementation(
      async (_userId, wsId) => {
        if (wsId === 'ws-2') {
          throw new AppError('Slack token revoked', 401, 'TOKEN_REVOKED');
        }
        return {
          installationId: `inst-${wsId}`,
          workspaceId: wsId,
          teamId: `T-${wsId}`,
          teamName: `Team ${wsId}`,
          botToken: `xoxb-${wsId}`,
          userToken: `xoxp-${wsId}`,
          refreshToken: null,
          tokenExpiry: null,
          botScopes: ['channels:read'],
          userScopes: ['search:read'],
        };
      }
    );

    const outcome = await router.executeMany(
      'user-1',
      undefined,
      'search',
      'test.multi',
      async (ctx) => [{ workspaceId: ctx.credentials.workspaceId, text: 'hello' }]
    );

    expect(outcome.queriedWorkspaces).toBe(3);
    expect(outcome.succeededWorkspaces).toBe(2);
    expect(outcome.failedWorkspaces).toBe(1);
    expect(outcome.results).toHaveLength(2);
    expect(outcome.errors[0]).toMatchObject({
      workspaceId: 'ws-2',
      code: 'TOKEN_REVOKED',
    });
  });
});
