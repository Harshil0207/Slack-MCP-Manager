# Complete PC Setup Guide — Multi-Workspace Slack MCP Manager

This guide walks anyone through setting up and running the **Multi-Workspace Slack MCP Manager** from scratch on a Windows PC (with notes for macOS/Linux).

---

## 1. Prerequisites

Install the following before starting:
- **Node.js 20+** (LTS or newer, with `npm`)
- **PostgreSQL 16+** (either via Docker Desktop, native Windows PostgreSQL, or a free cloud Postgres like [Neon](https://neon.tech))
- **Redis 7+** (either via Docker Desktop, portable `redis-server.exe`, or a free cloud Redis like [Upstash](https://upstash.com))
- **Claude Desktop** (for local `stdio` MCP)
- **Cloudflare Tunnel (`cloudflared`)** *(only needed if you want to enable Slack **Public Distribution** to connect multiple independent Slack workspaces from `localhost`)*

---

## 2. Install Dependencies & Configure Environment

1. Open PowerShell in the project root:
   ```powershell
   cd C:\Projects\slack-mcp-manager
   ```
2. Copy `.env.example` to `.env`:
   ```powershell
   copy .env.example .env
   ```
3. Generate a 64-hex-character encryption key for the AES-256-GCM Token Vault:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
4. Edit `.env` and set:
   - `DATABASE_URL` — your PostgreSQL connection string (e.g. `postgresql://postgres:YOUR_PASSWORD@localhost:5432/slack_mcp_manager?schema=public`)
   - `REDIS_URL` — your Redis URL (e.g. `redis://localhost:6379` or Upstash `rediss://default:...@...upstash.io:6379`)
   - `JWT_SECRET` — any 32+ character random string
   - `MCP_API_TOKEN_SECRET` — any 32+ character random string
   - `VAULT_ENCRYPTION_KEY_V1` — the 64-hex-character key generated above

5. Install all monorepo dependencies:
   ```powershell
   npm install
   ```
   *(If you plan to run the Electron desktop app and `npm` skipped Electron's postinstall script, download the binary once):*
   ```powershell
   $env:ELECTRON_SKIP_BINARY_DOWNLOAD=""
   node node_modules/electron/install.js
   ```

---

## 3. Start PostgreSQL & Redis + Run Migrations

### Option A: Using Docker Desktop
Make sure Docker Desktop is open and shows **Engine running**, then run:
```powershell
docker compose up -d postgres redis
```

### Option B: Without Docker (Native Postgres + Upstash/Cloud Redis)
Ensure your local PostgreSQL service is running (`Start-Service postgresql*`) and your `DATABASE_URL` and `REDIS_URL` in `.env` are configured.

### Run Prisma Generate & Migrations
```powershell
npm run db:generate
npm --workspace=@slack-mcp/database run migrate:dev
```
*(When prompted for a migration name, type `init` and press Enter.)*

---

## 4. Create & Configure the Slack App

1. Go to [api.slack.com/apps](https://api.slack.com/apps) → **Create New App** → **Pick features** (under *From scratch*).
2. Under **Bot Scopes**, add:
   - `channels:read`
   - `groups:read`
   - `channels:history`
   - `groups:history`
   - `chat:write`
   - `users:read`
   - `team:read`
3. Under **User Scopes**, add:
   - `search:read` *(required by Slack for `search.messages`)*
4. Finish creating the app.
5. Open **Basic Information** → **App Credentials** and copy:
   - **Client ID** → `SLACK_CLIENT_ID` in `.env`
   - **Client Secret** → `SLACK_CLIENT_SECRET` in `.env`
6. *(To connect multiple independent workspaces)* Start a local HTTPS tunnel to port `4000`:
   ```powershell
   winget install Cloudflare.cloudflared
   & "C:\Program Files (x86)\cloudflared\cloudflared.exe" tunnel --url http://localhost:4000
   ```
   Copy the `https://....trycloudflare.com` URL it prints.
7. In Slack **OAuth & Permissions → Redirect URLs**:
   - Remove any `http://localhost` URLs (Slack requires HTTPS for Public Distribution).
   - Add `https://YOUR-TUNNEL-URL.trycloudflare.com/api/slack/oauth/callback` and click **Save URLs**.
   - *(Optional)* Click **Opt In** under **Proof Key for Code Exchange (PKCE)**.
8. Set `SLACK_REDIRECT_URI="https://YOUR-TUNNEL-URL.trycloudflare.com/api/slack/oauth/callback"` in `.env`.
9. In Slack **Manage Distribution**:
   - Expand **Remove Hard Coded Information** and **Use HTTPS For Your Features** if needed, tick the confirmation box, and click **Activate Public Distribution**.

---

## 5. Build & Start the Application

Build all packages so the MCP `stdio` server (`dist/mcp/stdio.js`) is ready:
```powershell
npm run build
```

Run the automated test suite to verify everything:
```powershell
npm test
```

Start the services in separate terminals:
- **Terminal 1 — Backend API & MCP Gateway (`http://localhost:4000`)**:
  ```powershell
  npm run dev:backend
  ```
- **Terminal 2 — Next.js Dashboard (`http://localhost:3000`)**:
  ```powershell
  npm run dev:frontend
  ```
- **Terminal 3 — Electron Desktop App** *(optional)*:
  ```powershell
  npm run dev:desktop
  ```

---

## 6. Register & Connect Slack Workspaces

1. Open `http://localhost:3000/register` and create your account.
2. Go to **Workspaces** (`http://localhost:3000/workspaces`) and click **+ Add Workspace**.
3. Select your first Slack workspace and click **Allow**.
4. Repeat **+ Add Workspace** for your second and third Slack workspaces.
5. *(Optional)* Go to **Permissions** (`http://localhost:3000/permissions`) and click **Edit** on any workspace to customize exact scopes (`read`, `search`, `write`, `delete`, `admin`) or apply **Read-Only**.

---

## 7. Connect Claude Desktop (Local `stdio` MCP)

1. Open **Claude Desktop** → **Settings** → **Desktop app** → **Extensions** → **Edit config** to find the exact `claude_desktop_config.json` path Claude Desktop uses:
   - Standard Windows: `%APPDATA%\Claude\claude_desktop_config.json`
   - Windows Store (MSIX): `%LOCALAPPDATA%\Claude-Data\claude_pzs8sxrjxfjjc\claude_desktop_config.json`
2. Force-close Claude Desktop **before** editing so it doesn't overwrite the file:
   ```powershell
   taskkill /F /IM claude.exe
   ```
3. Add `slack-multi-workspace` to `mcpServers` in `claude_desktop_config.json` using your `.env` values:
   ```json
   {
     "mcpServers": {
       "slack-multi-workspace": {
         "command": "node",
         "args": [
           "C:/Projects/slack-mcp-manager/apps/backend/dist/mcp/stdio.js"
         ],
         "env": {
           "DATABASE_URL": "<YOUR_DATABASE_URL>",
           "REDIS_URL": "<YOUR_REDIS_URL>",
           "VAULT_ENCRYPTION_KEY_V1": "<YOUR_VAULT_ENCRYPTION_KEY_V1>"
         }
       }
     }
   }
   ```
4. Reopen **Claude Desktop**, start a **new chat**, and test:
   - *"List all my connected Slack workspaces"*
   - *"Search all my Slack workspaces for `<keyword>`"*
   - *"List channels in `<Workspace Name>` and read the latest 5 messages from `#general`"*
   - Check `http://localhost:3000/activity` to verify audit logs.
