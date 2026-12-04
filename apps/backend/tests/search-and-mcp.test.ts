import { describe, it, expect } from 'vitest';
import { UnifiedSearchService } from '../src/modules/search/search.service.js';
import { MCP_TOOL_CATALOG } from '../src/mcp/tool-catalog.js';
import { createSlackMcpServer } from '../src/mcp/server.js';

describe('UnifiedSearchService & MCP Tool Catalog', () => {
  const searchService = new UnifiedSearchService();

  it('builds Slack search query with supported modifiers', () => {
    const q = searchService.buildSlackSearchQuery({
      query: 'payment gateway',
      channel: '#engineering',
      user: '@alice',
      after: '2026-11-01',
      before: '2026-12-01',
    });

    expect(q).toBe('payment gateway in:engineering from:alice after:2026-11-01 before:2026-12-01');
  });

  it('deduplicates messages by workspaceId, channelId, and ts while preserving origin', () => {
    const deduped = searchService.deduplicateMessages([
      {
        workspaceId: 'ws-1',
        workspaceName: 'Acme Corp',
        teamId: 'T1',
        channelId: 'C1',
        channelName: 'payments',
        userId: 'U1',
        username: 'alice',
        text: 'Payment gateway migrated',
        ts: '1700000000.000100',
        threadTs: null,
        permalink: 'https://acme.slack.com/archives/C1/p1700000000000100',
      },
      {
        workspaceId: 'ws-1',
        workspaceName: 'Acme Corp',
        teamId: 'T1',
        channelId: 'C1',
        channelName: 'payments',
        userId: 'U1',
        username: 'alice',
        text: 'Payment gateway migrated',
        ts: '1700000000.000100',
        threadTs: null,
        permalink: 'https://acme.slack.com/archives/C1/p1700000000000100',
      },
      {
        workspaceId: 'ws-2',
        workspaceName: 'Beta Labs',
        teamId: 'T2',
        channelId: 'C1',
        channelName: 'payments',
        userId: 'U2',
        username: 'bob',
        text: 'Payment gateway migrated',
        ts: '1700000000.000100',
        threadTs: null,
        permalink: 'https://beta.slack.com/archives/C1/p1700000000000100',
      },
    ]);

    expect(deduped).toHaveLength(2);
    expect(deduped[0]!.workspaceName).toBe('Acme Corp');
    expect(deduped[1]!.workspaceName).toBe('Beta Labs');
  });

  it('exposes all 21 required MCP tools in a single unified catalog', () => {
    expect(MCP_TOOL_CATALOG).toHaveLength(21);
    const names = MCP_TOOL_CATALOG.map((t) => t.name);
    expect(names).toContain('list_workspaces');
    expect(names).toContain('search_all_workspaces');
    expect(names).toContain('send_message');
    expect(names).toContain('get_mcp_usage');

    const server = createSlackMcpServer('test-user-id');
    expect(server).toBeDefined();
  });
});
