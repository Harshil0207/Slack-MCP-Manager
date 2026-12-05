'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { LoginSchema } from '@slack-mcp/shared';
import { z } from 'zod';
import { Slack } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Button, Card } from '@/components/ui/primitives';

type LoginForm = z.infer<typeof LoginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(LoginSchema) });

  const onSubmit = async (values: LoginForm) => {
    setServerError(null);
    try {
      await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      await queryClient.invalidateQueries();
      router.push('/');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Login failed');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md space-y-6 p-7">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-zinc-900 text-white dark:bg-white dark:text-zinc-950">
            <Slack className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Sign in to Slack MCP</h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Multi-Workspace Gateway
            </p>
          </div>
        </div>

        {serverError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-600/30 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-400"
          >
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="mb-1.5 block text-xs font-medium">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              {...register('email')}
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              placeholder="you@company.com"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-rose-400">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="login-password" className="mb-1.5 block text-xs font-medium">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              {...register('password')}
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              placeholder="••••••••"
            />
            {errors.password && (
              <p className="mt-1 text-xs text-rose-400">{errors.password.message}</p>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>

        <p className="text-center text-xs text-zinc-500 dark:text-zinc-400">
          Need an account?{' '}
          <Link href="/register" className="font-medium text-zinc-900 underline-offset-4 hover:underline dark:text-white">
            Create one
          </Link>
        </p>
      </Card>
    </div>
  );
}
