import { Router, type Request, type Response, type NextFunction } from 'express';
import {
  UpdateMemberPermissionsSchema,
  UpdateWorkspaceStatusSchema,
  type WorkspacePermission,
  type WorkspaceRole,
} from '@slack-mcp/shared';
import { requireAuth } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { workspaceService } from './workspace.service.js';
import { slackOAuthService } from '../oauth/oauth.service.js';
import { permissionService } from '../permissions/permission.service.js';

export const workspaceRouter = Router();
workspaceRouter.use(requireAuth);

workspaceRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const includeInactive = req.query.includeInactive === 'true';
    const data = await workspaceService.listWorkspaces(req.user!.userId, includeInactive);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
});

workspaceRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await workspaceService.getWorkspace(req.user!.userId, String(req.params.id));
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
});

workspaceRouter.post('/connect', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { url, state } = await slackOAuthService.createAuthorizationUrl(req.user!.userId);
    res.json({ ok: true, data: { authorizationUrl: url, state } });
  } catch (err) {
    next(err);
  }
});

workspaceRouter.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await workspaceService.disconnectWorkspace(req.user!.userId, String(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

workspaceRouter.patch(
  '/:id/status',
  validateBody(UpdateWorkspaceStatusSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await workspaceService.setWorkspaceStatus(
        req.user!.userId,
        String(req.params.id),
        req.body.isActive
      );
      res.json({ ok: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

workspaceRouter.get('/:id/health', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await workspaceService.checkWorkspaceHealth(
      req.user!.userId,
      String(req.params.id)
    );
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
});

workspaceRouter.patch(
  '/:id/permissions',
  validateBody(UpdateMemberPermissionsSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await permissionService.updateMemberPermissions(
        req.user!.userId,
        String(req.params.id),
        req.user!.userId,
        req.body.role as WorkspaceRole,
        req.body.permissions as WorkspacePermission[] | undefined
      );
      res.json({ ok: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);
