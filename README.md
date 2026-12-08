# Multi-Workspace Slack MCP Manager

A production-oriented MCP Gateway, Next.js SaaS Dashboard, and Electron Desktop App that connects **Claude AI** to multiple independent **Slack workspaces** simultaneously through a single custom MCP server.

## Architecture

- **MCP Transports**: Both local `stdio` (`apps/backend/dist/mcp/stdio.js`) and remote `Streamable HTTP` (`POST/GET /mcp`).
- **Token Vault**: AES-256-GCM encryption with unique 96-bit nonces and key versioning (`VAULT_ACTIVE_KEY_VERSION`). Claude never sees Slack tokens.
- **Multi-Workspace Router**: Resolves workspace IDs, checks RBAC permissions, enforces per-workspace in-memory rate limits, and executes concurrent read/search operations with `Promise.allSettled`.
- **Database**: embedded SQLite via Prisma ORM (`packages/database`). A single local file, nothing to install; no Redis or Postgres needed.
- **Frontend & Desktop**: Next.js 15 App Router + Tailwind CSS + TanStack Query (`apps/frontend`), wrapped in Electron (`apps/desktop`).

## Quick Start (Local Development)

1. Create a `.env` in the repo root with `DATABASE_URL="file:./dev.db"`, `JWT_SECRET`, `MCP_API_TOKEN_SECRET`, a 64-hex-char `VAULT_ENCRYPTION_KEY_V1`, and (to connect Slack) `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET`, `SLACK_REDIRECT_URI` (must be HTTPS).
2. (No database server to start: SQLite is built in.)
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
