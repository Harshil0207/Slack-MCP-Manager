'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useTheme } from '@/components/providers';
import { Badge, Button, Card } from '@/components/ui/primitives';

export default function SettingsPage() {
  const { theme, toggleTheme } = useTheme();
  const { data: user } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () =>
      apiFetch<{ id: string; email: string; name: string }>('/api/auth/me'),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Account preferences, theme, and Token Vault security posture.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="font-semibold tracking-tight">Account</h2>
          <p className="text-sm">Name: {user?.name ?? '—'}</p>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Email: {user?.email ?? '—'}
          </p>
          <div className="pt-2">
            <Button size="sm" variant="secondary" onClick={toggleTheme}>
              Switch to {theme === 'dark' ? 'Light' : 'Dark'} Theme
            </Button>
          </div>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <h2 className="font-semibold tracking-tight">Token Vault Security</h2>
          </div>
          <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
            All Slack bot tokens, user tokens, and refresh tokens are encrypted at rest with
            AES-256-GCM using unique 96-bit nonces and key versioning. Tokens are never
            exposed to the frontend or Claude MCP responses.
          </p>
          <Badge tone="success">AES-256-GCM Active</Badge>
        </Card>
      </div>
    </div>
  );
}
