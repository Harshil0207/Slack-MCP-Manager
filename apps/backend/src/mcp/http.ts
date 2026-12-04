import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { prisma } from '@slack-mcp/database';
import { getEnv } from '../config/env.js';
import { verifyJwtToken, extractTokenFromRequest } from '../middleware/auth.js';
import { createSlackMcpServer } from './server.js';
import { logger } from '../config/logger.js';

interface ActiveSession {
  userId: string;
  transport: StreamableHTTPServerTransport;
}

const activeSessions = new Map<string, ActiveSession>();

export function mountMcpHttpEndpoint(app: Express): void {
  app.all('/mcp', async (req: Request, res: Response) => {
    try {
      const token = extractTokenFromRequest(req);
      if (!token) {
        res.status(401).json({
          jsonrpc: '2.0',
          error: { code: -32001, message: 'Missing MCP Bearer authentication token' },
          id: null,
        });
        return;
      }

      const env = getEnv();
      const authUser = verifyJwtToken(token, env.MCP_API_TOKEN_SECRET);
      const sessionId = req.headers['mcp-session-id'];

      if (typeof sessionId === 'string' && activeSessions.has(sessionId)) {
        const existing = activeSessions.get(sessionId)!;
        if (existing.userId !== authUser.userId) {
          res.status(403).json({
            jsonrpc: '2.0',
            error: { code: -32003, message: 'MCP session belongs to another user' },
            id: null,
          });
          return;
        }
        await prisma.mcpSession
          .update({
            where: { sessionIdentifier: sessionId },
            data: { lastActivityAt: new Date() },
          })
          .catch(() => {});
        await existing.transport.handleRequest(req, res, req.body);
        return;
      }

      // Create new Streamable HTTP session isolated to authUser.userId
      const newSessionId = crypto.randomUUID();
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => newSessionId,
        onsessioninitialized: async (sid) => {
          activeSessions.set(sid, { userId: authUser.userId, transport });
          await prisma.mcpSession
            .create({
              data: {
                userId: authUser.userId,
                sessionIdentifier: sid,
                transportMode: 'STREAMABLE_HTTP',
                status: 'ACTIVE',
              },
            })
            .catch(() => {});
        },
      });

      transport.onclose = () => {
        activeSessions.delete(newSessionId);
        prisma.mcpSession
          .update({
            where: { sessionIdentifier: newSessionId },
            data: { status: 'EXPIRED' },
          })
          .catch(() => {});
      };

      const mcpServer = createSlackMcpServer(authUser.userId);
      await mcpServer.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      logger.error('MCP HTTP transport error', {
        error: err instanceof Error ? err.message : 'Unknown error',
      });
      if (!res.headersSent) {
        res.status(401).json({
          jsonrpc: '2.0',
          error: { code: -32001, message: 'Unauthorized or invalid MCP request' },
          id: null,
        });
      }
    }
  });
}

export function getActiveMcpSessionCount(): number {
  return activeSessions.size;
}
