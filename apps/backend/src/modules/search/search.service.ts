import {
  AppError,
  type MultiWorkspaceResult,
  type NormalizedSlackMessage,
} from '@slack-mcp/shared';
import { workspaceRouter } from '../router/workspace-router.service.js';
import { slackApiClient } from '../slack/slack.client.js';

export interface SearchQueryInput {
  query: string;
  channel?: string;
  user?: string;
  after?: string;
  before?: string;
  count?: number;
  page?: number;
}

export class UnifiedSearchService {
  buildSlackSearchQuery(input: SearchQueryInput): string {
    const parts = [input.query.trim()];
    if (input.channel) {
      const cleanChannel = input.channel.replace(/^#/, '');
      parts.push(`in:${cleanChannel}`);
    }
    if (input.user) {
      const cleanUser = input.user.replace(/^@/, '');
      parts.push(`from:${cleanUser}`);
    }
    if (input.after) {
      parts.push(`after:${input.after}`);
    }
    if (input.before) {
      parts.push(`before:${input.before}`);
    }
    return parts.join(' ');
  }

  deduplicateMessages(messages: NormalizedSlackMessage[]): NormalizedSlackMessage[] {
    const seen = new Set<string>();
    const unique: NormalizedSlackMessage[] = [];
    for (const msg of messages) {
      const key = `${msg.workspaceId}:${msg.channelId}:${msg.ts}`;
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(msg);
      }
    }
    return unique;
  }

  async searchWorkspace(
    userId: string,
    workspaceId: string,
    input: SearchQueryInput,
    toolName?: string
  ): Promise<{
    workspaceId: string;
    workspaceName: string;
    total: number;
    page: number;
    messages: NormalizedSlackMessage[];
  }> {
    const slackQuery = this.buildSlackSearchQuery(input);

    return workspaceRouter.executeSingle(
      userId,
      workspaceId,
      'search',
      'search.messages',
      async (ctx) => {
        if (!ctx.userToken) {
          throw new AppError(
            `Workspace "${ctx.credentials.teamName}" does not have a User Token with search:read scope. Reconnect the workspace to enable message search.`,
            403,
            'FORBIDDEN'
          );
        }

        const client = slackApiClient.createClient(ctx.userToken);
        const res = await client.search.messages({
          query: slackQuery,
          count: input.count ?? 20,
          page: input.page ?? 1,
          sort: 'timestamp',
          sort_dir: 'desc',
        });

        const matches = res.messages?.matches ?? [];
        const normalized: NormalizedSlackMessage[] = matches.map((m) => ({
          workspaceId: ctx.credentials.workspaceId,
          workspaceName: ctx.credentials.teamName,
          teamId: ctx.credentials.teamId,
          channelId: m.channel?.id ?? 'unknown',
          channelName: m.channel?.name ?? null,
          userId: m.user ?? null,
          username: m.username ?? null,
          text: m.text ?? '',
          ts: m.ts ?? '',
          threadTs: null,
          permalink: m.permalink ?? null,
        }));

        return {
          workspaceId: ctx.credentials.workspaceId,
          workspaceName: ctx.credentials.teamName,
          total: res.messages?.total ?? normalized.length,
          page: input.page ?? 1,
          messages: this.deduplicateMessages(normalized),
        };
      },
      toolName
    );
  }

  async searchAllWorkspaces(
    userId: string,
    workspaceIds: string[] | undefined,
    input: SearchQueryInput,
    toolName?: string
  ): Promise<MultiWorkspaceResult<NormalizedSlackMessage>> {
    const slackQuery = this.buildSlackSearchQuery(input);

    const rawResult = await workspaceRouter.executeMany(
      userId,
      workspaceIds,
      'search',
      'search.all_workspaces',
      async (ctx) => {
        if (!ctx.userToken) {
          throw new AppError(
            `Workspace "${ctx.credentials.teamName}" lacks a User Token (search:read).`,
            403,
            'FORBIDDEN'
          );
        }

        const client = slackApiClient.createClient(ctx.userToken);
        const res = await client.search.messages({
          query: slackQuery,
          count: input.count ?? 20,
          page: input.page ?? 1,
          sort: 'timestamp',
          sort_dir: 'desc',
        });

        const matches = res.messages?.matches ?? [];
        return matches.map((m) => ({
          workspaceId: ctx.credentials.workspaceId,
          workspaceName: ctx.credentials.teamName,
          teamId: ctx.credentials.teamId,
          channelId: m.channel?.id ?? 'unknown',
          channelName: m.channel?.name ?? null,
          userId: m.user ?? null,
          username: m.username ?? null,
          text: m.text ?? '',
          ts: m.ts ?? '',
          threadTs: null,
          permalink: m.permalink ?? null,
        }));
      },
      { concurrency: 4, toolName }
    );

    const deduped = this.deduplicateMessages(rawResult.results);
    deduped.sort((a, b) => Number(b.ts) - Number(a.ts));

    return {
      ...rawResult,
      results: deduped,
    };
  }
}

export const unifiedSearchService = new UnifiedSearchService();
