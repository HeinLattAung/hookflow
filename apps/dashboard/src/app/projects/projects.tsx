'use client';

import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { TopBar } from '@/components/project-shell';
import { Button, Dialog, Field, Heading, Notice, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { slugFor } from '@/lib/format';
import type { Organization, Project } from '@/lib/types';

export function Projects() {
  const [creatingIn, setCreatingIn] = useState<Organization | 'new' | null>(
    null,
  );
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
  return (
    <>
      <TopBar />
      <main className="mx-auto max-w-3xl px-4 py-7">
        <Notice error={organizations.error} />
        {organizations.data?.length === 0 && (
          <div className="mx-auto max-w-sm">
            <h1 className="text-2xl font-semibold tracking-tight">
              Create your first project
            </h1>
            <p className="mt-1 mb-5 text-muted">
              A project holds the endpoints, keys and events of one app. An
              organization holds your projects and the people who can see them.
            </p>
            <CreateProject organization="new" />
          </div>
        )}
        {!!organizations.data?.length && (
          <>
            <Heading title="Projects">
              <Button onClick={() => setCreatingIn('new')}>
                New organization
              </Button>
            </Heading>
            <div className="space-y-8">
              {organizations.data.map((organization, index) => (
                <section key={organization.id}>
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="font-semibold">{organization.name}</h2>
                    {['owner', 'admin'].includes(organization.role) && (
                      <Button onClick={() => setCreatingIn(organization)}>
                        New project
                      </Button>
                    )}
                  </div>
                  <Notice error={projects[index]?.error ?? null} />
                  <Panel>
                    <ul className="divide-y divide-line">
                      {projects[index]?.data?.map(({ id, name }) => (
                        <li key={id}>
                          <Link
                            href={`/projects/${id}`}
                            className="block px-4 py-3 font-medium hover:bg-page"
                          >
                            {name}
                          </Link>
                        </li>
                      ))}
                      {projects[index]?.data?.length === 0 && (
                        <li className="px-4 py-3 text-muted">
                          No projects yet
                        </li>
                      )}
                    </ul>
                  </Panel>
                </section>
              ))}
            </div>
          </>
        )}
        {creatingIn && (
          <Dialog
            title={creatingIn === 'new' ? 'New organization' : 'New project'}
            onClose={() => setCreatingIn(null)}
          >
            <CreateProject organization={creatingIn} />
          </Dialog>
        )}
      </main>
    </>
  );
}

function CreateProject({
  organization,
}: {
  organization: Organization | 'new';
}) {
  const router = useRouter();
  const queries = useQueryClient();
  // Kept, so trying again after an error does not create a second one.
  const [organizationId, setOrganizationId] = useState(
    organization === 'new' ? null : organization.id,
  );
  const create = useMutation({
    mutationFn: async (form: FormData) => {
      let id = organizationId;
      if (!id) {
        const name = String(form.get('organization'));
        ({ id } = await api<Organization>('/v1/organizations', {
          method: 'POST',
          body: { name, slug: slugFor(name) },
        }));
        setOrganizationId(id);
      }
      const name = String(form.get('project'));
      return api<Project>(`/v1/organizations/${id}/projects`, {
        method: 'POST',
        body: { name, slug: slugFor(name) },
      });
    },
    onSuccess: async ({ id }) => {
      // The project page reads the user's role from here.
      await queries.invalidateQueries({ queryKey: ['organizations'] });
      router.push(`/projects/${id}`);
    },
  });
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        create.mutate(new FormData(event.currentTarget));
      }}
    >
      {organization === 'new' && (
        <Field
          label="Organization name"
          name="organization"
          maxLength={100}
          readOnly={organizationId !== null}
          required
        />
      )}
      <Field label="Project name" name="project" maxLength={100} required />
      <Notice error={create.error} />
      <Button
        type="submit"
        kind="primary"
        busy={create.isPending || create.isSuccess}
      >
        Create project
      </Button>
    </form>
  );
}
