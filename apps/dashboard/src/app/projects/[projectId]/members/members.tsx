'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LogOut, UserMinus, UserPen } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Band, BandButton } from '@/components/band';
import { Choices, Field } from '@/components/forms';
import { Actions, Confirm, Dialog, Menu } from '@/components/overlays';
import { Cap, Caps } from '@/components/page-drawings';
import { Lead, PageTop } from '@/components/page-top';
import { Fetching } from '@/components/states';
import { toast } from '@/components/toasts';
import { Button, Fact, Facts, Notice, Panel, Time } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { byRole, canManage, roleName, ROLES } from '@/lib/roles';
import type { Member, Organization, Role } from '@/lib/types';
import { useFilters } from '@/lib/use-filters';
import { useProject, useUser } from '@/lib/use-project';

export function Members() {
  const { organization, can } = useProject();
  const user = useUser();
  const members = useQuery({
    // Under "organizations", because the own role is loaded there.
    queryKey: ['organizations', organization?.id, 'members'],
    queryFn: () =>
      api<Member[]>(`/v1/organizations/${organization!.id}/members`),
    enabled: !!organization,
  });
  // In the URL, so that the command menu can open the form too.
  const { filters, set } = useFilters('new');
  const [open, setOpen] = useState<{
    what: 'role' | 'remove';
    member: Member;
  }>();
  const close = () => setOpen(undefined);
  const isAdding = can('admin') && !!filters.new;
  const owners = members.data?.filter(({ role }) => role === 'owner').length;
  return (
    <>
      <PageTop
        title="Members"
        action={
          can('admin') && (
            <BandButton isOpen={isAdding} onOpen={() => set('new', 'true')}>
              Add member
            </BandButton>
          )
        }
        drawing={<Caps />}
      >
        {organization && (
          <Lead>They can open every project of {organization.name}.</Lead>
        )}
      </PageTop>
      {isAdding && organization && (
        <AddMember organization={organization} onClose={() => set('new', '')} />
      )}
      <Fetching query={members} />
      {members.data && organization && (
        <div className="max-w-5xl">
          <Panel>
            <ul
              aria-label="Members"
              className="divide-y divide-line border-y border-line"
            >
              {members.data.toSorted(byRole).map((member) => (
                <Item
                  key={member.userId}
                  member={member}
                  myRole={organization.role}
                  isMe={member.userId === user.data?.id}
                  isLastOwner={member.role === 'owner' && owners === 1}
                  onOpen={(what) => setOpen({ what, member })}
                />
              ))}
            </ul>
          </Panel>
        </div>
      )}
      {/* After the members, or it would be pushed down when they arrive. */}
      {(members.data ?? members.error) && (
        <section className="@container mt-10 max-w-2xl">
          <h2 className="mb-3 headline text-section">What each role can do</h2>
          <Facts>
            {ROLES.map(({ role, name, text }) => (
              <Fact key={role} name={name}>
                {text}
              </Fact>
            ))}
          </Facts>
        </section>
      )}
      {open?.what === 'role' && organization && (
        <ChangeRole
          organization={organization}
          member={open.member}
          isMe={open.member.userId === user.data?.id}
          onClose={close}
        />
      )}
      {open?.what === 'remove' && organization && (
        <Remove
          organization={organization}
          member={open.member}
          isMe={open.member.userId === user.data?.id}
          onClose={close}
        />
      )}
    </>
  );
}

function Item({
  member,
  myRole,
  isMe,
  isLastOwner,
  onOpen,
}: {
  member: Member;
  myRole: Role;
  isMe: boolean;
  isLastOwner: boolean;
  onOpen: (what: 'role' | 'remove') => void;
}) {
  const { name, email, role, joinedAt } = member;
  const items = [
    ...(canManage(myRole, role)
      ? [
          {
            text: 'Change role',
            icon: UserPen,
            onSelect: () => onOpen('role'),
          },
        ]
      : []),
    ...(isMe || canManage(myRole, role)
      ? [
          {
            text: isMe ? 'Leave organization' : 'Remove member',
            icon: isMe ? LogOut : UserMinus,
            danger: true,
            onSelect: () => onOpen('remove'),
          },
        ]
      : []),
  ];
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-3 py-4 sm:grid-cols-[auto_minmax(0,1fr)_6rem_5.5rem] sm:gap-x-5">
      <span className="rounded-control bg-stage py-2 sm:px-1.5">
        <Cap role={role} />
      </span>
      <div className="min-w-0">
        <p className="font-semibold [overflow-wrap:anywhere]">
          {name}
          {isMe && <span className="font-normal text-soft"> (you)</span>}
        </p>
        <p className="flex flex-wrap gap-x-4 text-small text-soft">
          <span className="[overflow-wrap:anywhere]">{email}</span>
          <span>
            Joined <Time value={joinedAt} />
          </span>
        </p>
        {isLastOwner && items.length > 0 && (
          <p className="text-small text-soft">
            {isMe
              ? 'You are the only owner, so you cannot leave or change your role.'
              : 'The only owner'}
          </p>
        )}
      </div>
      <p className="max-sm:order-last max-sm:col-span-2 max-sm:col-start-2">
        {roleName(role)}
      </p>
      <div className="justify-self-end">
        {items.length > 0 && !isLastOwner && (
          <Menu label={`More for ${name}`} items={items} />
        )}
      </div>
    </li>
  );
}

const choices = (myRole: Role) =>
  ROLES.filter(({ role }) => canManage(myRole, role)).map(
    ({ role, name, text }) => ({ value: role, name, text }),
  );

/** Everything that shows members, roles or the audit log is loaded again. */
function useRefresh() {
  const queries = useQueryClient();
  return () => queries.invalidateQueries({ queryKey: ['organizations'] });
}

function AddMember({
  organization,
  onClose,
}: {
  organization: Organization;
  onClose: () => void;
}) {
  const refresh = useRefresh();
  const [role, setRole] = useState<Role>('developer');
  const add = useMutation({
    mutationFn: (email: string) =>
      api(`/v1/organizations/${organization.id}/members`, {
        method: 'POST',
        body: { email, role },
      }),
    onSuccess: async () => {
      await refresh();
      onClose();
    },
  });
  const hasNoAccount =
    add.error instanceof ApiError && add.error.status === 404;
  return (
    <Band title="Add member" onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          add.mutate(String(new FormData(event.currentTarget).get('email')));
        }}
      >
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="off"
          maxLength={254}
          hint="Of their HookFlow account. HookFlow sends no invitations."
          error={
            hasNoAccount
              ? `Nobody has an account with this email. Ask them to create one at ${window.location.origin}/register, then add them here.`
              : undefined
          }
          required
        />
        <Choices
          label="Role"
          value={role}
          onChange={setRole}
          options={choices(organization.role)}
        />
        {!hasNoAccount && <Notice error={add.error} />}
        <Actions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" kind="primary" busy={add.isPending}>
            Add member
          </Button>
        </Actions>
      </form>
    </Band>
  );
}

interface MemberProps {
  organization: Organization;
  member: Member;
  isMe: boolean;
  onClose: () => void;
}

function ChangeRole({ organization, member, isMe, onClose }: MemberProps) {
  const refresh = useRefresh();
  const [role, setRole] = useState(member.role);
  const save = useMutation({
    mutationFn: () =>
      api(`/v1/organizations/${organization.id}/members/${member.userId}`, {
        method: 'PATCH',
        body: { role },
      }),
    onSuccess: async () => {
      await refresh();
      onClose();
    },
  });
  return (
    <Dialog
      title={isMe ? 'Change your role' : `Change the role of ${member.name}`}
      onClose={onClose}
    >
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        <Choices
          label="Role"
          value={role}
          onChange={setRole}
          options={choices(organization.role)}
        />
        {isMe && role !== member.role && (
          <p className="font-semibold">
            You cannot take this back yourself. Another{' '}
            {member.role === 'owner' ? 'owner' : 'admin'} can.
          </p>
        )}
        <Notice error={save.error} />
        <Actions>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            type="submit"
            kind="primary"
            busy={save.isPending}
            disabled={role === member.role}
          >
            Change role
          </Button>
        </Actions>
      </form>
    </Dialog>
  );
}

function Remove({ organization, member, isMe, onClose }: MemberProps) {
  const refresh = useRefresh();
  const router = useRouter();
  const remove = useMutation({
    mutationFn: () =>
      api(`/v1/organizations/${organization.id}/members/${member.userId}`, {
        method: 'DELETE',
      }),
    onSuccess: async () => {
      if (isMe) {
        router.push('/projects');
        toast(`You left ${organization.name}`);
      }
      await refresh();
      onClose();
    },
  });
  const action = isMe ? 'Leave organization' : 'Remove member';
  return (
    <Confirm
      title={action}
      action={action}
      busy={remove.isPending || remove.isSuccess}
      error={remove.error}
      onConfirm={() => remove.mutate()}
      onClose={onClose}
    >
      <span className="break-words">
        {isMe
          ? `You can no longer open any project of ${organization.name}. To come back, an admin must add you again.`
          : `${member.name} can no longer open any project of ${organization.name}, from now on. API keys they created keep working.`}
      </span>
    </Confirm>
  );
}
