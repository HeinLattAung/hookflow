'use client';

import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';
import { useMutation } from '@tanstack/react-query';
import {
  Check,
  ChevronsUpDown,
  Menu as MenuIcon,
  Search,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  type ReactNode,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import { signOut } from '@/lib/api';
import { type CurrentProject, PAGES } from '@/lib/pages';
import { useUser } from '@/lib/use-project';
import { useWorkspaces } from '@/lib/use-workspaces';
import { CommandMenu } from './command-menu';
import { Logo } from './logo';
import { BACKDROP, MENU_ITEM, MenuPopup } from './overlays';
import { toast } from './toasts';

const CONTROL =
  'flex min-h-9 items-center gap-2 rounded-control border border-control px-2.5 text-start hover:bg-frame-pick pointer-coarse:min-h-11 [&_svg]:size-4.5 [&_svg]:shrink-0';
const ICON_BUTTON =
  'grid size-9 shrink-0 place-items-center rounded-control hover:bg-frame-pick pointer-coarse:size-11 [&_svg]:size-5';

/**
 * Around every page after sign-in. In a project, the navigation is at the left
 * and turns into a top bar with a menu on narrow screens. Without a project
 * there is nothing to navigate, so the top bar is enough.
 */
export function Frame({
  current,
  children,
}: {
  current?: CurrentProject;
  children: ReactNode;
}) {
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey))
        return;
      event.preventDefault();
      // Not on top of another dialog: what was typed there would be lost.
      if (!document.querySelector('[data-modal]')) setSearching(true);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  const search = () => setSearching(true);
  return (
    <div
      className={
        current ? 'lg:grid lg:grid-cols-[12.75rem_minmax(0,1fr)]' : undefined
      }
    >
      <a
        href="#content"
        className="absolute top-2 left-2 z-10 -translate-y-20 rounded-control bg-action px-4 py-2 text-on-action focus:translate-y-0"
      >
        Skip to the content
      </a>
      {current && (
        <aside className="framed sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto px-3 py-4.5 lg:flex">
          <Home />
          <div className="space-y-2">
            <Switcher current={current} />
            <SearchButton onClick={search} />
          </div>
          <Navigation projectId={current.id} />
          <div className="mt-auto">
            <Account />
          </div>
        </aside>
      )}
      <header
        className={`framed flex min-h-14 items-center gap-2 px-4 py-2 sm:px-6 ${current ? 'lg:hidden' : ''}`}
      >
        <Home small={current !== undefined} />
        {current && (
          <div className="min-w-0 sm:w-64">
            <Switcher current={current} />
          </div>
        )}
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            aria-label="Search"
            className={ICON_BUTTON}
            onClick={search}
          >
            <Search aria-hidden />
          </button>
          {current ? (
            <PhoneMenu projectId={current.id} />
          ) : (
            <div className="max-w-48">
              <Account />
            </div>
          )}
        </div>
      </header>
      <main
        id="content"
        tabIndex={-1}
        className={`min-w-0 px-4 py-6 outline-none sm:px-6 ${current ? 'lg:px-9' : ''}`}
      >
        <div className={current ? 'max-w-330' : 'mx-auto max-w-3xl'}>
          {children}
        </div>
      </main>
      {searching && (
        <CommandMenu current={current} onClose={() => setSearching(false)} />
      )}
    </div>
  );
}

const Home = ({ small = false }: { small?: boolean }) => (
  <Link
    href="/projects"
    aria-label="HookFlow, all projects"
    className="tap shrink-0 rounded-control lg:px-2"
  >
    <Logo small={small} />
  </Link>
);

function Navigation({
  projectId,
  onNavigate,
}: {
  projectId: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const base = `/projects/${projectId}`;
  return (
    <nav aria-label="Project" className="space-y-4">
      {PAGES.map((group) => (
        <ul key={group[0][0]} className="space-y-0.5">
          {group.map(([path, name]) => {
            const isCurrent = path
              ? pathname.startsWith(base + path)
              : pathname === base;
            return (
              <li key={path}>
                <Link
                  href={base + path}
                  prefetch
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={onNavigate}
                  className={`flex min-h-9 items-center rounded-control px-2.5 pointer-coarse:min-h-11 ${isCurrent ? 'bg-frame-pick font-medium' : 'text-frame-soft hover:text-white'}`}
                >
                  {name}
                </Link>
              </li>
            );
          })}
        </ul>
      ))}
    </nav>
  );
}

function PhoneMenu({ projectId }: { projectId: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    // On a wide window the navigation is on the page itself.
    const wide = window.matchMedia('(min-width: 68.75rem)');
    const close = () => setOpen(false);
    wide.addEventListener('change', close);
    return () => wide.removeEventListener('change', close);
  }, []);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger aria-label="Menu" className={ICON_BUTTON}>
        <MenuIcon aria-hidden />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className={BACKDROP} />
        <Dialog.Popup
          data-modal
          className="framed fixed inset-y-0 right-0 flex w-72 max-w-[85vw] flex-col gap-4 overflow-y-auto overscroll-contain px-3 py-2 transition-transform duration-300 ease-out outline-none data-ending-style:translate-x-full data-starting-style:translate-x-full"
        >
          <div className="flex min-h-10 items-center justify-between pl-2.5">
            <Dialog.Title className="font-semibold">Menu</Dialog.Title>
            <Dialog.Close aria-label="Close" className={ICON_BUTTON}>
              <X aria-hidden />
            </Dialog.Close>
          </div>
          <Navigation projectId={projectId} onNavigate={() => setOpen(false)} />
          <div className="mt-auto pb-2">
            <Account />
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function SearchButton({ onClick }: { onClick: () => void }) {
  const isApple = useSyncExternalStore(
    () => () => undefined,
    () => /Mac|iP/.test(navigator.platform),
    () => true,
  );
  return (
    <button
      type="button"
      aria-keyshortcuts="Meta+K Control+K"
      onClick={onClick}
      className={`${CONTROL} w-full text-frame-soft`}
    >
      <Search aria-hidden />
      Search
      <kbd className="ml-auto font-sans text-small" aria-hidden>
        {isApple ? '⌘K' : 'Ctrl K'}
      </kbd>
    </button>
  );
}

function Switcher({ current }: { current: CurrentProject }) {
  const name = current.project?.name;
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger
        aria-label={
          name
            ? `Project: ${name} ${current.organization ?? ''}`.trim()
            : 'Choose a project'
        }
        className={`${CONTROL} w-full py-1.5`}
      >
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate font-medium">
            {name ?? 'Projects'}
          </span>{' '}
          {current.organization && (
            <span className="hidden truncate text-small text-frame-soft lg:block">
              {current.organization}
            </span>
          )}
        </span>
        <ChevronsUpDown aria-hidden />
      </Menu.Trigger>
      <MenuPopup align="start">
        <ProjectList currentId={current.id} />
        <Menu.Separator className="my-1 border-t border-line" />
        <Menu.LinkItem
          closeOnClick
          className={MENU_ITEM}
          render={<Link href="/projects" />}
        >
          All projects
        </Menu.LinkItem>
      </MenuPopup>
    </Menu.Root>
  );
}

/** Its own component, so the lists are only loaded once the menu opens. */
function ProjectList({ currentId }: { currentId: string }) {
  const { organizations, workspaces } = useWorkspaces();
  if (organizations.error) {
    return (
      <p className="max-w-64 px-2.5 py-2 text-red">
        {organizations.error.message}
      </p>
    );
  }
  return workspaces?.map(({ organization, projects }) => (
    <Menu.Group key={organization.id}>
      <Menu.GroupLabel className="max-w-72 truncate px-2.5 pt-2 pb-1 text-small text-soft">
        {organization.name}
      </Menu.GroupLabel>
      {projects.data?.map(({ id, name }) => (
        <Menu.LinkItem
          key={id}
          closeOnClick
          className={`${MENU_ITEM} max-w-72`}
          render={<Link href={`/projects/${id}`} />}
          aria-current={id === currentId ? 'true' : undefined}
        >
          <span className="min-w-0 flex-1 truncate">{name}</span>
          {id === currentId && <Check className="size-4.5" aria-hidden />}
        </Menu.LinkItem>
      ))}
      {projects.data?.length === 0 && (
        <p className="px-2.5 py-1.5 text-soft">No projects yet</p>
      )}
    </Menu.Group>
  ));
}

function Account() {
  const user = useUser();
  const leave = useMutation({
    mutationFn: signOut,
    // A full page load drops everything this user had in memory.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- see above
    onSuccess: () => window.location.assign('/login'),
    onError: (error) =>
      toast(`You are still signed in. ${error.message}`, 'failed'),
  });
  const name = user.data?.name ?? 'Account';
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger
        aria-label={`Account: ${name}`}
        className="flex min-h-9 w-full items-center gap-2 rounded-control px-2.5 text-start text-frame-soft hover:text-white pointer-coarse:min-h-11"
      >
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <ChevronsUpDown className="size-4.5 shrink-0" aria-hidden />
      </Menu.Trigger>
      <MenuPopup align="start">
        <p className="max-w-72 px-2.5 py-1.5 text-small break-words text-soft">
          {user.data?.email}
        </p>
        <Menu.Item className={MENU_ITEM} onClick={() => leave.mutate()}>
          Sign out
        </Menu.Item>
      </MenuPopup>
    </Menu.Root>
  );
}
