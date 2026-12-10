# Slack MCP Manager

Connect multiple Slack workspaces to one Manager account. Use the web dashboard to manage connections and search messages, or use Claude Code in your terminal to work across the same workspaces through the Model Context Protocol (MCP). Both paths use the hosted gateway and work without the Manager desktop app.

- [Use the web dashboard](#use-the-web-dashboard)
- [Use Claude Code in the terminal](#use-claude-code-in-the-terminal)
- [Troubleshooting](#troubleshooting)
- [Run the project locally](#run-the-project-locally)

Use the **same Manager email** in the dashboard and launcher. It determines which Slack connections you see. Slack asks you to authorize each new workspace, and Claude Code uses its own Anthropic sign-in.

## Use the web dashboard

1. **Sign in or create an account.** Open the hosted sign-in page. New users can select **Create one**, enter a name, email and password (8–128 characters), then select **Create account**. After signing in, check your email under **Settings → Account**. [Open Slack MCP Manager](https://slack-mcp-manager.vercel.app/login)
2. **Add a workspace.** In the sidebar, open **Workspaces → Add Workspace**. On an empty account you can also select **Connect Slack Workspace**. On a narrow screen, open the navigation menu to find **Workspaces**.
3. **Approve access in Slack.** Sign in to Slack if prompted. Check the workspace name on the consent screen, choose the workspace you want to connect, review the requested permissions and select **Allow**. If your organization requires app approval, request it from a workspace owner or app manager. [Slack installation and consent](https://docs.slack.dev/authentication/installing-with-oauth/)
4. **Verify the connection.** Slack returns you to **Workspaces**. Find the card with the expected workspace name and **Connected** badge. Select **Check** to run a live connection check, then open **Overview → Workspace Health** to see the result.
5. **Add another workspace.** Repeat steps 2–4 while signed in to the same Manager account. Choose the other workspace on Slack’s consent screen. Each connection gets its own card.
6. **Try a search.** Open **Unified Search**, enter a phrase you know appears in Slack, and select **Search**. Select individual workspaces to narrow the query, or choose **All Workspaces** to search across your authorized connections. Results are grouped by workspace. Select **Open in Slack** on a result to view the original message.

### Dashboard controls

| Page | What you can do |
| --- | --- |
| **Overview** | See a summary of workspace connections and recent activity. |
| **Workspaces** | Check connections, pause one with **Disable**, or restore it with **Enable**. **Disconnect** removes the saved Slack credentials for that installation. |
| **Permissions** | Review the role and allowed actions for each workspace. With the required access, choose **Edit**, adjust permissions and select **Save Changes**. |
| **Activity Logs** | Filter operations by status or exact tool name, such as `list_channels`, to investigate a failed request. |
| **MCP Configuration** | Copy the terminal launcher command, view the MCP endpoint and see the available tools. |
| **Settings** | Confirm the signed-in Manager email and change the dashboard theme. |

## Use Claude Code in the terminal

### 1. Check your prerequisites

Install a supported Node.js LTS release with npm (the launcher requires Node.js 20+) and Claude Code. Open **PowerShell** on Windows or **Terminal** on macOS and check that all three commands print a version. [Download Node.js](https://nodejs.org/en/download) · [Install and sign in to Claude Code](https://code.claude.com/docs/en/setup)

```sh
node --version
npx --version
claude --version
```

### 2. Run the launcher

Open the folder where you want Claude to work. Run this command on either operating system.

```sh
npx --yes https://slack-mcp-manager.vercel.app/slack-mcp-claude-1.1.0.tgz
```

1. On first use, choose **Sign in** or **Create account** with the arrow keys and press **Enter**. Enter your Manager credentials at the terminal prompts.
2. Check the displayed **Manager email** and **Connected Slack workspaces**. If you already connected workspaces through the dashboard, their names should appear here. An empty list is expected for a new account.
3. Choose **Start Claude Code**. To use another Manager login, choose **Switch Manager account**, sign in and review its workspace list first. **Exit** closes the launcher. A cancelled switch keeps the previous remembered login.
4. Complete Claude Code’s own sign-in if prompted. Inside Claude, enter `/mcp` to see the **slack-manager** connection.

### 3. Add a workspace from Claude

If your workspaces already appear in the launcher, skip to the read-only check in the last step of this section.

1. At the **Claude prompt**, ask **“Use `connect_workspace` to give me the authorization link for adding a Slack workspace.”**
2. Open the returned Slack link in your browser. Select the intended workspace, review the permissions and approve access. This one-time consent links the workspace to the Manager account you selected in the launcher.
3. Return to the **same Claude session**. To add more workspaces, ask for a fresh link for each one.
4. Verify access with this read-only prompt.

   > List my connected Slack workspaces. For each one, list up to three public channels and group the results by workspace name.

   You should see each workspace name alongside the channels visible to the Slack app. When asking about a specific channel, include its workspace name, especially if several workspaces have a channel called `#general`.

For everyday use, try “Search all my connected workspaces for ‘release checklist’ and group the results by workspace” or “Check the connection status of each workspace.” Access depends on the Slack scopes and Manager permissions granted for each workspace.

### 4. Return later or sign out

Run the launcher command again in your project folder. Starting Claude saves the selected Manager session in **Windows Credential Manager** or **macOS Keychain**. On later launches you can review the account, switch accounts or continue. When the session expires, sign in again.

To forget the launcher’s saved Manager login on this computer, run this command.

```sh
npx --yes https://slack-mcp-manager.vercel.app/slack-mcp-claude-1.1.0.tgz --logout
```

### Optional manual MCP configuration

For project-level registration with a bearer token, open **MCP Configuration → Manual connection with an MCP token** in the dashboard. Choose **Windows (PowerShell)** or **macOS (zsh)**. Run the first displayed command once in your project folder. Select **Generate Remote MCP Bearer Token**, run the second command in that folder, then use **Copy MCP token** and paste it at the terminal’s password-style prompt. The token is valid for 30 days. The hosted Streamable HTTP endpoint is `https://slack-mcp-manager.onrender.com/mcp`.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| The launcher shows zero workspaces, but you connected some before | Compare the launcher email with **Settings → Account** in the dashboard. Use **Switch Manager account** if they differ. Under **Workspaces**, check for **Disabled** or **Revoked** connections. The launcher lists active connections with unrevoked installations. |
| The sign-in form says **Invalid email or password** | Enter the email and password you registered with Slack MCP Manager. Browser profiles, Slack logins and Claude subscriptions each have their own credentials. |
| Slack opens the wrong workspace, or the approval link expired | Choose the intended workspace on Slack’s consent screen. For an expired link, use **Add Workspace** or ask Claude to run `connect_workspace` again. |
| A workspace is connected, but message search fails | Check the error for that workspace in **Unified Search**. Verify the Manager **Search** permission and Slack’s `search:read` user scope. Reauthorize the workspace after updating missing Slack scopes. |
| PowerShell reports that `npx.ps1` cannot run | Use `npx.cmd` in place of `npx` in the same command. |
| Claude Code or `npx` is missing | Install the missing prerequisite, reopen the terminal and repeat the version checks. For a missing MCP connection, exit Claude and start it through the launcher. |

## Run the project locally

The source checkout includes a Next.js dashboard, an Express MCP gateway, a Prisma SQLite database, the terminal launcher and an Electron desktop app. The backend encrypts Slack tokens with AES-256-GCM. Its local implementation keeps OAuth state and rate counters in memory. The public launcher connects to the hosted gateway. To test a local gateway in Claude Code, use your local dashboard’s manual MCP configuration.

1. From the repository root, install dependencies with `npm ci`. Use a current Node.js LTS for development.
2. Create a root `.env` for your local backend. Use a fresh SQLite database and a different random secret for each of the three secret values below. Generate each value with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Keep your local database and `.env` private, and retain the vault key to decrypt that database’s Slack tokens.

   ```dotenv
   DATABASE_URL=file:./local-dev.db
   JWT_SECRET=<first-random-secret>
   MCP_API_TOKEN_SECRET=<second-random-secret>
   VAULT_ENCRYPTION_KEY_V1=<third-random-64-hex-character-key>
   FRONTEND_URL=http://localhost:3000
   BACKEND_PORT=4000
   ```

3. To connect real Slack workspaces locally, configure a Slack app with `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET` and `SLACK_REDIRECT_URI` in the root `.env`. Register the same HTTPS redirect URL in Slack under **OAuth & Permissions**. It must reach the backend route `/api/slack/oauth/callback`. For example, an HTTPS tunnel can forward that route to port 4000. The default bot scopes are `channels:read`, `groups:read`, `channels:history`, `groups:history`, `chat:write`, `users:read` and `team:read`. Add the user scope `search:read` for message search. Enable app distribution to install into independent workspaces.
4. Build the shared packages and apply the checked-in database migrations.

   ```sh
   npm run build --workspace @slack-mcp/shared
   npm run build --workspace @slack-mcp/database
   npm run db:migrate
   ```

5. Start `npm run dev:backend` in one terminal and `npm run dev:frontend` in a second, both from the repository root. Open the local sign-in page. The frontend defaults to `http://localhost:4000` for its API. To override an existing hosted URL, set `NEXT_PUBLIC_API_URL=http://localhost:4000` in `apps/frontend/.env.local` and restart the frontend. [Local dashboard](http://localhost:3000/login)
6. For a full build and test run, use `npm run build` and `npm test`. To work on the standalone launcher on Windows or macOS, run `npm ci --prefix cli` followed by `npm test --prefix cli`.

### Optional desktop and stdio development

Run the Electron app with `npm run dev:desktop`. For a self-hosted Claude Desktop connection, build the backend and point Claude Desktop’s `mcpServers` entry at `node` with the absolute path to `apps/backend/dist/mcp/stdio.js` as its argument. Set `MCP_LOCAL_USER_ID` to the intended local Manager user’s ID and use the same database and vault key as the backend. The Claude Desktop configuration file is `%APPDATA%\Claude\claude_desktop_config.json` on Windows and `~/Library/Application Support/Claude/claude_desktop_config.json` on macOS. [Desktop packaging and releases](docs/RELEASE-GUIDE.md)
