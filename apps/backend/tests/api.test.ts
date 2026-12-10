import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { prisma } from '@slack-mcp/database';

describe('Express REST & MCP HTTP Security Integration', () => {
  const app = createApp();

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated requests to protected workspace endpoints', async () => {
    const res = await request(app).get('/api/workspaces');
    expect(res.status).toBe(401);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('validates registration payloads with Zod', async () => {
    const res = await request(app).post('/api/auth/register').send({
      email: 'not-an-email',
      password: '123',
      name: '',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('persists the dashboard cookie until the issued session token expires', async () => {
    const user = { id: 'user-1', email: 'dev@example.com', name: 'Dev' };
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(null);
    vi.spyOn(prisma.user, 'create').mockResolvedValue(user as never);

    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: user.email, name: user.name, password: 'test-password-123' });

    expect(res.status).toBe(201);
    const token = jwt.verify(res.body.data.token, process.env.JWT_SECRET!) as jwt.JwtPayload;
    expect(res.headers['set-cookie']).toEqual([
      expect.stringContaining(`Expires=${new Date(token.exp! * 1000).toUTCString()}`),
    ]);
  });

  it('answers malformed JSON with 400, not 500', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  it('answers unknown API routes with JSON 404', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('rejects unauthenticated requests to /mcp Streamable HTTP endpoint', async () => {
    const res = await request(app).post('/mcp').send({
      jsonrpc: '2.0',
      method: 'tools/list',
      id: 1,
    });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe(-32001);
  });

  it('returns all 21 MCP tools from GET /api/mcp/tools when authenticated', async () => {
    const token = jwt.sign(
      { email: 'dev@example.com', name: 'Dev' },
      process.env.JWT_SECRET!,
      { subject: '00000000-0000-0000-0000-000000000001' }
    );

    const res = await request(app)
      .get('/api/mcp/tools')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.data).toHaveLength(21);
  });

  it('reports health status on GET /api/health', async () => {
    vi.spyOn(prisma, '$queryRaw').mockResolvedValue([1] as never);
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.data.database).toBe('connected');
  });
});
