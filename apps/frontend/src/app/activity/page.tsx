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
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Full execution trail for every MCP tool call and Slack workspace operation.
        </p>
      </div>

      <Card className="flex flex-wrap items-center gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700"
        >
          <option value="">All Statuses</option>
          <option value="SUCCESS">Success</option>
          <option value="FAILURE">Failure</option>
          <option value="PARTIAL">Partial</option>
        </select>

        <input
          type="text"
          value={toolFilter}
          onChange={(e) => setToolFilter(e.target.value)}
          placeholder="Filter by exact tool name (e.g. send_message)"
          className="min-w-[260px] flex-1 rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700"
        />
      </Card>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Workspace</th>
              <th className="px-4 py-3">Tool / Action</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Duration</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
            {logs?.map((row) => (
              <tr key={row.id}>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                  {new Date(row.createdAt).toLocaleString()}
                </td>
                <td className="px-4 py-3 text-xs font-medium">
                  {row.workspace?.teamName ?? 'Global'}
                </td>
                <td className="px-4 py-3">
                  <code className="text-xs">{row.toolName ?? row.action}</code>
                </td>
                <td className="px-4 py-3">
                  <Badge tone={row.status === 'SUCCESS' ? 'success' : 'danger'}>
                    {row.status}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-xs text-slate-500">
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
