'use client';

import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { signIn } from '@/lib/api';
import { safePath } from '@/lib/format';
import { Logo } from './logo';
import { Button, Field, Notice } from './ui';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const isNew = mode === 'register';
  const submit = useMutation({
    mutationFn: (form: FormData) => signIn(mode, Object.fromEntries(form)),
    onSuccess: () => {
      const next = new URLSearchParams(window.location.search).get('next');
      window.location.assign(safePath(next));
    },
  });
  const action = isNew ? 'Create account' : 'Sign in';
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <div className="w-full max-w-sm">
        <div className="airmail rounded-xl p-2.5">
          <form
            className="space-y-4 rounded-md bg-surface p-6"
            onSubmit={(event) => {
              event.preventDefault();
              submit.mutate(new FormData(event.currentTarget));
            }}
          >
            <Logo />
            <h1 className="text-xl font-semibold">
              {isNew ? 'Create your account' : 'Sign in'}
            </h1>
            {isNew && (
              <Field label="Name" name="name" autoComplete="name" required />
            )}
            <Field
              label="Email"
              name="email"
              type="email"
              autoComplete="email"
              required
            />
            <Field
              label="Password"
              name="password"
              type="password"
              autoComplete={isNew ? 'new-password' : 'current-password'}
              minLength={isNew ? 12 : undefined}
              hint={isNew ? 'At least 12 characters' : undefined}
              required
            />
            <Notice error={submit.error} />
            <Button
              type="submit"
              kind="primary"
              className="w-full"
              busy={submit.isPending || submit.isSuccess}
            >
              {action}
            </Button>
          </form>
        </div>
        <p className="mt-4 text-center text-muted">
          {isNew ? 'Already have an account?' : 'New to HookFlow?'}{' '}
          <Link
            href={isNew ? '/login' : '/register'}
            className="text-blue-ink underline"
          >
            {isNew ? 'Sign in' : 'Create an account'}
          </Link>
        </p>
      </div>
    </main>
  );
}
