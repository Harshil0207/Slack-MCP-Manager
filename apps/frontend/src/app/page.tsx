'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Activity, CheckCircle2, Layers, Plus, XCircle } from 'lucide-react';
import type { WorkspaceSummary } from '@slack-mcp/shared';
import { apiFetch } from '@/lib/api';
import { Badge, Button, Card, LoadingState } from '@/components/ui/primitives';

interface AnalyticsData {
  totalRequests: number;
  succeeded: number;
  failed: number;
  avgDurationMs: number;
}

interface AuditEntry {
  id: string;
  action: string;
  toolName: string | null;
  status: string;
  durationMs: number | null;
  createdAt: string;
  workspace?: { teamName: string } | null;
}

export default function OverviewPage() {
  const { data: workspaces, isLoading: wsLoading } = useQuery({
    queryKey: ['workspaces', true],
    queryFn: () => apiFetch<WorkspaceSummary[]>('/api/workspaces?includeInactive=true'),
  });

  const { data: analytics } = useQuery({
    queryKey: ['analytics'],
    queryFn: () => apiFetch<AnalyticsData>('/api/analytics?days=7'),
  });

  const { data: activity } = useQuery({
    queryKey: ['activity', 8],
    queryFn: () => apiFetch<AuditEntry[]>('/api/activity?limit=8'),
  });

  if (wsLoading) return <LoadingState label="Loading gateway overview..." />;

  const totalWs = workspaces?.length ?? 0;
  const activeWs = workspaces?.filter((w) => w.isActive && !w.isRevoked).length ?? 0;
  const disconnectedWs = totalWs - activeWs;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Gateway Overview</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Unified multi-workspace Slack MCP status, usage, and health.
          </p>
        </div>
        <Link href="/workspaces">
          <Button>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Manage Workspaces
          </Button>
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card interactive>
          <div className="flex items-center justify-between text-xs font-medium text-zinc-600 dark:text-zinc-400">
            <span>Connected Workspaces</span>
            <div className="rounded-lg border border-zinc-200 bg-zinc-100 p-1.5 text-zinc-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold tabular-nums tracking-tight">{totalWs}</p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {activeWs} active · {disconnectedWs} inactive
          </p>
        </Card>

        <Card interactive>
          <div className="flex items-center justify-between text-xs font-medium text-zinc-600 dark:text-zinc-400">
            <span>Total MCP / API Calls (7d)</span>
            <div className="rounded-lg border border-zinc-200 bg-zinc-100 p-1.5 text-zinc-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300">
              <Activity className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold tabular-nums tracking-tight">
            {analytics?.totalRequests ?? 0}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Avg latency {analytics?.avgDurationMs ?? 0}ms
          </p>
        </Card>

        <Card interactive>
          <div className="flex items-center justify-between text-xs font-medium text-zinc-600 dark:text-zinc-400">
            <span>Successful Requests</span>
            <div className="rounded-lg border border-emerald-600/20 bg-emerald-50 p-1.5 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold tabular-nums tracking-tight text-emerald-700 dark:text-emerald-400">
            {analytics?.succeeded ?? 0}
          </p>
        </Card>

        <Card interactive>
          <div className="flex items-center justify-between text-xs font-medium text-zinc-600 dark:text-zinc-400">
            <span>Failed Requests</span>
            <div className="rounded-lg border border-rose-600/20 bg-rose-50 p-1.5 text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400">
              <XCircle className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold tabular-nums tracking-tight text-rose-700 dark:text-rose-400">
            {analytics?.failed ?? 0}
          </p>
        </Card>
      </div>

      {/* Health & Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-sm font-semibold tracking-tight">Workspace Health</h2>
          <div className="mt-4 space-y-2.5">
            {workspaces && workspaces.length > 0 ? (
              workspaces.map((ws) => (
                <div
                  key={ws.id}
                  className="flex items-center justify-between rounded-xl border border-zinc-200/70 bg-white/40 px-3.5 py-2.5 dark:border-white/[0.07] dark:bg-white/[0.02]"
                >
                  <div>
                    <p className="text-sm font-medium">{ws.teamName}</p>
                    <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                      {ws.teamDomain ? `${ws.teamDomain}.slack.com` : ws.teamId}
                    </p>
                  </div>
                  <Badge
                    tone={
                      !ws.isActive || ws.isRevoked
                        ? 'danger'
                        : ws.healthStatus === 'healthy'
                          ? 'success'
                          : 'warning'
                    }
                  >
                    {!ws.isActive ? 'Disabled' : ws.isRevoked ? 'Revoked' : ws.healthStatus}
                  </Badge>
                </div>
              ))
            ) : (
              <p className="text-sm text-zinc-500">No workspaces connected yet.</p>
            )}
          </div>
        </Card>

        <Card>
          <h2 className="text-sm font-semibold tracking-tight">Recent Activity</h2>
          <div className="mt-4 space-y-2.5">
            {activity && activity.length > 0 ? (
              activity.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between border-b border-zinc-100 pb-2.5 text-xs last:border-0 dark:border-white/[0.06]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-mono font-medium">
                      {item.toolName ?? item.action}
                    </p>
                    <p className="text-zinc-500 dark:text-zinc-400">
                      {item.workspace?.teamName ?? 'Global'} ·{' '}
                      {new Date(item.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <Badge tone={item.status === 'SUCCESS' ? 'success' : 'danger'}>
                    {item.status}
                  </Badge>
                </div>
              ))
            ) : (
              <p className="text-sm text-zinc-500">No activity recorded yet.</p>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
