'use client';

import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ExternalLink, Search } from 'lucide-react';
import type {
  MultiWorkspaceResult,
  NormalizedSlackMessage,
  WorkspaceSummary,
} from '@slack-mcp/shared';
import { apiFetch } from '@/lib/api';
import { Badge, Button, Card, EmptyState } from '@/components/ui/primitives';

export default function UnifiedSearchPage() {
  const [query, setQuery] = useState('');
  const [channel, setChannel] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const { data: workspaces } = useQuery({
    queryKey: ['workspaces', false],
    queryFn: () => apiFetch<WorkspaceSummary[]>('/api/workspaces'),
  });

  const searchMutation = useMutation({
    mutationFn: () =>
      apiFetch<MultiWorkspaceResult<NormalizedSlackMessage>>(
        '/api/search/all-workspaces',
        {
          method: 'POST',
          body: JSON.stringify({
            query,
            ...(channel ? { channel } : {}),
            ...(selectedIds.length > 0 ? { workspaceIds: selectedIds } : {}),
            count: 25,
          }),
        }
      ),
  });

  const toggleWorkspace = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const grouped = (searchMutation.data?.results ?? []).reduce<
    Record<string, { workspaceName: string; messages: NormalizedSlackMessage[] }>
  >((acc, msg) => {
    if (!acc[msg.workspaceId]) {
      acc[msg.workspaceId] = { workspaceName: msg.workspaceName, messages: [] };
    }
    acc[msg.workspaceId]!.messages.push(msg);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Unified Search</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Search across one or all authorized Slack workspaces concurrently with preserved origin.
        </p>
      </div>

      <Card className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedIds([])}
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              selectedIds.length === 0
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            All Workspaces
          </button>
          {workspaces?.map((ws) => {
            const active = selectedIds.includes(ws.id);
            return (
              <button
                key={ws.id}
                type="button"
                onClick={() => toggleWorkspace(ws.id)}
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {ws.teamName}
              </button>
            );
          })}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (query.trim()) searchMutation.mutate();
          }}
          className="grid gap-3 sm:grid-cols-[1fr_200px_auto]"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search messages (e.g. payment gateway)"
            className="rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700"
          />
          <input
            type="text"
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            placeholder="Channel filter (optional)"
            className="rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700"
          />
          <Button type="submit" disabled={searchMutation.isPending || !query.trim()}>
            <Search className="h-4 w-4" />
            {searchMutation.isPending ? 'Searching...' : 'Search'}
          </Button>
        </form>
      </Card>

      {searchMutation.data && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span>
              Queried {searchMutation.data.queriedWorkspaces} workspaces ·{' '}
              {searchMutation.data.succeededWorkspaces} succeeded ·{' '}
              {searchMutation.data.failedWorkspaces} failed
            </span>
          </div>

          {searchMutation.data.errors.map((err) => (
            <div
              key={err.workspaceId}
              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-400"
            >
              Workspace {err.workspaceName}: {err.message} ({err.code})
            </div>
          ))}

          {Object.keys(grouped).length === 0 ? (
            <EmptyState
              title="No matching messages found"
              description="Try broadening your query or checking that your workspaces have the search:read user scope."
            />
          ) : (
            Object.entries(grouped).map(([wsId, group]) => (
              <Card key={wsId} className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold">{group.workspaceName}</h2>
                  <Badge tone="info">{group.messages.length} results</Badge>
                </div>
                <div className="space-y-2.5">
                  {group.messages.map((m) => (
                    <div
                      key={`${m.workspaceId}:${m.channelId}:${m.ts}`}
                      className="rounded-lg border border-slate-200/70 p-3 text-sm dark:border-slate-800"
                    >
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>
                          #{m.channelName ?? m.channelId} · {m.username ?? m.userId ?? 'unknown'}
                        </span>
                        {m.permalink && (
                          <a
                            href={m.permalink}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-indigo-500 hover:underline"
                          >
                            Open in Slack <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap text-sm">{m.text}</p>
                    </div>
                  ))}
                </div>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  );
}
