import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  AppError,
  McpChannelIdSchema,
  McpConnectWorkspaceSchema,
  McpDeleteMessageSchema,
  McpDisconnectWorkspaceSchema,
  McpEditMessageSchema,
  McpGetConnectionStatusSchema,
  McpGetMessageDetailsSchema,
  McpGetThreadRepliesSchema,
  McpGetUsageSchema,
  McpGetUserInfoSchema,
  McpGetWorkspaceActivitySchema,
  McpListChannelMembersSchema,
  McpListChannelsSchema,
  McpListWorkspacesSchema,
  McpReadChannelHistorySchema,
  McpReplyToThreadSchema,
  McpSearchAllWorkspacesSchema,
  McpSearchMessagesSchema,
  McpSearchUsersSchema,
  McpSendMessageSchema,
  McpWorkspaceIdSchema,
} from '@slack-mcp/shared';
import { workspaceService } from '../modules/workspaces/workspace.service.js';
import { slackOAuthService } from '../modules/oauth/oauth.service.js';
import { workspaceRouter } from '../modules/router/workspace-router.service.js';
import { slackApiClient } from '../modules/slack/slack.client.js';
import { unifiedSearchService } from '../modules/search/search.service.js';
import { auditService } from '../modules/audit/audit.service.js';

function okResult(data: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
  };
}

function errorResult(err: unknown) {
  const payload =
    err instanceof AppError
      ? { ok: false, code: err.code, message: err.message }
      : {
          ok: false,
          code: 'INTERNAL_ERROR',
          message: err instanceof Error ? err.message : 'Unexpected tool error',
        };
  return {
    isError: true,
    content: [{ type: 'text' as const, text: JSON.stringify(payload, null, 2) }],
  };
}

export function createSlackMcpServer(userId: string): McpServer {
  const server = new McpServer({
    name: 'multi-workspace-slack-mcp',
    version: '1.0.0',
  });

  // 1. list_workspaces
  server.tool(
    'list_workspaces',
    'Returns all Slack workspaces the authenticated user is authorized to access.',
    McpListWorkspacesSchema.shape,
    async (args) => {
      try {
        const workspaces = await workspaceService.listWorkspaces(
          userId,
          args.include_inactive ?? false
        );
        await auditService.log({
          userId,
          action: 'mcp.list_workspaces',
          toolName: 'list_workspaces',
          status: 'SUCCESS',
        });
        return okResult({ workspaces });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 2. get_workspace_info
  server.tool(
    'get_workspace_info',
    'Returns detailed information, granted scopes, and health for a selected workspace.',
    McpWorkspaceIdSchema.shape,
    async (args) => {
      try {
        const workspace = await workspaceService.getWorkspace(userId, args.workspace_id);
        await auditService.log({
          userId,
          workspaceId: args.workspace_id,
          action: 'mcp.get_workspace_info',
          toolName: 'get_workspace_info',
          status: 'SUCCESS',
        });
        return okResult({ workspace });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 3. connect_workspace
  server.tool(
    'connect_workspace',
    'Generates a secure Slack OAuth v2 authorization URL to connect a new workspace. Never accepts raw access tokens.',
    McpConnectWorkspaceSchema.shape,
    async (args) => {
      try {
        const { url, state } = await slackOAuthService.createAuthorizationUrl(userId);
        await auditService.log({
          userId,
          action: 'mcp.connect_workspace',
          toolName: 'connect_workspace',
          status: 'SUCCESS',
          metadata: { label: args.label ?? null },
        });
        return okResult({
          authorizationUrl: url,
          state,
          instructions:
            'Open the authorizationUrl in your browser to approve Slack workspace access.',
        });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 4. disconnect_workspace
  server.tool(
    'disconnect_workspace',
    'Disconnects an authorized workspace and deletes stored encrypted credentials after explicit confirmation.',
    McpDisconnectWorkspaceSchema.shape,
    async (args) => {
      try {
        await workspaceService.disconnectWorkspace(userId, args.workspace_id);
        return okResult({
          disconnected: true,
          workspaceId: args.workspace_id,
        });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 5. list_channels
  server.tool(
    'list_channels',
    'Retrieves accessible public and private channels in a selected workspace.',
    McpListChannelsSchema.shape,
    async (args) => {
      try {
        const data = await workspaceRouter.executeSingle(
          userId,
          args.workspace_id,
          'read',
          'slack.list_channels',
          async (ctx) => {
            const client = slackApiClient.createClient(ctx.botToken);
            const res = await client.conversations.list({
              types: args.types ?? 'public_channel,private_channel',
              cursor: args.cursor,
              limit: args.limit ?? 100,
              exclude_archived: true,
            });
            return {
              workspaceId: ctx.credentials.workspaceId,
              workspaceName: ctx.credentials.teamName,
              channels: (res.channels ?? []).map((c) => ({
                id: c.id,
                name: c.name,
                isPrivate: c.is_private ?? false,
                isMember: c.is_member ?? false,
                numMembers: c.num_members ?? null,
                topic: c.topic?.value ?? null,
                purpose: c.purpose?.value ?? null,
              })),
              nextCursor: res.response_metadata?.next_cursor || null,
            };
          },
          'list_channels'
        );
        return okResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 6. get_channel_info
  server.tool(
    'get_channel_info',
    'Retrieves channel metadata for a selected channel.',
    McpChannelIdSchema.shape,
    async (args) => {
      try {
        const data = await workspaceRouter.executeSingle(
          userId,
          args.workspace_id,
          'read',
          'slack.get_channel_info',
          async (ctx) => {
            const client = slackApiClient.createClient(ctx.botToken);
            const res = await client.conversations.info({ channel: args.channel_id });
            return {
              workspaceId: ctx.credentials.workspaceId,
              workspaceName: ctx.credentials.teamName,
              channel: res.channel,
            };
          },
          'get_channel_info'
        );
        return okResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 7. read_channel_history
  server.tool(
    'read_channel_history',
    'Retrieves messages from a selected Slack channel.',
    McpReadChannelHistorySchema.shape,
    async (args) => {
      try {
        const data = await workspaceRouter.executeSingle(
          userId,
          args.workspace_id,
          'read',
          'slack.read_channel_history',
          async (ctx) => {
            const client = slackApiClient.createClient(ctx.botToken);
            const res = await client.conversations.history({
              channel: args.channel_id,
              oldest: args.oldest,
              latest: args.latest,
              cursor: args.cursor,
              limit: args.limit ?? 25,
            });
            return {
              workspaceId: ctx.credentials.workspaceId,
              workspaceName: ctx.credentials.teamName,
              channelId: args.channel_id,
              messages: (res.messages ?? []).map((m) => ({
                workspaceId: ctx.credentials.workspaceId,
                workspaceName: ctx.credentials.teamName,
                channelId: args.channel_id,
                userId: m.user ?? null,
                text: m.text ?? '',
                ts: m.ts ?? '',
                threadTs: m.thread_ts ?? null,
                replyCount: m.reply_count ?? 0,
              })),
              hasMore: res.has_more ?? false,
              nextCursor: res.response_metadata?.next_cursor || null,
            };
          },
          'read_channel_history'
        );
        return okResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 8. list_channel_members
  server.tool(
    'list_channel_members',
    'Retrieves accessible member IDs of a selected Slack channel.',
    McpListChannelMembersSchema.shape,
    async (args) => {
      try {
        const data = await workspaceRouter.executeSingle(
          userId,
          args.workspace_id,
          'read',
          'slack.list_channel_members',
          async (ctx) => {
            const client = slackApiClient.createClient(ctx.botToken);
            const res = await client.conversations.members({
              channel: args.channel_id,
              cursor: args.cursor,
              limit: args.limit ?? 100,
            });
            return {
              workspaceId: ctx.credentials.workspaceId,
              workspaceName: ctx.credentials.teamName,
              channelId: args.channel_id,
              members: res.members ?? [],
              nextCursor: res.response_metadata?.next_cursor || null,
            };
          },
          'list_channel_members'
        );
        return okResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 9. search_messages
  server.tool(
    'search_messages',
    'Searches messages within a single selected Slack workspace.',
    McpSearchMessagesSchema.shape,
    async (args) => {
      try {
        const data = await unifiedSearchService.searchWorkspace(
          userId,
          args.workspace_id,
          {
            query: args.query,
            channel: args.channel,
            user: args.user,
            after: args.after,
            before: args.before,
            count: args.count,
            page: args.page,
          },
          'search_messages'
        );
        return okResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 10. search_all_workspaces
  server.tool(
    'search_all_workspaces',
    'Searches messages across selected or all authorized Slack workspaces concurrently.',
    McpSearchAllWorkspacesSchema.shape,
    async (args) => {
      try {
        const data = await unifiedSearchService.searchAllWorkspaces(
          userId,
          args.workspace_ids,
          {
            query: args.query,
            channel: args.channel,
            user: args.user,
            after: args.after,
            before: args.before,
            count: args.count,
          },
          'search_all_workspaces'
        );
        return okResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 11. get_message_details
  server.tool(
    'get_message_details',
    'Retrieves a specific Slack message and its permalink.',
    McpGetMessageDetailsSchema.shape,
    async (args) => {
      try {
        const data = await workspaceRouter.executeSingle(
          userId,
          args.workspace_id,
          'read',
          'slack.get_message_details',
          async (ctx) => {
            const client = slackApiClient.createClient(ctx.botToken);
            const [hist, link] = await Promise.all([
              client.conversations.history({
                channel: args.channel_id,
                latest: args.ts,
                inclusive: true,
                limit: 1,
              }),
              client.chat
                .getPermalink({ channel: args.channel_id, message_ts: args.ts })
                .catch(() => null),
            ]);
            const msg = hist.messages?.[0] ?? null;
            return {
              workspaceId: ctx.credentials.workspaceId,
              workspaceName: ctx.credentials.teamName,
              channelId: args.channel_id,
              message: msg
                ? {
                    userId: msg.user ?? null,
                    text: msg.text ?? '',
                    ts: msg.ts ?? args.ts,
                    threadTs: msg.thread_ts ?? null,
                    permalink: link?.permalink ?? null,
                  }
                : null,
            };
          },
          'get_message_details'
        );
        return okResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 12. get_thread_replies
  server.tool(
    'get_thread_replies',
    'Retrieves thread replies for a message.',
    McpGetThreadRepliesSchema.shape,
    async (args) => {
      try {
        const data = await workspaceRouter.executeSingle(
          userId,
          args.workspace_id,
          'read',
          'slack.get_thread_replies',
          async (ctx) => {
            const client = slackApiClient.createClient(ctx.botToken);
            const res = await client.conversations.replies({
              channel: args.channel_id,
              ts: args.thread_ts,
              cursor: args.cursor,
              limit: args.limit ?? 50,
            });
            return {
              workspaceId: ctx.credentials.workspaceId,
              workspaceName: ctx.credentials.teamName,
              channelId: args.channel_id,
              threadTs: args.thread_ts,
              messages: (res.messages ?? []).map((m) => ({
                userId: m.user ?? null,
                text: m.text ?? '',
                ts: m.ts ?? '',
                threadTs: m.thread_ts ?? null,
              })),
              hasMore: res.has_more ?? false,
              nextCursor: res.response_metadata?.next_cursor || null,
            };
          },
          'get_thread_replies'
        );
        return okResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 13. send_message
  server.tool(
    'send_message',
    'Sends a message to a selected channel in a specific workspace.',
    McpSendMessageSchema.shape,
    async (args) => {
      try {
        const allowed = await workspaceRouter.checkIdempotency(
          `send:${userId}:${args.workspace_id}:${args.channel_id}`,
          args.idempotency_key
        );
        if (!allowed) {
          return okResult({
            duplicatePrevented: true,
            workspaceId: args.workspace_id,
            channelId: args.channel_id,
          });
        }

        const data = await workspaceRouter.executeSingle(
          userId,
          args.workspace_id,
          'write',
          'slack.send_message',
          async (ctx) => {
            const client = slackApiClient.createClient(ctx.botToken);
            const res = await client.chat.postMessage({
              channel: args.channel_id,
              text: args.text,
            });
            return {
              workspaceId: ctx.credentials.workspaceId,
              workspaceName: ctx.credentials.teamName,
              channelId: res.channel ?? args.channel_id,
              ts: res.ts ?? null,
              ok: res.ok,
            };
          },
          'send_message'
        );
        return okResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 14. reply_to_thread
  server.tool(
    'reply_to_thread',
    'Sends a reply to an existing thread in a selected workspace.',
    McpReplyToThreadSchema.shape,
    async (args) => {
      try {
        const allowed = await workspaceRouter.checkIdempotency(
          `reply:${userId}:${args.workspace_id}:${args.channel_id}:${args.thread_ts}`,
          args.idempotency_key
        );
        if (!allowed) {
          return okResult({
            duplicatePrevented: true,
            workspaceId: args.workspace_id,
            channelId: args.channel_id,
            threadTs: args.thread_ts,
          });
        }

        const data = await workspaceRouter.executeSingle(
          userId,
          args.workspace_id,
          'write',
          'slack.reply_to_thread',
          async (ctx) => {
            const client = slackApiClient.createClient(ctx.botToken);
            const res = await client.chat.postMessage({
              channel: args.channel_id,
              thread_ts: args.thread_ts,
              text: args.text,
            });
            return {
              workspaceId: ctx.credentials.workspaceId,
              workspaceName: ctx.credentials.teamName,
              channelId: res.channel ?? args.channel_id,
              threadTs: args.thread_ts,
              ts: res.ts ?? null,
              ok: res.ok,
            };
          },
          'reply_to_thread'
        );
        return okResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 15. edit_message
  server.tool(
    'edit_message',
    'Edits an authorized message in a selected workspace.',
    McpEditMessageSchema.shape,
    async (args) => {
      try {
        const data = await workspaceRouter.executeSingle(
          userId,
          args.workspace_id,
          'write',
          'slack.edit_message',
          async (ctx) => {
            const client = slackApiClient.createClient(ctx.botToken);
            const res = await client.chat.update({
              channel: args.channel_id,
              ts: args.ts,
              text: args.text,
            });
            return {
              workspaceId: ctx.credentials.workspaceId,
              workspaceName: ctx.credentials.teamName,
              channelId: res.channel ?? args.channel_id,
              ts: res.ts ?? args.ts,
              ok: res.ok,
            };
          },
          'edit_message'
        );
        return okResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 16. delete_message
  server.tool(
    'delete_message',
    'Deletes an authorized message in a selected workspace with explicit confirmation.',
    McpDeleteMessageSchema.shape,
    async (args) => {
      try {
        const data = await workspaceRouter.executeSingle(
          userId,
          args.workspace_id,
          'delete',
          'slack.delete_message',
          async (ctx) => {
            const client = slackApiClient.createClient(ctx.botToken);
            const res = await client.chat.delete({
              channel: args.channel_id,
              ts: args.ts,
            });
            return {
              workspaceId: ctx.credentials.workspaceId,
              workspaceName: ctx.credentials.teamName,
              channelId: args.channel_id,
              ts: args.ts,
              deleted: res.ok,
            };
          },
          'delete_message'
        );
        return okResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 17. search_users
  server.tool(
    'search_users',
    'Searches for users by name, display name, or email in a selected workspace.',
    McpSearchUsersSchema.shape,
    async (args) => {
      try {
        const q = args.query.toLowerCase();
        const data = await workspaceRouter.executeSingle(
          userId,
          args.workspace_id,
          'read',
          'slack.search_users',
          async (ctx) => {
            const client = slackApiClient.createClient(ctx.botToken);
            const res = await client.users.list({ limit: 200 });
            const matches = (res.members ?? [])
              .filter((u) => !u.deleted && !u.is_bot)
              .filter(
                (u) =>
                  u.name?.toLowerCase().includes(q) ||
                  u.real_name?.toLowerCase().includes(q) ||
                  u.profile?.display_name?.toLowerCase().includes(q) ||
                  u.profile?.email?.toLowerCase().includes(q)
              )
              .slice(0, 25)
              .map((u) => ({
                id: u.id,
                name: u.name,
                realName: u.real_name ?? null,
                displayName: u.profile?.display_name ?? null,
                email: u.profile?.email ?? null,
              }));
            return {
              workspaceId: ctx.credentials.workspaceId,
              workspaceName: ctx.credentials.teamName,
              users: matches,
            };
          },
          'search_users'
        );
        return okResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 18. get_user_info
  server.tool(
    'get_user_info',
    'Retrieves user profile information in a selected workspace.',
    McpGetUserInfoSchema.shape,
    async (args) => {
      try {
        const data = await workspaceRouter.executeSingle(
          userId,
          args.workspace_id,
          'read',
          'slack.get_user_info',
          async (ctx) => {
            const client = slackApiClient.createClient(ctx.botToken);
            const res = await client.users.info({ user: args.user_id });
            const u = res.user;
            return {
              workspaceId: ctx.credentials.workspaceId,
              workspaceName: ctx.credentials.teamName,
              user: u
                ? {
                    id: u.id,
                    name: u.name,
                    realName: u.real_name ?? null,
                    displayName: u.profile?.display_name ?? null,
                    title: u.profile?.title ?? null,
                    tz: u.tz ?? null,
                    isAdmin: u.is_admin ?? false,
                  }
                : null,
            };
          },
          'get_user_info'
        );
        return okResult(data);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 19. get_workspace_activity
  server.tool(
    'get_workspace_activity',
    'Retrieves recent activity logs across authorized workspaces.',
    McpGetWorkspaceActivitySchema.shape,
    async (args) => {
      try {
        const logs = await auditService.listForUser(userId, {
          workspaceId: args.workspace_id,
          limit: args.limit ?? 25,
        });
        return okResult({ activity: logs });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 20. get_connection_status
  server.tool(
    'get_connection_status',
    'Checks live connection and health information for one or all workspaces.',
    McpGetConnectionStatusSchema.shape,
    async (args) => {
      try {
        if (args.workspace_id) {
          const status = await workspaceService.checkWorkspaceHealth(userId, args.workspace_id);
          return okResult({ statuses: [status] });
        }
        const workspaces = await workspaceService.listWorkspaces(userId, true);
        const statuses = await Promise.all(
          workspaces.map((ws) => workspaceService.checkWorkspaceHealth(userId, ws.id))
        );
        return okResult({ statuses });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  // 21. get_mcp_usage
  server.tool(
    'get_mcp_usage',
    'Returns MCP tool execution statistics and latency metrics.',
    McpGetUsageSchema.shape,
    async (args) => {
      try {
        const analytics = await auditService.getAnalytics(userId, args.days ?? 7);
        return okResult(analytics);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  return server;
}
