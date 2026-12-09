import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { getEnv } from './config/env.js';
import { errorHandler } from './middleware/error-handler.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { workspaceRouter } from './modules/workspaces/workspace.routes.js';
import { oauthRouter } from './modules/oauth/oauth.routes.js';
import { searchRouter } from './modules/search/search.routes.js';
import { monitoringRouter } from './modules/audit/monitoring.routes.js';
import { mountMcpHttpEndpoint } from './mcp/http.js';

export function createApp(): Express {
  const app = express();
  const env = getEnv();

  app.use(
    helmet({
      contentSecurityPolicy: false,
    })
  );
  const allowedOrigins = env.FRONTEND_URL.split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  app.use(
    cors({
      origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  // REST API routes
  app.use('/api/auth', authRouter);
  app.use('/api/workspaces', workspaceRouter);
  app.use('/api/slack/oauth', oauthRouter);
  app.use('/api/search', searchRouter);
  app.use('/api', monitoringRouter);

  // Remote MCP Streamable HTTP endpoint (protocol-handled, not plain REST)
  mountMcpHttpEndpoint(app);

  // Unknown API routes answer with JSON, like every other API response
  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'API route not found' } });
  });

  // Centralized error handling
  app.use(errorHandler);

  return app;
}
