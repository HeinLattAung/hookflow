import { type ReactNode, Suspense } from 'react';
import { ProjectShell } from '@/components/project-shell';
import { Loading } from '@/components/ui';

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <ProjectShell>
      {/* The pages read filters from the URL, which only the browser knows.
          Not a loading.tsx: React shows that for at least 300 ms, also when the
          next page is ready at once. Here the old page stays until then. */}
      <Suspense fallback={<Loading />}>{children}</Suspense>
    </ProjectShell>
  );
}
