'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Frame } from '@/components/frame';
import { Field } from '@/components/forms';
import { Dialog } from '@/components/overlays';
import { Fetching } from '@/components/states';
import { Button, Heading, Notice, Panel } from '@/components/ui';
import { api, fieldError, otherError } from '@/lib/api';
import { slugFor } from '@/lib/format';
import type { Organization, Project } from '@/lib/types';
import { useWorkspaces } from '@/lib/use-workspaces';

export function Projects() {
  const [creatingIn, setCreatingIn] = useState<Organization | 'new' | null>(
    null,
  );
  const { organizations, workspaces } = useWorkspaces();
  return (
    <Frame>
      <Fetching query={organizations} />
      {workspaces?.length === 0 && (
        <div className="mx-auto max-w-sm">
          <h1 className="text-title-phone font-semibold">
            Create your first project
          </h1>
          <p className="mt-2 mb-6 text-soft">
            A project holds the endpoints, keys and events of one app. An
            organization holds your projects and the people who can see them.
          </p>
          <CreateProject organization="new" />
        </div>
      )}
      {!!workspaces?.length && (
        <>
          <Heading title="Projects">
            <Button onClick={() => setCreatingIn('new')}>
              New organization
            </Button>
          </Heading>
          <div className="space-y-10">
            {workspaces.map(({ organization, projects }) => (
              <section key={organization.id}>
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="text-section font-semibold">
                    {organization.name}
                  </h2>
                  {['owner', 'admin'].includes(organization.role) && (
                    <Button onClick={() => setCreatingIn(organization)}>
                      New project
                    </Button>
                  )}
                </div>
                <Fetching query={projects} />
                <Panel>
                  <ul className="divide-y divide-line border-y border-line">
                    {projects.data?.map(({ id, name }) => (
                      <li key={id}>
                        <Link
                          href={`/projects/${id}`}
                          className="block px-3 py-3 font-medium hover:bg-tint"
                        >
                          {name}
                        </Link>
                      </li>
                    ))}
                    {projects.data?.length === 0 && (
                      <li className="px-3 py-3 text-soft">No projects yet</li>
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
    </Frame>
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
  // Both names are `name` for the API, and the organization comes first.
  const wrongName = fieldError(create.error, 'name');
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
          error={organizationId === null ? wrongName : undefined}
          required
        />
      )}
      <Field
        label="Project name"
        name="project"
        maxLength={100}
        error={organizationId === null ? undefined : wrongName}
        required
      />
      <Notice error={otherError(create.error, 'name')} />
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
