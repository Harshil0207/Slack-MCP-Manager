'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { Badge, Card, LoadingState } from '@/components/ui/primitives';

interface AuditRow {
  id: string;
  action: string;
  toolName: string | null;
  status: string;
  durationMs: number | null;
  createdAt: string;
  workspace?: { teamName: string } | null;
  metadata?: Record<string, unknown> | null;
}

export default function ActivityPage() {
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [toolFilter, setToolFilter] = useState<string>('');

  const { data: logs, isLoading } = useQuery({
    queryKey: ['activity', statusFilter, toolFilter],
    queryFn: () => {
      const params = new URLSearchParams({ limit: '100' });
      if (statusFilter) params.set('status', statusFilter);
      if (toolFilter) params.set('toolName', toolFilter);
      return apiFetch<AuditRow[]>(`/api/activity?${params.toString()}`);
    },
  });

  if (isLoading) return <LoadingState label="Loading audit logs..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Activity & Audit Logs</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Full execution trail for every MCP tool call and Slack workspace operation.
        </p>
      </div>

      <Card className="flex flex-wrap items-center gap-3">
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="glass-input rounded-xl px-3.5 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="SUCCESS">Success</option>
          <option value="FAILURE">Failure</option>
          <option value="PARTIAL">Partial</option>
        </select>

        <input
          type="text"
          aria-label="Filter by tool name"
          value={toolFilter}
          onChange={(e) => setToolFilter(e.target.value)}
          placeholder="Filter by exact tool name (e.g. send_message)"
          className="glass-input min-w-[260px] flex-1 rounded-xl px-3.5 py-2 text-sm"
        />
      </Card>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200/80 text-xs uppercase tracking-wider text-zinc-500 dark:border-white/[0.08] dark:text-zinc-400">
            <tr>
              <th className="px-5 py-3.5">Timestamp</th>
              <th className="px-5 py-3.5">Workspace</th>
              <th className="px-5 py-3.5">Tool / Action</th>
              <th className="px-5 py-3.5">Status</th>
              <th className="px-5 py-3.5">Duration</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200/70 dark:divide-white/[0.06]">
            {logs?.map((row) => (
              <tr
                key={row.id}
                className="transition-colors hover:bg-zinc-50/50 dark:hover:bg-white/[0.02]"
              >
                <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-zinc-500 dark:text-zinc-400">
                  {new Date(row.createdAt).toLocaleString()}
                </td>
                <td className="px-5 py-3.5 text-xs font-medium">
                  {row.workspace?.teamName ?? 'Global'}
                </td>
                <td className="px-5 py-3.5">
                  <code className="font-mono text-xs text-zinc-900 dark:text-zinc-200">
                    {row.toolName ?? row.action}
                  </code>
                </td>
                <td className="px-5 py-3.5">
                  <Badge tone={row.status === 'SUCCESS' ? 'success' : 'danger'}>
                    {row.status}
                  </Badge>
                </td>
                <td className="px-5 py-3.5 font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                  {row.durationMs !== null ? `${row.durationMs} ms` : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
