'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { RegisterSchema } from '@slack-mcp/shared';
import { z } from 'zod';
import { Slack } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Button, Card } from '@/components/ui/primitives';

type RegisterForm = z.infer<typeof RegisterSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({ resolver: zodResolver(RegisterSchema) });

  const onSubmit = async (values: RegisterForm) => {
    setServerError(null);
    try {
      await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      await queryClient.invalidateQueries();
      router.push('/');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Registration failed');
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
            <h1 className="text-lg font-semibold tracking-tight">Create your account</h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Multi-Workspace Slack MCP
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
            <label htmlFor="reg-name" className="mb-1.5 block text-xs font-medium">
              Name
            </label>
            <input
              id="reg-name"
              type="text"
              {...register('name')}
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              placeholder="Harsh"
            />
            {errors.name && (
              <p className="mt-1 text-xs text-rose-400">{errors.name.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="reg-email" className="mb-1.5 block text-xs font-medium">
              Email
            </label>
            <input
              id="reg-email"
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
            <label htmlFor="reg-password" className="mb-1.5 block text-xs font-medium">
              Password
            </label>
            <input
              id="reg-password"
              type="password"
              {...register('password')}
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              placeholder="At least 8 characters"
            />
            {errors.password && (
              <p className="mt-1 text-xs text-rose-400">{errors.password.message}</p>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Creating account...' : 'Create account'}
          </Button>
        </form>

        <p className="text-center text-xs text-zinc-500 dark:text-zinc-400">
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-zinc-900 underline-offset-4 hover:underline dark:text-white">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
