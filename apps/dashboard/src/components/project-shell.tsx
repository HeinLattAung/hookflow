'use client';

import type { ReactNode } from 'react';
import { useProject } from '@/lib/use-project';
import { Frame } from './frame';
import { Missing } from './missing';
import { Fetching, isMissing } from './states';

export function ProjectShell({ children }: { children: ReactNode }) {
  const { projectId, project, organization, can, status } = useProject();
  if (isMissing(status.error)) {
    return (
      <Frame>
        <Missing
          title="This project does not exist"
          href="/projects"
          link="See your projects"
        >
          Or you are not a member of its organization.
        </Missing>
      </Frame>
    );
  }
  return (
    <Frame
      current={{
        id: projectId,
        project,
        organization: organization?.name,
        canEdit: can('developer'),
        canManage: can('admin'),
      }}
    >
      {status.error && !(project && organization) ? (
        <Fetching query={status} />
      ) : (
        children
      )}
    </Frame>
  );
}
