import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { UnauthorizedError } from '@slack-mcp/shared';
import { getEnv } from '../config/env.js';

export interface AuthUser {
  userId: string;
  email: string;
  name: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function extractTokenFromRequest(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieToken = req.cookies?.['slack_mcp_token'];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  return null;
}

export function verifyJwtToken(token: string, secret: string): AuthUser {
  try {
    const decoded = jwt.verify(token, secret) as jwt.JwtPayload;
    if (!decoded.sub || typeof decoded.email !== 'string') {
      throw new UnauthorizedError('Invalid token payload');
    }
    return {
      userId: decoded.sub,
      email: decoded.email,
      name: typeof decoded.name === 'string' ? decoded.name : 'User',
    };
  } catch {
    throw new UnauthorizedError('Invalid or expired authentication token');
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractTokenFromRequest(req);
  if (!token) {
    next(new UnauthorizedError('Authentication token is required'));
    return;
  }
  try {
    const env = getEnv();
    req.user = verifyJwtToken(token, env.JWT_SECRET);
    next();
  } catch (err) {
    next(err);
  }
}
