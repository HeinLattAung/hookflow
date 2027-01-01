'use client';

import { Autocomplete } from '@base-ui/react/autocomplete';
import { Dialog } from '@base-ui/react/dialog';
import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { leaves } from '@/lib/motion';
import { type CurrentProject, PAGES } from '@/lib/pages';
import { useWorkspaces } from '@/lib/use-workspaces';
import { BACKDROP, MENU_ITEM } from './overlays';

interface Command {
  text: string;
  /** At the end of the line: the organization of a project. */
  note?: string;
  href: string;
}

/** Finds a page, an action or a project by typing a part of its name. */
export function CommandMenu({
  current,
  onClose,
}: {
  current?: CurrentProject;
  onClose: () => void;
}) {
  const router = useRouter();
  const { workspaces } = useWorkspaces();
  const [query, setQuery] = useState('');

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = ({ text, note = '' }: Command) =>
    words.every((word) => `${text} ${note}`.toLowerCase().includes(word));
  const groups = [
    ...(current?.project ? projectCommands(current) : []),
    {
      name: 'Projects',
      items: [
        ...(workspaces ?? []).flatMap(({ organization, projects }) =>
          (projects.data ?? [])
            .filter(({ id }) => id !== current?.id)
            .map(({ id, name }) => ({
              text: name,
              note: organization.name,
              href: `/projects/${id}`,
            })),
        ),
        { text: 'All projects', href: '/projects' },
      ],
    },
  ].map((group) => ({ ...group, items: group.items.filter(matches) }));

  // Event types contain a dot, names of pages do not.
  const eventType = query.trim();
  if (current?.project && /^[\w-]+(\.[\w-]+)+$/.test(eventType)) {
    groups.unshift({
      name: 'Events',
      items: [
        {
          text: `Events of type ${eventType}`,
          href: `/projects/${current.id}/events?eventType=${eventType}`,
        },
      ],
    });
  }
  const found = groups.filter(({ items }) => items.length > 0);

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop ref={leaves} className={BACKDROP} />
        <Dialog.Popup
          ref={leaves}
          data-modal
          className="floats pops fixed top-[12dvh] left-1/2 flex max-h-[70dvh] w-[min(36rem,calc(100vw-2rem))] -translate-x-1/2 flex-col rounded-control outline-none"
        >
          <Dialog.Title className="sr-only">Search</Dialog.Title>
          <Autocomplete.Root
            inline
            open
            autoHighlight="always"
            keepHighlight
            value={query}
            onValueChange={(value, { reason }) => {
              if (reason !== 'item-press') setQuery(value);
            }}
            items={found}
            filter={null}
            itemToStringValue={({ text }: Command) => text}
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="size-4.5 shrink-0 text-soft" aria-hidden />
              <Autocomplete.Input
                aria-label="Search pages, actions and projects"
                placeholder="Page, project or event type"
                className="min-h-12 w-full bg-transparent text-body outline-none placeholder:text-ink/70"
              />
            </div>
            <Autocomplete.Empty className="px-4 py-6 text-soft empty:hidden">
              Nothing matches. To find events, type their whole type, for
              example order.created.
            </Autocomplete.Empty>
            <Autocomplete.List className="overflow-y-auto overscroll-contain p-1 outline-none empty:hidden">
              {(group: (typeof found)[number]) => (
                <Autocomplete.Group key={group.name} items={group.items}>
                  <Autocomplete.GroupLabel className="px-2.5 pt-2 pb-1 text-small text-soft">
                    {group.name}
                  </Autocomplete.GroupLabel>
                  <Autocomplete.Collection>
                    {(command: Command) => (
                      <Autocomplete.Item
                        key={command.href}
                        value={command}
                        className={MENU_ITEM}
                        onClick={() => {
                          onClose();
                          router.push(command.href);
                        }}
                      >
                        <span className="min-w-0 truncate">{command.text}</span>
                        {command.note && (
                          <span className="ml-auto max-w-1/2 truncate text-small text-soft">
                            {command.note}
                          </span>
                        )}
                      </Autocomplete.Item>
                    )}
                  </Autocomplete.Collection>
                </Autocomplete.Group>
              )}
            </Autocomplete.List>
          </Autocomplete.Root>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function projectCommands({
  id,
  canEdit,
  canManage,
}: CurrentProject): { name: string; items: Command[] }[] {
  const base = `/projects/${id}`;
  return [
    {
      name: 'Pages',
      items: [
        ...PAGES.flat().map(([path, text]) => ({ text, href: base + path })),
        {
          text: 'Failed deliveries',
          href: `${base}/deliveries?status=dead&latest=true`,
        },
      ],
    },
    {
      name: 'Actions',
      items: [
        ...(canEdit
          ? [{ text: 'Add endpoint', href: `${base}/endpoints?new=true` }]
          : []),
        ...(canManage
          ? [
              { text: 'Create API key', href: `${base}/api-keys?new=true` },
              { text: 'Add member', href: `${base}/members?new=true` },
            ]
          : []),
      ],
    },
  ];
}
