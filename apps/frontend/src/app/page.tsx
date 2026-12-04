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
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Unified multi-workspace Slack MCP status, usage, and health.
          </p>
        </div>
        <Link href="/workspaces">
          <Button>
            <Plus className="h-4 w-4" />
            Manage Workspaces
          </Button>
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Connected Workspaces</span>
            <Layers className="h-4 w-4 text-indigo-500" />
          </div>
          <p className="mt-2 text-2xl font-bold">{totalWs}</p>
          <p className="mt-1 text-xs text-slate-500">
            {activeWs} active · {disconnectedWs} inactive
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total MCP / API Calls (7d)</span>
            <Activity className="h-4 w-4 text-sky-500" />
          </div>
          <p className="mt-2 text-2xl font-bold">{analytics?.totalRequests ?? 0}</p>
          <p className="mt-1 text-xs text-slate-500">
            Avg latency {analytics?.avgDurationMs ?? 0}ms
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Successful Requests</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-500">
            {analytics?.succeeded ?? 0}
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Failed Requests</span>
            <XCircle className="h-4 w-4 text-rose-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-500">
            {analytics?.failed ?? 0}
          </p>
        </Card>
      </div>

      {/* Health & Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-sm font-semibold">Workspace Health</h2>
          <div className="mt-4 space-y-3">
            {workspaces && workspaces.length > 0 ? (
              workspaces.map((ws) => (
                <div
                  key={ws.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200/70 px-3 py-2.5 dark:border-slate-800"
                >
                  <div>
                    <p className="text-sm font-medium">{ws.teamName}</p>
                    <p className="text-xs text-slate-500">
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
              <p className="text-sm text-slate-500">No workspaces connected yet.</p>
            )}
          </div>
        </Card>

        <Card>
          <h2 className="text-sm font-semibold">Recent Activity</h2>
          <div className="mt-4 space-y-2.5">
            {activity && activity.length > 0 ? (
              activity.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between border-b border-slate-100 pb-2 text-xs last:border-0 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {item.toolName ?? item.action}
                    </p>
                    <p className="text-slate-500">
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
              <p className="text-sm text-slate-500">No activity recorded yet.</p>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
