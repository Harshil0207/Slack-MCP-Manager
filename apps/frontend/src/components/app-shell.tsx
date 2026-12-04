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
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950 lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5 dark:border-slate-800">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Slack className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-semibold">Slack MCP</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Multi-Workspace Gateway
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={clsx(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-indigo-600/10 text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-900'
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3 dark:border-slate-800">
          <div className="flex items-center justify-between px-2 py-1.5">
            <div className="min-w-0">
              {user ? (
                <>
                  <p className="truncate text-xs font-semibold">{user.name}</p>
                  <p className="truncate text-[11px] text-slate-500">{user.email}</p>
                </>
              ) : isError ? (
                <Link href="/login" className="text-xs font-medium text-indigo-500">
                  Sign in required →
                </Link>
              ) : (
                <p className="text-xs text-slate-400">Checking session...</p>
              )}
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>
              {user && (
                <button
                  onClick={handleLogout}
                  aria-label="Sign out"
                  className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-950 lg:hidden">
          <div className="flex items-center gap-2 font-semibold">
            <Slack className="h-5 w-5 text-indigo-500" />
            <span>Slack MCP</span>
          </div>
          <button
            onClick={() => setMobileOpen((v) => !v)}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </header>

        {mobileOpen && (
          <div className="border-b border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950 lg:hidden">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-900"
                >
                  <Icon className="h-4 w-4" />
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
