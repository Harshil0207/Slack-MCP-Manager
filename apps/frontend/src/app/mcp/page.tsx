'use client';

import React, { useEffect, useState } from 'react';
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

function CopyButton({ label, value }: { label: string; value: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'error'>('idle');
  useEffect(() => {
    if (state === 'idle') return;
    const timeout = setTimeout(() => setState('idle'), 3000);
    return () => clearTimeout(timeout);
  }, [state]);
  return (
    <Button size="sm" variant="secondary" aria-live="polite" onClick={async () => {
      try {
        await navigator.clipboard.writeText(value);
        setState('copied');
      } catch {
        setState('error');
      }
    }}>
      {state === 'copied' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      {state === 'copied' ? 'Copied' : state === 'error' ? 'Copy failed' : label}
    </Button>
  );
}

const sessionCommands = {
  'Windows (PowerShell)': "$env:SLACK_MCP_TOKEN = [System.Net.NetworkCredential]::new('', (Read-Host 'Paste MCP token' -AsSecureString)).Password; claude",
  'macOS (zsh)': "read -rs 'SLACK_MCP_TOKEN?Paste MCP token: ' && printf '\\n' && export SLACK_MCP_TOKEN && claude",
};
type Platform = keyof typeof sessionCommands;

function Command({ title, command }: { title: string; command: string }) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium">{title}</h3>
        <CopyButton key={command} label="Copy command" value={command} />
      </div>
      <pre className="whitespace-pre-wrap break-all rounded-xl border border-zinc-200 bg-zinc-100 p-3 font-mono text-xs dark:border-white/10 dark:bg-black/60">
        <code>{command}</code>
      </pre>
    </div>
  );
}

export default function McpConfigPage() {
  const [platform, setPlatform] = useState<Platform>('Windows (PowerShell)');
  const [showToken, setShowToken] = useState(false);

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
    onSuccess: () => setShowToken(false),
  });

  const mcpToken = tokenMutation.data?.mcpToken;
  const endpoint = `${getApiBaseUrl().replace(/\/+$/, '')}/mcp`;
  const mcpUrl = typeof window === 'undefined' ? endpoint : new URL(endpoint, window.location.origin).href;
  const isHostedGateway = mcpUrl === 'https://slack-mcp-manager.onrender.com/mcp';
  const registerCommand = `claude mcp add --scope project --transport http slack-manager '${mcpUrl.replace(/'/g, '%27')}' --header 'Authorization: Bearer \${SLACK_MCP_TOKEN}'`;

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
            VAULT_ENCRYPTION_KEY_V1: '<YOUR_VAULT_KEY>',
          },
        },
      },
    },
    null,
    2
  );

  if (isLoading) return <LoadingState label="Loading MCP configuration..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">MCP Configuration</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Use one MCP connection for your authorized Slack workspaces.
        </p>
      </div>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight"><Terminal size={18} aria-hidden="true" />Connect with Claude Code</h2>
          {status?.status && <Badge tone="info">{status.status}</Badge>}
        </div>
        {isHostedGateway && (
          <div className="space-y-2">
            <Command title="Start from Windows or macOS" command="npx --yes https://slack-mcp-manager.vercel.app/slack-mcp-claude-1.1.0.tgz" />
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              With Node.js 20+ and Claude Code installed, run this in your project folder.
              Review your Manager email and connected Slack workspaces, then start Claude or switch accounts.
            </p>
          </div>
        )}
        <details open={!isHostedGateway || undefined}>
          <summary className="cursor-pointer text-sm font-medium">Manual connection with an MCP token</summary>
          <div className="mt-3 space-y-4">
            <div role="group" aria-label="Terminal platform" className="flex flex-wrap gap-2">
              {(Object.keys(sessionCommands) as Platform[]).map((os) => (
                <Button key={os} size="sm" variant={platform === os ? 'primary' : 'secondary'} aria-pressed={platform === os} onClick={() => setPlatform(os)}>{os}</Button>
              ))}
            </div>
            <Command title="1. Register the gateway once in your project folder" command={registerCommand} />
            <Command title="2. Start Claude in the same folder" command={sessionCommands[platform]} />
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              When the terminal asks for the MCP token, paste the token from this page. In Claude, open <code>/mcp</code> and approve <code>slack-manager</code> if prompted.
            </p>
            <div className="space-y-2">
              <Button
                size="sm"
                onClick={() => tokenMutation.mutate()}
                disabled={tokenMutation.isPending}
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                Generate Remote MCP Bearer Token
              </Button>
              {tokenMutation.isError && <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">{tokenMutation.error.message}</p>}
              {mcpToken && (
                <div className="rounded-xl border border-amber-600/30 bg-amber-50 p-3 text-xs dark:border-amber-500/30 dark:bg-amber-500/10">
                  <div className="flex flex-wrap items-center gap-2">
                    <CopyButton key={tokenMutation.submittedAt} label="Copy MCP token" value={mcpToken} />
                    <Button variant="ghost" size="sm" aria-expanded={showToken} onClick={() => setShowToken(!showToken)}>{showToken ? 'Hide token' : 'Show token'}</Button>
                    <span>Valid for 30 days</span>
                  </div>
                  {showToken && <code className="mt-2 block select-all break-all">{mcpToken}</code>}
                </div>
              )}
            </div>
          </div>
        </details>
        <p className="text-sm">In Claude, try <span className="font-medium">“List my workspaces, then list up to three public channels in each.”</span></p>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="font-semibold tracking-tight">Remote Streamable HTTP</h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">MCP Endpoint URL</p>
          <code className="block break-all text-sm">{mcpUrl}</code>
        </Card>
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-semibold tracking-tight">
              <Terminal className="h-4 w-4 text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
              Claude Desktop Local stdio
            </h2>
            <CopyButton label="Copy JSON" value={stdioConfig} />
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
