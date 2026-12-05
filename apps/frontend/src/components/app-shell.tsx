'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Blocks,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Slack,
  Sun,
  Terminal,
  X,
} from 'lucide-react';
import { clsx } from 'clsx';
import { apiFetch } from '@/lib/api';
import { useTheme } from '@/components/providers';

const NAV_ITEMS = [
  { href: '/', label: 'Overview', icon: LayoutDashboard },
  { href: '/workspaces', label: 'Workspaces', icon: Blocks },
  { href: '/search', label: 'Unified Search', icon: Search },
  { href: '/mcp', label: 'MCP Configuration', icon: Terminal },
  { href: '/activity', label: 'Activity Logs', icon: Activity },
  { href: '/permissions', label: 'Permissions', icon: ShieldCheck },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  const { data: user, isError } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () =>
      apiFetch<{ id: string; email: string; name: string }>('/api/auth/me'),
    retry: false,
  });

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    router.push('/login');
  };

  if (pathname === '/login' || pathname === '/register') {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen">
      {/* Desktop Glass Sidebar */}
      <aside className="hidden w-64 flex-col border-r border-zinc-200 bg-white/85 backdrop-blur-2xl dark:border-white/[0.08] dark:bg-black/75 lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-zinc-200 px-5 dark:border-white/[0.07]">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-900/10 bg-zinc-950 text-white dark:border-white/15 dark:bg-white dark:text-zinc-950">
            <Slack className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-semibold tracking-tight text-zinc-950 dark:text-white">
              Slack MCP
            </p>
            <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
              Multi-Workspace Gateway
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={clsx(
                  'group flex min-h-[40px] items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/35 dark:focus-visible:ring-white/40',
                  active
                    ? 'border border-zinc-300 bg-zinc-100 text-zinc-950 shadow-xs dark:border-white/15 dark:bg-white/[0.08] dark:text-white'
                    : 'border border-transparent text-zinc-700 hover:bg-zinc-100/80 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-white/[0.06] dark:hover:bg-white/[0.04] dark:hover:text-zinc-200'
                )}
              >
                <Icon
                  aria-hidden="true"
                  className={clsx(
                    'h-4 w-4 transition-transform duration-150 group-hover:scale-105',
                    active && 'text-zinc-950 dark:text-white'
                  )}
                />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-zinc-200 p-3 dark:border-white/[0.07]">
          <div className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50/90 px-3 py-2 dark:border-white/[0.08] dark:bg-white/[0.03]">
            <div className="min-w-0">
              {user ? (
                <>
                  <p className="truncate text-xs font-semibold text-zinc-950 dark:text-white">
                    {user.name}
                  </p>
                  <p className="truncate text-[11px] text-zinc-600 dark:text-zinc-400">
                    {user.email}
                  </p>
                </>
              ) : isError ? (
                <Link
                  href="/login"
                  className="text-xs font-medium text-zinc-950 underline-offset-4 hover:underline dark:text-white"
                >
                  Sign in required →
                </Link>
              ) : (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Checking session...
                </p>
              )}
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="rounded-lg p-2 text-zinc-600 transition-colors hover:bg-zinc-200/80 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/35 dark:text-zinc-400 dark:hover:bg-white/[0.08] dark:hover:text-white dark:focus-visible:ring-white/40"
              >
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
              {user && (
                <button
                  onClick={handleLogout}
                  aria-label="Sign out"
                  className="rounded-lg p-2 text-zinc-600 transition-colors hover:bg-zinc-200/80 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/35 dark:text-zinc-400 dark:hover:bg-white/[0.08] dark:hover:text-white dark:focus-visible:ring-white/40"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-zinc-200 bg-white/85 px-4 backdrop-blur-xl dark:border-white/[0.08] dark:bg-black/75 lg:hidden">
          <div className="flex items-center gap-2 font-semibold">
            <Slack className="h-5 w-5" aria-hidden="true" />
            <span>Slack MCP</span>
          </div>
          <button
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="rounded-lg p-2 text-zinc-700 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/35 dark:text-zinc-300 dark:hover:bg-white/[0.06] dark:focus-visible:ring-white/40"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </header>

        {mobileOpen && (
          <div className="border-b border-zinc-200 bg-white/95 p-3 backdrop-blur-xl dark:border-white/[0.08] dark:bg-black/90 lg:hidden">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[42px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-white/[0.06]"
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        )}

        <main className="mx-auto w-full max-w-7xl flex-1 p-5 sm:p-8">{children}</main>
      </div>
    </div>
  );
}
