'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Band, BandButton } from '@/components/band';
import { Pigeon, PostOffice } from '@/components/drawings';
import { Frame } from '@/components/frame';
import { Field } from '@/components/forms';
import { Lead, PageTop } from '@/components/page-top';
import { Fetching } from '@/components/states';
import { Button, Notice, Panel } from '@/components/ui';
import { api, fieldError, otherError } from '@/lib/api';
import { slugFor } from '@/lib/format';
import type { Organization, Project } from '@/lib/types';
import { useWorkspaces } from '@/lib/use-workspaces';

export function Projects() {
  const [creatingIn, setCreatingIn] = useState<Organization | 'new' | null>(
    null,
  );
  const close = () => setCreatingIn(null);
  const { organizations, workspaces } = useWorkspaces();
  return (
    <Frame>
      <Fetching query={organizations} />
      {workspaces?.length === 0 && (
        <>
          <PageTop title="Create your first project" drawing={<Place />}>
            <Lead>
              A project holds the endpoints, keys and events of one app. An
              organization holds your projects and the people who can see them.
            </Lead>
          </PageTop>
          <div className="max-w-md">
            <CreateProject organization="new" />
          </div>
        </>
      )}
      {!!workspaces?.length && (
        <>
          <PageTop
            title="Projects"
            action={
              <BandButton
                kind="secondary"
                isOpen={creatingIn === 'new'}
                onOpen={() => setCreatingIn('new')}
              >
                New organization
              </BandButton>
            }
            drawing={<Place />}
          />
          {creatingIn && (
            <Band
              key={creatingIn === 'new' ? 'new' : creatingIn.id}
              title={
                creatingIn === 'new'
                  ? 'New organization'
                  : `New project in ${creatingIn.name}`
              }
              onClose={close}
            >
              <CreateProject organization={creatingIn} onCancel={close} />
            </Band>
          )}
          <div className="space-y-10">
            {workspaces.map(({ organization, projects }) => (
              <section key={organization.id}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                  <h2 className="min-w-0 headline text-section break-words">
                    {organization.name}
                  </h2>
                  {['owner', 'admin'].includes(organization.role) && (
                    <BandButton
                      kind="secondary"
                      isOpen={creatingIn === organization}
                      onOpen={() => setCreatingIn(organization)}
                    >
                      New project
                    </BandButton>
                  )}
                </div>
                <Fetching query={projects} />
                <Panel>
                  <ul className="divide-y divide-line border-y border-line">
                    {projects.data?.map(({ id, name }) => (
                      <li key={id}>
                        <Link
                          href={`/projects/${id}`}
                          className="block px-3 py-4 font-semibold break-words hover:bg-tint"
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
    </Frame>
  );
}

/** HookFlow as a place. Inside a project it stands at the end of the menu. */
const Place = () => (
  <div className="flex items-end gap-4 max-sm:hidden">
    <Pigeon className="h-14" />
    <PostOffice className="h-36" />
  </div>
);

function CreateProject({
  organization,
  onCancel,
}: {
  organization: Organization | 'new';
  onCancel?: () => void;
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
      <div className="flex flex-wrap gap-2">
        {onCancel && <Button onClick={onCancel}>Cancel</Button>}
        <Button
          type="submit"
          kind="primary"
          busy={create.isPending || create.isSuccess}
        >
          Create project
        </Button>
      </div>
    </form>
  );
}
