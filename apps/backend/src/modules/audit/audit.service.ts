import { prisma, Prisma, withUserContext } from '@slack-mcp/database';

export interface LogAuditInput {
  userId?: string | null;
  workspaceId?: string | null;
  action: string;
  toolName?: string | null;
  status: 'SUCCESS' | 'FAILURE' | 'PARTIAL';
  durationMs?: number;
  metadata?: Record<string, unknown>;
}

export class AuditService {
  async log(input: LogAuditInput): Promise<void> {
    try {
      await prisma.auditLog.create({
        data: {
          userId: input.userId ?? null,
          workspaceId: input.workspaceId ?? null,
          action: input.action,
          toolName: input.toolName ?? null,
          status: input.status,
          durationMs: input.durationMs ?? null,
          metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
        },
      });
    } catch {
      // Never crash primary request flow if audit logging fails
    }
  }

  async listForUser(
    userId: string,
    opts: { workspaceId?: string; status?: string; toolName?: string; limit?: number } = {}
  ) {
    const limit = Math.min(opts.limit ?? 50, 200);
    return withUserContext(userId, (tx) =>
      tx.auditLog.findMany({
        where: {
          userId,
          ...(opts.workspaceId ? { workspaceId: opts.workspaceId } : {}),
          ...(opts.status ? { status: opts.status as 'SUCCESS' | 'FAILURE' | 'PARTIAL' } : {}),
          ...(opts.toolName ? { toolName: opts.toolName } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        include: {
          workspace: { select: { id: true, teamName: true, teamId: true } },
        },
      })
    );
  }

  async getAnalytics(userId: string, days = 7) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const logs = await withUserContext(userId, (tx) =>
      tx.auditLog.findMany({
        where: { userId, createdAt: { gte: since } },
        select: { status: true, toolName: true, durationMs: true, createdAt: true },
      })
    );

    const total = logs.length;
    const succeeded = logs.filter((l) => l.status === 'SUCCESS').length;
    const failed = logs.filter((l) => l.status === 'FAILURE').length;
    const partial = logs.filter((l) => l.status === 'PARTIAL').length;
    const durations = logs.map((l) => l.durationMs).filter((d): d is number => d !== null);
    const avgDurationMs =
      durations.length > 0
        ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
        : 0;

    const byTool: Record<string, { total: number; success: number; failure: number }> = {};
    for (const log of logs) {
      const key = log.toolName ?? 'rest_api';
      if (!byTool[key]) byTool[key] = { total: 0, success: 0, failure: 0 };
      byTool[key]!.total += 1;
      if (log.status === 'SUCCESS') byTool[key]!.success += 1;
      if (log.status === 'FAILURE') byTool[key]!.failure += 1;
    }

    return {
      days,
      totalRequests: total,
      succeeded,
      failed,
      partial,
      avgDurationMs,
      byTool,
    };
  }
}

export const auditService = new AuditService();
