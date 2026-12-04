# Claude & Slack App Setup Guide

## 1. Create a Slack App

1. Go to [api.slack.com/apps](https://api.slack.com/apps) and click **Create New App** → **From scratch**.
2. Under **OAuth & Permissions**:
   - Add Redirect URL: `http://localhost:4000/api/slack/oauth/callback` (and your HTTPS domain in production).
   - **Bot Token Scopes**: `channels:read`, `groups:read`, `channels:history`, `groups:history`, `chat:write`, `users:read`, `team:read`.
   - **User Token Scopes**: `search:read` *(required by Slack for `search.messages`)*.
3. Under **Manage Distribution**, enable **Distribute App** so you can install it into multiple independent Slack workspaces.

## 2. Remote MCP (Streamable HTTP)

1. Deploy with HTTPS in front of port `4000` (e.g., `https://mcp.yourdomain.com/mcp`).
2. In the Dashboard → **MCP Configuration**, click **Generate Remote MCP Bearer Token**.
3. Configure your Claude Custom Connector with URL `https://mcp.yourdomain.com/mcp` and header `Authorization: Bearer <token>`.
