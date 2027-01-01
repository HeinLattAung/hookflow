import { useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import { api } from './api';
import { hasRole } from './roles';
import { signsOf } from './signs';
import type {
  ApiKey,
  Endpoint,
  Organization,
  Project,
  Role,
  User,
} from './types';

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
  const organization = organizations.data?.find(
    ({ id }) => id === project.data?.organizationId,
  );
  const role = organization?.role;
  return {
    projectId,
    path,
    project: project.data,
    organization,
    /** Of both requests, for the frame. */
    status: {
      error: project.error ?? organizations.error,
      isLoading: project.isLoading || organizations.isLoading,
      isFetching: project.isFetching || organizations.isFetching,
      refetch: () => Promise.all([project.refetch(), organizations.refetch()]),
    },
    /** Undefined while loading. */
    role,
    can: (required: Role) => role !== undefined && hasRole(role, required),
  };
}

/** The signed-in user. */
export const useUser = () =>
  useQuery({ queryKey: ['me'], queryFn: () => api<User>('/v1/me') });

export function useEndpoints() {
  const { projectId, path } = useProject();
  const query = useQuery({
    queryKey: [projectId, 'endpoints'],
    queryFn: () => api<Endpoint[]>(`${path}/endpoints`),
  });
  const { data, isPending } = query;
  const shops = useMemo(() => {
    const signs = signsOf(data ?? []);
    const byAge = (data ?? []).toSorted((a, b) =>
      a.createdAt.localeCompare(b.createdAt),
    );
    return new Map(
      byAge.map(({ id }, number) => [id, { sign: signs.get(id)!, number }]),
    );
  }, [data]);
  return {
    ...query,
    /** False for a deleted one, which past deliveries still name. */
    has: (id: string) => !!data?.some((endpoint) => endpoint.id === id),
    /** How it is drawn. Undefined for a deleted one. */
    shopOf: (id: string) => shops.get(id),
    urlOf: useCallback(
      (id: string) =>
        data?.find((endpoint) => endpoint.id === id)?.url ??
        (isPending ? '' : 'Deleted endpoint'),
      [data, isPending],
    ),
  };
}

/** Their names and dates. The key itself is only shown when it is created. */
export function useApiKeys() {
  const { projectId, path } = useProject();
  return useQuery({
    queryKey: [projectId, 'api-keys'],
    queryFn: () => api<ApiKey[]>(`${path}/api-keys`),
  });
}
