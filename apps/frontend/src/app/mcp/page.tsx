'use client';

import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Check, Copy, KeyRound, Terminal } from 'lucide-react';
import { apiFetch, getApiBaseUrl } from '@/lib/api';
import { Badge, Button, Card, LoadingState } from '@/components/ui/primitives';

interface ToolMeta {
  name: string;
  category: string;
  description: string;
  requiredPermission: string;
}

interface McpStatus {
  status: string;
  transports: string[];
  activeHttpSessions: number;
  toolCount: number;
}

export default function McpConfigPage() {
  const [mcpToken, setMcpToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const { data: tools, isLoading } = useQuery({
    queryKey: ['mcp', 'tools'],
    queryFn: () => apiFetch<ToolMeta[]>('/api/mcp/tools'),
  });

  const { data: status } = useQuery({
    queryKey: ['mcp', 'status'],
    queryFn: () => apiFetch<McpStatus>('/api/mcp/status'),
  });

  const tokenMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ mcpToken: string }>('/api/auth/mcp-token', { method: 'POST' }),
    onSuccess: (d) => setMcpToken(d.mcpToken),
  });

  const apiBase = getApiBaseUrl();
  const mcpUrl = `${apiBase}/mcp`;

  const stdioConfig = JSON.stringify(
    {
      mcpServers: {
        'slack-multi-workspace': {
          command: 'node',
          args: [
            'C:/Users/harsh/.gemini/antigravity/scratch/slack-mcp-manager/apps/backend/dist/mcp/stdio.js',
          ],
          env: {
            DATABASE_URL: '<YOUR_DATABASE_URL>',
            REDIS_URL: 'redis://localhost:6379',
            VAULT_ENCRYPTION_KEY_V1: '<YOUR_VAULT_KEY>',
          },
        },
      },
    },
    null,
    2
  );

  const copyConfig = async () => {
    await navigator.clipboard.writeText(stdioConfig);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (isLoading) return <LoadingState label="Loading MCP configuration..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">MCP Configuration</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Connect Claude Desktop (stdio) or Remote Claude (Streamable HTTP) to your single gateway.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Remote Streamable HTTP</h2>
            <Badge tone="success">{status?.status ?? 'online'}</Badge>
          </div>
          <div>
            <p className="text-xs text-slate-500">MCP Endpoint URL</p>
            <code className="mt-1 block rounded-lg bg-slate-100 px-3 py-2 text-xs dark:bg-slate-950">
              {mcpUrl}
            </code>
          </div>
          <div className="space-y-2">
            <Button
              size="sm"
              onClick={() => tokenMutation.mutate()}
              disabled={tokenMutation.isPending}
            >
              <KeyRound className="h-3.5 w-3.5" />
              Generate Remote MCP Bearer Token
            </Button>
            {mcpToken && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
                <p className="font-medium text-amber-400">
                  Copy this token now (never store raw Slack tokens in Claude):
                </p>
                <code className="mt-1 block break-all text-slate-200">{mcpToken}</code>
              </div>
            )}
          </div>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-semibold">
              <Terminal className="h-4 w-4 text-indigo-500" />
              Claude Desktop Local stdio
            </h2>
            <Button size="sm" variant="secondary" onClick={copyConfig}>
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy JSON'}
            </Button>
          </div>
          <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-200">
            {stdioConfig}
          </pre>
        </Card>
      </div>

      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Available MCP Tools ({tools?.length ?? 0})</h2>
          <Badge tone="info">Unified Single-Catalog Gateway</Badge>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tools?.map((t) => (
            <div
              key={t.name}
              className="rounded-lg border border-slate-200/70 p-3 dark:border-slate-800"
            >
              <div className="flex items-center justify-between gap-2">
                <code className="text-xs font-semibold text-indigo-400">{t.name}</code>
                <Badge tone="neutral">{t.category}</Badge>
              </div>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                {t.description}
              </p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
