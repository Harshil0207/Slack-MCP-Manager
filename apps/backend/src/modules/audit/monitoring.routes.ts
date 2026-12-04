import { Router, type Request, type Response, type NextFunction } from 'express';
import { prisma } from '@slack-mcp/database';
import { requireAuth } from '../../middleware/auth.js';
import { auditService } from './audit.service.js';
import { MCP_TOOL_CATALOG } from '../../mcp/tool-catalog.js';
import { getActiveMcpSessionCount } from '../../mcp/http.js';
import { getRedis } from '../../config/redis.js';

export const monitoringRouter = Router();

monitoringRouter.get('/health', async (_req: Request, res: Response) => {
  let dbOk = false;
  let redisOk = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbOk = true;
  } catch {
    dbOk = false;
  }
  try {
    await getRedis().ping();
    redisOk = true;
  } catch {
    redisOk = false;
  }

  const healthy = dbOk;
  res.status(healthy ? 200 : 503).json({
    ok: healthy,
    data: {
      status: healthy ? 'healthy' : 'degraded',
      database: dbOk ? 'connected' : 'disconnected',
      redis: redisOk ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    },
  });
});

monitoringRouter.get('/activity', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await auditService.listForUser(req.user!.userId, {
      workspaceId: typeof req.query.workspaceId === 'string' ? req.query.workspaceId : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      toolName: typeof req.query.toolName === 'string' ? req.query.toolName : undefined,
      limit: req.query.limit ? Number(req.query.limit) : 50,
    });
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
});

monitoringRouter.get('/analytics', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const days = req.query.days ? Number(req.query.days) : 7;
    const data = await auditService.getAnalytics(req.user!.userId, days);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
});

monitoringRouter.get('/mcp/tools', requireAuth, (_req: Request, res: Response) => {
  res.json({ ok: true, data: MCP_TOOL_CATALOG });
});

monitoringRouter.get('/mcp/status', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const sessions = await prisma.mcpSession.findMany({
      where: { userId: req.user!.userId, status: 'ACTIVE' },
      orderBy: { lastActivityAt: 'desc' },
      take: 10,
    });
    res.json({
      ok: true,
      data: {
        status: 'online',
        transports: ['streamable-http', 'stdio'],
        activeHttpSessions: getActiveMcpSessionCount(),
        toolCount: MCP_TOOL_CATALOG.length,
        recentSessions: sessions,
      },
    });
  } catch (err) {
    next(err);
  }
});
