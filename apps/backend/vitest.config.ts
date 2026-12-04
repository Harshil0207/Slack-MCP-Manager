import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/slack_mcp_test',
      REDIS_URL: 'redis://localhost:6379',
      JWT_SECRET: 'test-jwt-secret-key-at-least-32-chars-long',
      MCP_API_TOKEN_SECRET: 'test-mcp-secret-key-at-least-32-chars-long',
      VAULT_ACTIVE_KEY_VERSION: '1',
      VAULT_ENCRYPTION_KEY_V1: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      VAULT_ENCRYPTION_KEY_V2: 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210',
      SLACK_CLIENT_ID: 'test-client-id',
      SLACK_CLIENT_SECRET: 'test-client-secret',
    },
  },
});
