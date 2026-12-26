import { useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { api } from './api';
import type { Endpoint, Organization, Project, Role } from './types';

const RANK: Record<Role, number> = {
  viewer: 0,
  developer: 1,
  admin: 2,
  owner: 3,
};

/** The project in the URL. The API checks every role again. */
export function useProject() {
  const { projectId } = useParams<{ projectId: string }>();
  const path = `/v1/projects/${projectId}`;
  const project = useQuery({
    queryKey: [projectId, 'project'],
    queryFn: () => api<Project>(path),
  });
  const organizations = useQuery({
    queryKey: ['organizations'],
    queryFn: () => api<Organization[]>('/v1/organizations'),
  });
  const role = organizations.data?.find(
    ({ id }) => id === project.data?.organizationId,
  )?.role;
  return {
    projectId,
    path,
    project: project.data,
    error: project.error ?? organizations.error,
    /** Undefined while loading. */
    role,
    can: (required: Role) => role !== undefined && RANK[role] >= RANK[required],
  };
}

export function useEndpoints() {
  const { projectId, path } = useProject();
  const query = useQuery({
    queryKey: [projectId, 'endpoints'],
    queryFn: () => api<Endpoint[]>(`${path}/endpoints`),
  });
  return {
    ...query,
    urlOf: (id: string) =>
      query.data?.find((endpoint) => endpoint.id === id)?.url ??
      (query.isPending ? '' : 'Deleted endpoint'),
  };
}
