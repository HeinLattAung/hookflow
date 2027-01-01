'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useActionState } from 'react';
import { fieldError, otherError, signIn } from '@/lib/api';
import { safePath } from '@/lib/format';
import { Pigeon } from './drawings';
import { Field } from './forms';
import { Logo } from './logo';
import { Doorstep } from './public/doorstep';
import { Button, Notice } from './ui';

interface State {
  error: Error | null;
  name: string;
  email: string;
  /** Signed in, and the next page is loading. */
  isDone?: boolean;
}
const START: State = { error: null, name: '', email: '' };

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const isNew = mode === 'register';
  const next = useSearchParams().get('next');
  // An action, because React keeps what is sent before the scripts have loaded
  // and sends it then. Otherwise the browser would put it into the address.
  const [state, submit, isSending] = useActionState(
    async (_: State, form: FormData): Promise<State> => {
      try {
        await signIn(mode, Object.fromEntries(form));
      } catch (error) {
        // The form empties itself, so it needs the values for the next try.
        const text = (name: string) => String(form.get(name) ?? '');
        return {
          error: error as Error,
          name: text('name'),
          email: text('email'),
        };
      }
      window.location.assign(safePath(next));
      return { ...START, isDone: true };
    },
    START,
  );
  const action = isNew ? 'Create account' : 'Sign in';
  return (
    <main className="grid min-h-dvh grid-rows-[auto_1fr] lg:grid-cols-2 lg:grid-rows-1">
      <div className="night road flex items-end justify-between gap-x-6 overflow-clip px-4 pt-2 sm:px-6 lg:flex-col lg:items-stretch lg:border-b-0 lg:px-9 lg:pt-8">
        <Link
          href="/"
          className="tap w-fit self-center rounded-control lg:self-start"
        >
          <Logo />
        </Link>
        <Pigeon className="h-12 lg:hidden" />
        <p className="mt-[clamp(1.5rem,5vh,4.5rem)] mb-auto max-w-[5.6em] headline text-display max-lg:hidden">
          Come in, we’re open
        </p>
        <div className="mt-8 max-lg:hidden">
          <Doorstep />
        </div>
      </div>
      <div className="mx-auto w-full max-w-sm self-center px-4 py-10 max-lg:self-start sm:px-0">
        <form className="space-y-4" action={submit}>
          <h1 className="mb-6 headline text-detail">
            {isNew ? 'Create your account' : 'Sign in'}
          </h1>
          {isNew && (
            <Field
              label="Name"
              name="name"
              autoComplete="name"
              defaultValue={state.name}
              error={fieldError(state.error, 'name')}
              required
            />
          )}
          <Field
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={state.email}
            error={fieldError(state.error, 'email')}
            required
          />
          <Field
            label="Password"
            name="password"
            type="password"
            autoComplete={isNew ? 'new-password' : 'current-password'}
            minLength={isNew ? 12 : undefined}
            hint={isNew ? 'At least 12 characters' : undefined}
            error={fieldError(state.error, 'password')}
            required
          />
          <Notice
            error={otherError(state.error, 'name', 'email', 'password')}
          />
          <Button
            type="submit"
            kind="primary"
            className="w-full"
            busy={isSending || !!state.isDone}
          >
            {action}
          </Button>
        </form>
        <p className="mt-6 text-soft">
          {isNew ? 'Already have an account?' : 'New to HookFlow?'}{' '}
          <Link
            href={{
              pathname: isNew ? '/login' : '/register',
              // Someone who came for one page still gets there.
              query: next ? { next } : undefined,
            }}
            className="tap text-ink underline"
          >
            {isNew ? 'Sign in' : 'Create an account'}
          </Link>
        </p>
      </div>
    </main>
  );
}
