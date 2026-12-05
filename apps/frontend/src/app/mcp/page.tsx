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
            'C:/Projects/slack-mcp-manager/apps/backend/dist/mcp/stdio.js',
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
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Connect Claude Desktop (stdio) or Remote Claude (Streamable HTTP) to your single gateway.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold tracking-tight">Remote Streamable HTTP</h2>
            <Badge tone="success">{status?.status ?? 'online'}</Badge>
          </div>
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">MCP Endpoint URL</p>
            <code className="mt-1.5 block rounded-xl border border-zinc-200 bg-zinc-100 px-3.5 py-2.5 font-mono text-xs text-zinc-900 dark:border-white/10 dark:bg-black/60 dark:text-zinc-200">
              {mcpUrl}
            </code>
          </div>
          <div className="space-y-2">
            <Button
              size="sm"
              onClick={() => tokenMutation.mutate()}
              disabled={tokenMutation.isPending}
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              Generate Remote MCP Bearer Token
            </Button>
            {mcpToken && (
              <div className="rounded-xl border border-amber-600/30 bg-amber-50 p-3 text-xs dark:border-amber-500/30 dark:bg-amber-500/10">
                <p className="font-medium text-amber-800 dark:text-amber-300">
                  Copy this token now (never store raw Slack tokens in Claude):
                </p>
                <code className="mt-1 block break-all font-mono text-zinc-900 dark:text-zinc-200">{mcpToken}</code>
              </div>
            )}
          </div>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-semibold tracking-tight">
              <Terminal className="h-4 w-4 text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
              Claude Desktop Local stdio
            </h2>
            <Button size="sm" variant="secondary" onClick={copyConfig}>
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copied ? 'Copied' : 'Copy JSON'}
            </Button>
          </div>
          <pre className="overflow-x-auto rounded-xl border border-zinc-200 bg-zinc-100 p-3.5 font-mono text-xs text-zinc-900 dark:border-white/10 dark:bg-black/70 dark:text-zinc-200">
            {stdioConfig}
          </pre>
        </Card>
      </div>

      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold tracking-tight">
            Available MCP Tools ({tools?.length ?? 0})
          </h2>
          <Badge tone="info">Unified Single-Catalog Gateway</Badge>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tools?.map((t) => (
            <div
              key={t.name}
              className="rounded-xl border border-zinc-200/70 bg-white/40 p-3.5 transition-colors hover:border-white/20 dark:border-white/[0.07] dark:bg-white/[0.02]"
            >
              <div className="flex items-center justify-between gap-2">
                <code className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {t.name}
                </code>
                <Badge tone="neutral">{t.category}</Badge>
              </div>
              <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                {t.description}
              </p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
