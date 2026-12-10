import { Router, type CookieOptions, type Request, type Response, type NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { LoginSchema, RegisterSchema } from '@slack-mcp/shared';
import { validateBody } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { authService } from './auth.service.js';
import { getEnv } from '../../config/env.js';

export const authRouter = Router();

function authCookieOptions(): CookieOptions {
  const isProd = getEnv().NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
  };
}

function setAuthCookie(res: Response, token: string): void {
  const payload = jwt.decode(token, { complete: true })?.payload;
  const expires = typeof payload === 'object' && typeof payload.exp === 'number'
    ? new Date(payload.exp * 1000)
    : undefined;
  res.cookie('slack_mcp_token', token, {
    ...authCookieOptions(),
    expires,
  });
}

authRouter.post(
  '/register',
  validateBody(RegisterSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email, password, name } = req.body;
      const result = await authService.register(email, password, name);
      setAuthCookie(res, result.token);
      res.status(201).json({ ok: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/login',
  validateBody(LoginSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email, password } = req.body;
      const result = await authService.login(email, password);
      setAuthCookie(res, result.token);
      res.json({ ok: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post('/logout', (_req: Request, res: Response) => {
  res.clearCookie('slack_mcp_token', authCookieOptions());
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const profile = await authService.getProfile(req.user!.userId);
    res.json({ ok: true, data: profile });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/mcp-token', requireAuth, (req: Request, res: Response) => {
  const token = authService.generateMcpToken({
    id: req.user!.userId,
    email: req.user!.email,
    name: req.user!.name,
  });
  res.json({ ok: true, data: { mcpToken: token } });
});
