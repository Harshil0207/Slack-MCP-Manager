'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Power, RefreshCw, Trash2 } from 'lucide-react';
import type { WorkspaceSummary } from '@slack-mcp/shared';
import { apiFetch } from '@/lib/api';
import { Badge, Button, Card, EmptyState, LoadingState } from '@/components/ui/primitives';

export default function WorkspacesPage() {
  const queryClient = useQueryClient();
  const [banner, setBanner] = useState<string | null>(null);

  const { data: workspaces, isLoading } = useQuery({
    queryKey: ['workspaces', true],
    queryFn: () => apiFetch<WorkspaceSummary[]>('/api/workspaces?includeInactive=true'),
  });

  const connectMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ authorizationUrl: string }>('/api/workspaces/connect', {
        method: 'POST',
      }),
    onSuccess: (data) => {
      window.location.href = data.authorizationUrl;
    },
    onError: (err) => {
      setBanner(err instanceof Error ? err.message : 'Failed to start Slack OAuth');
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiFetch(`/api/workspaces/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['workspaces'] }),
  });

  const healthMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/workspaces/${id}/health`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['workspaces'] }),
  });

  const disconnectMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/workspaces/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['workspaces'] }),
  });

  if (isLoading) return <LoadingState label="Loading Slack workspaces..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Slack Workspaces</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Connect and manage independent Slack OAuth installations exposed through one MCP gateway.
          </p>
        </div>
        <Button onClick={() => connectMutation.mutate()} disabled={connectMutation.isPending}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {connectMutation.isPending ? 'Redirecting to Slack...' : 'Add Workspace'}
        </Button>
      </div>

      {banner && (
        <div
          role="alert"
          className="rounded-xl border border-amber-600/30 bg-amber-50 px-4 py-3 text-sm text-amber-800 backdrop-blur-md dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
        >
          {banner}
        </div>
      )}

      {!workspaces || workspaces.length === 0 ? (
        <EmptyState
          title="No Slack workspaces connected"
          description="Connect your first Slack workspace via OAuth v2 so Claude can search, read, and send messages."
          action={
            <Button onClick={() => connectMutation.mutate()}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Connect Slack Workspace
            </Button>
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {workspaces.map((ws) => (
            <Card key={ws.id} interactive className="flex flex-col justify-between space-y-4">
              <div className="space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {ws.iconUrl ? (
                      <img
                        src={ws.iconUrl}
                        alt={ws.teamName}
                        className="h-11 w-11 rounded-xl border border-zinc-200 object-cover dark:border-white/10"
                      />
                    ) : (
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-100 font-bold text-zinc-800 dark:border-white/15 dark:bg-white/[0.06] dark:text-zinc-200">
                        {ws.teamName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <h3 className="font-semibold tracking-tight">{ws.teamName}</h3>
                      <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                        {ws.teamDomain ? `${ws.teamDomain}.slack.com` : ws.teamId}
                      </p>
                    </div>
                  </div>
                  <Badge
                    tone={
                      ws.isRevoked
                        ? 'danger'
                        : ws.isActive
                          ? 'success'
                          : 'neutral'
                    }
                  >
                    {ws.isRevoked ? 'Revoked' : ws.isActive ? 'Connected' : 'Disabled'}
                  </Badge>
                </div>

                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Granted Scopes
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {[...ws.botScopes, ...ws.userScopes].slice(0, 6).map((s) => (
                      <Badge key={s} tone="info">
                        {s}
                      </Badge>
                    ))}
                  </div>
                </div>

                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Last health check:{' '}
                  {ws.lastHealthCheckAt
                    ? new Date(ws.lastHealthCheckAt).toLocaleString()
                    : 'Never'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-zinc-200/70 pt-3.5 dark:border-white/[0.07]">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    toggleMutation.mutate({ id: ws.id, isActive: !ws.isActive })
                  }
                >
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                  {ws.isActive ? 'Disable' : 'Enable'}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => healthMutation.mutate(ws.id)}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Check
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => disconnectMutation.mutate(ws.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Disconnect
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
