import { Router, type Request, type Response, type NextFunction } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { slackOAuthService } from './oauth.service.js';
import { getEnv } from '../../config/env.js';

export const oauthRouter = Router();

oauthRouter.get('/start', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { url, state } = await slackOAuthService.createAuthorizationUrl(req.user!.userId);
    if (req.query.format === 'json') {
      res.json({ ok: true, data: { url, state } });
      return;
    }
    res.redirect(url);
  } catch (err) {
    next(err);
  }
});

oauthRouter.get('/callback', async (req: Request, res: Response) => {
  const frontendUrl = getEnv().FRONTEND_URL.split(',')[0]!.trim();
  try {
    const result = await slackOAuthService.handleCallback({
      code: typeof req.query.code === 'string' ? req.query.code : undefined,
      state: typeof req.query.state === 'string' ? req.query.state : undefined,
      error: typeof req.query.error === 'string' ? req.query.error : undefined,
    });
    res.redirect(`${frontendUrl}/workspaces?connected=${encodeURIComponent(result.teamId)}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'OAuth failed';
    res.redirect(`${frontendUrl}/workspaces?error=${encodeURIComponent(message)}`);
  }
});
