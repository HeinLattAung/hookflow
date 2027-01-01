'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Field } from '@/components/forms';
import { Confirm } from '@/components/overlays';
import { Signpost } from '@/components/page-drawings';
import { Lead, PageTop } from '@/components/page-top';
import { toast } from '@/components/toasts';
import {
  Button,
  CopyButton,
  Fact,
  Facts,
  Loading,
  Notice,
} from '@/components/ui';
import { api } from '@/lib/api';
import { fullTime } from '@/lib/format';
import type { Project } from '@/lib/types';
import { useProject } from '@/lib/use-project';

export function Settings() {
  const { project, organization, can } = useProject();
  const [deleting, setDeleting] = useState(false);
  // Typed, so that the sign above changes with it.
  const [name, setName] = useState<string>();
  if (!project || !organization) return <Loading />;
  const canManage = can('admin');
  return (
    <>
      <PageTop
        title="Settings"
        drawing={<Signpost name={name?.trim() || project.name} />}
      >
        {!canManage && (
          <Lead>Only admins and owners can change these settings.</Lead>
        )}
      </PageTop>
      <div className="@container max-w-2xl space-y-10">
        {canManage && (
          <Rename
            project={project}
            name={name ?? project.name}
            setName={setName}
          />
        )}
        <section>
          <h2 className="mb-3 headline text-section">About</h2>
          <Facts>
            {!canManage && <Fact name="Name">{project.name}</Fact>}
            <Fact name="Organization">{organization.name}</Fact>
            <Fact name="Created">{fullTime(project.createdAt)}</Fact>
            <Fact name="Project ID">{project.id}</Fact>
          </Facts>
          <div className="mt-3">
            <CopyButton text={project.id}>Copy project ID</CopyButton>
          </div>
        </section>
        {canManage && (
          <section className="border-t border-line pt-10">
            <h2 className="headline text-section">Delete this project</h2>
            <p className="mt-2 mb-4 text-soft">
              Its API keys stop working at once, and nothing more is sent.
              Nobody can open its events and deliveries any more.
            </p>
            <Button onClick={() => setDeleting(true)} className="text-bad!">
              Delete project
            </Button>
          </section>
        )}
      </div>
      {deleting && (
        <Delete project={project} onClose={() => setDeleting(false)} />
      )}
    </>
  );
}

function Rename({
  project,
  name,
  setName,
}: {
  project: Project;
  name: string;
  setName: (name: string) => void;
}) {
  const queries = useQueryClient();
  const save = useMutation({
    mutationFn: () =>
      api<Project>(`/v1/projects/${project.id}`, {
        method: 'PATCH',
        body: { name },
      }),
    onSuccess: async (saved) => {
      setName(saved.name);
      queries.setQueryData([project.id, 'project'], saved);
      // The switcher and the list of projects show the name too.
      await queries.invalidateQueries({ queryKey: ['organizations'] });
      toast('Name saved');
    },
  });
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <Field
        label="Project name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={100}
        required
      />
      <Notice error={save.error} />
      <Button
        type="submit"
        kind="primary"
        busy={save.isPending}
        disabled={!name.trim() || name.trim() === project.name}
      >
        Save name
      </Button>
    </form>
  );
}

function Delete({
  project,
  onClose,
}: {
  project: Project;
  onClose: () => void;
}) {
  const router = useRouter();
  const queries = useQueryClient();
  const [typed, setTyped] = useState('');
  const remove = useMutation({
    mutationFn: () => api(`/v1/projects/${project.id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      router.push('/projects');
      toast(`${project.name} was deleted`);
      await queries.invalidateQueries({ queryKey: ['organizations'] });
    },
  });
  return (
    <Confirm
      title="Delete project"
      action="Delete project"
      busy={remove.isPending || remove.isSuccess}
      disabled={typed.trim() !== project.name}
      error={remove.error}
      onConfirm={() => remove.mutate()}
      onClose={onClose}
    >
      <p className="mb-4 break-words">
        Servers that send events to {project.name} get errors from now on, and
        waiting deliveries are not sent. This cannot be undone.
      </p>
      <Field
        label={`Type ${project.name} to confirm`}
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        autoComplete="off"
        spellCheck={false}
      />
    </Confirm>
  );
}
