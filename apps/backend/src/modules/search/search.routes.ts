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
