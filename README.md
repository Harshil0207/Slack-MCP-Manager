# Multi-Workspace Slack MCP Manager

A production-oriented MCP Gateway, Next.js SaaS Dashboard, and Electron Desktop App that connects **Claude AI** to multiple independent **Slack workspaces** simultaneously through a single custom MCP server.

## Architecture

- **MCP Transports**: Both local `stdio` (`apps/backend/dist/mcp/stdio.js`) and remote `Streamable HTTP` (`POST/GET /mcp`).
- **Token Vault**: AES-256-GCM encryption with unique 96-bit nonces and key versioning (`VAULT_ACTIVE_KEY_VERSION`). Claude never sees Slack tokens.
- **Multi-Workspace Router**: Resolves workspace IDs, checks RBAC permissions, enforces per-workspace Redis rate limits, and executes concurrent read/search operations with `Promise.allSettled`.
- **Database**: PostgreSQL + Prisma ORM (`packages/database`) with Row-Level Security (`packages/database/prisma/rls.sql`).
- **Frontend & Desktop**: Next.js 15 App Router + Tailwind CSS + TanStack Query (`apps/frontend`), wrapped in Electron (`apps/desktop`).

## Quick Start (Local Development)

1. Copy `.env.example` to `.env` and fill in your Slack App credentials (`SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET`) and a 64-hex-char `VAULT_ENCRYPTION_KEY_V1`.
2. Start PostgreSQL and Redis:
   ```bash
   docker compose up -d postgres redis
   ```
3. Install dependencies, generate Prisma client, and run migrations:
   ```bash
   npm install
   npm run db:generate
   npm --workspace=@slack-mcp/database run migrate:dev
   ```
4. Build and test:
   ```bash
   npm run build
   npm test
   ```
5. Start backend, frontend, and desktop app:
   ```bash
   npm run dev:backend
   npm run dev:frontend
   npm run dev:desktop
   ```

## Connecting Claude Desktop (Local stdio)

Add to `%APPDATA%\Claude\claude_desktop_config.json` (Windows) or `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS):

```json
{
  "mcpServers": {
    "slack-multi-workspace": {
      "command": "node",
      "args": [
        "C:/Users/harsh/.gemini/antigravity/scratch/slack-mcp-manager/apps/backend/dist/mcp/stdio.js"
      ],
      "env": {
        "DATABASE_URL": "postgresql://postgres:postgres@localhost:5432/slack_mcp_manager?schema=public",
        "REDIS_URL": "redis://localhost:6379",
        "VAULT_ENCRYPTION_KEY_V1": "<YOUR_64_HEX_KEY>"
      }
    }
  }
}
```
