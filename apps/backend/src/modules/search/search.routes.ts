import { z } from 'zod';
import { Router, type Request, type Response, type NextFunction } from 'express';
import { MultiWorkspaceSearchSchema, SingleWorkspaceSearchSchema } from '@slack-mcp/shared';
import { requireAuth } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { unifiedSearchService } from './search.service.js';

export const searchRouter = Router();
searchRouter.use(requireAuth);

searchRouter.post(
  '/messages',
  validateBody(SingleWorkspaceSearchSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { workspaceId, ...queryInput } = req.body;
      const data = await unifiedSearchService.searchWorkspace(
        req.user!.userId,
        workspaceId,
        queryInput
      );
      res.json({ ok: true, data });
    } catch (err) {
      next(err);
    }
  }
);

searchRouter.post(
  '/all-workspaces',
  validateBody(MultiWorkspaceSearchSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { workspaceIds, ...queryInput } = req.body;
      const data = await unifiedSearchService.searchAllWorkspaces(
        req.user!.userId,
        workspaceIds,
        queryInput
      );
      res.json({ ok: true, data });
    } catch (err) {
      next(err);
    }
  }
);

const LatestByUserSchema = z.object({
  entries: z
    .array(
      z.object({
        workspaceId: z.string().uuid(),
        user: z.string().trim().min(1).max(100),
      })
    )
    .min(1)
    .max(20),
});

/** Newest message from a named person in each selected workspace. */
searchRouter.post(
  '/latest',
  validateBody(LatestByUserSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.userId;
      const results = await Promise.all(
        (req.body.entries as { workspaceId: string; user: string }[]).map(async (e) => {
          try {
            const data = await unifiedSearchService.searchWorkspace(userId, e.workspaceId, {
              query: '',
              user: e.user,
              count: 1,
            });
            return {
              workspaceId: e.workspaceId,
              workspaceName: data.workspaceName,
              user: e.user,
              message: data.messages[0] ?? null,
              error: null as string | null,
            };
          } catch (err) {
            return {
              workspaceId: e.workspaceId,
              workspaceName: '',
              user: e.user,
              message: null,
              error: err instanceof Error ? err.message : 'Request failed',
            };
          }
        })
      );
      res.json({ ok: true, data: results });
    } catch (err) {
      next(err);
    }
  }
);
