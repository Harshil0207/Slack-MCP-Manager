import React from 'react';
import { Loader2 } from 'lucide-react';
import { clsx } from 'clsx';

export function Card({
  className,
  interactive = false,
  children,
}: {
  className?: string;
  interactive?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={clsx(
        'glass-surface rounded-2xl p-5 transition-all duration-200',
        interactive && 'glass-surface-hover hover:-translate-y-0.5',
        className
      )}
    >
      {children}
    </div>
  );
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md';
}) {
  const variants = {
    primary:
      'bg-zinc-950 text-white hover:bg-zinc-800 shadow-sm dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200 dark:shadow-[0_1px_20px_-4px_rgba(255,255,255,0.28)] active:scale-[0.98] disabled:opacity-50',
    secondary:
      'border border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-100 dark:border-white/12 dark:bg-white/[0.04] dark:text-zinc-100 dark:hover:bg-white/[0.09] dark:hover:border-white/25 backdrop-blur-md',
    danger:
      'border border-rose-500/35 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-500/12 dark:text-rose-300 dark:hover:bg-rose-500/25 backdrop-blur-md disabled:opacity-50',
    ghost:
      'text-zinc-700 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-zinc-100',
  };
  const sizes = {
    sm: 'min-h-[36px] px-3 py-1.5 text-xs',
    md: 'min-h-[42px] px-4 py-2 text-sm',
  };

  return (
    <button
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/35 dark:focus-visible:ring-white/40 disabled:cursor-not-allowed',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Badge({
  tone = 'neutral',
  children,
}: {
  tone?: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  children: React.ReactNode;
}) {
  const tones = {
    success:
      'border border-emerald-600/25 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
    warning:
      'border border-amber-600/25 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
    danger:
      'border border-rose-600/25 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300',
    info:
      'border border-zinc-300 bg-zinc-100 text-zinc-800 dark:border-white/15 dark:bg-white/[0.07] dark:text-zinc-200',
    neutral:
      'border border-zinc-300/80 bg-zinc-100/80 text-zinc-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-400',
  };
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium tracking-wide',
        tones[tone]
      )}
    >
      {children}
    </span>
  );
}

export function LoadingState({ label = 'Loading...' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-center gap-2.5 py-16 text-sm text-zinc-600 dark:text-zinc-400"
    >
      <Loader2 className="h-4 w-4 animate-spin text-zinc-500 dark:text-zinc-400" />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center justify-center py-14 text-center">
      <h3 className="text-base font-semibold tracking-tight">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-zinc-600 dark:text-zinc-400">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </Card>
  );
}
