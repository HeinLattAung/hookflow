'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { ApiError } from '@/lib/api';
import { useProject } from '@/lib/use-project';
import { AccountMenu } from './account-menu';
import { Logo } from './logo';
import { Empty, Notice } from './ui';

const PAGES = [
  ['', 'Overview'],
  ['/events', 'Events'],
  ['/deliveries', 'Deliveries'],
  ['/replays', 'Replays'],
  ['/endpoints', 'Endpoints'],
  ['/api-keys', 'API keys'],
];

export function TopBar({ children }: { children?: ReactNode }) {
  return (
    <header className="bg-surface">
      <div className="airmail h-1.5" />
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <Link href="/projects" aria-label="HookFlow, all projects">
          <Logo />
        </Link>
        {children}
        <div className="ml-auto min-w-0">
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}

export function ProjectShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { projectId, project, error } = useProject();
  const base = `/projects/${projectId}`;
  // The API answers 400 to an ID that is not a UUID.
  const missing =
    error instanceof ApiError && [400, 403, 404].includes(error.status);
  return (
    <>
      <TopBar>
        <span className="truncate font-medium">{project?.name}</span>
      </TopBar>
      {!missing && (
        <nav
          aria-label="Project"
          className="overflow-x-auto border-b border-line bg-surface"
        >
          <ul className="mx-auto flex max-w-6xl gap-5 px-4">
            {PAGES.map(([path, name]) => {
              const isCurrent = path
                ? pathname.startsWith(base + path)
                : pathname === base;
              return (
                <li key={path}>
                  <Link
                    href={base + path}
                    aria-current={isCurrent ? 'page' : undefined}
                    className={`-mb-px block border-b-2 py-2.5 whitespace-nowrap ${isCurrent ? 'border-blue font-medium' : 'border-transparent text-muted hover:text-ink'}`}
                  >
                    {name}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
      <main className="mx-auto max-w-6xl px-4 py-7">
        {missing ? (
          <Empty title="This project does not exist, or you are not a member">
            <Link href="/projects" className="text-blue-ink underline">
              See your projects
            </Link>
          </Empty>
        ) : error ? (
          <Notice error={error} />
        ) : (
          children
        )}
      </main>
    </>
  );
}
