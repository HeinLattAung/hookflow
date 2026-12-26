import { type ReactNode, Suspense } from 'react';
import { ProjectShell } from '@/components/project-shell';

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <ProjectShell>
      {/* The pages read filters from the URL, which only the browser knows. */}
      <Suspense>{children}</Suspense>
    </ProjectShell>
  );
}
