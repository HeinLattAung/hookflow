import { useQueries, useQuery } from '@tanstack/react-query';
import { api } from './api';
import type { Organization, Project } from './types';

/** Every organization of the user, each with its projects. */
export function useWorkspaces() {
  const organizations = useQuery({
    queryKey: ['organizations'],
    queryFn: () => api<Organization[]>('/v1/organizations'),
  });
  const projects = useQueries({
    queries: (organizations.data ?? []).map(({ id }) => ({
      queryKey: ['organizations', id, 'projects'],
      queryFn: () => api<Project[]>(`/v1/organizations/${id}/projects`),
    })),
  });
  return {
    organizations,
    workspaces: organizations.data?.map((organization, index) => ({
      organization,
      projects: projects[index]!,
    })),
  };
}
