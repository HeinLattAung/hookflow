'use client';

import { Menu } from '@base-ui/react/menu';
import { useIsFetching, useMutation } from '@tanstack/react-query';
import { Check, ChevronsUpDown, Search } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  type ReactNode,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import { signOut } from '@/lib/api';
import { type CurrentProject, OFTEN, PAGES, TABS } from '@/lib/pages';
import { useFailureCount } from '@/lib/use-failure-count';
import { useUser } from '@/lib/use-project';
import { useWorkspaces } from '@/lib/use-workspaces';
import { Pigeon, PostOffice } from './drawings';
import { later, useLaterParts } from './later';
import { Logo } from './logo';
import { MENU_ITEM, MenuPopup } from './overlays';
import { toast } from './toasts';

const CONTROL =
  'flex min-h-11 items-center gap-2 rounded-control border-[2.5px] border-white/60 px-2.5 text-start hover:bg-white/15 [&_svg]:size-4.5 [&_svg]:shrink-0';
const ICON_BUTTON =
  'presses grid size-11 shrink-0 place-items-center rounded-control hover:bg-white/15 [&_svg]:size-5';

const CommandMenu = later(() =>
  import('./command-menu').then(({ CommandMenu }) => CommandMenu),
);
const PhoneMenu = later(() =>
  import('./phone-menu').then(({ PhoneMenu }) => PhoneMenu),
);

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
  // Undefined until it was open once, because only then its script is needed.
  const [menuOpen, setMenuOpen] = useState<boolean>();
  useLaterParts();
  const hasData = useHasData(current?.project !== undefined);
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
        current ? 'lg:grid lg:grid-cols-[14.5rem_minmax(0,1fr)]' : undefined
      }
    >
      <a
        href="#content"
        className="absolute top-2 left-2 z-10 -translate-y-20 rounded-control bg-action px-4 py-2 text-on-action focus:translate-y-0"
      >
        Skip to the content
      </a>
      {current && (
        <aside className="framed sticky top-0 hidden h-dvh flex-col gap-6 overflow-x-clip overflow-y-auto px-3 pt-4.5 lg:flex">
          <Home />
          <div className="space-y-2">
            <Switcher current={current} />
            <SearchButton onClick={search} />
          </div>
          <Navigation projectId={current.id} hasData={hasData} />
          <div className="mt-auto pb-3">
            <Account />
            {/* Only where the menu leaves room for it. */}
            <div className="-mx-3 mt-4 -mb-3 hidden items-end justify-center gap-4 border-b-8 border-night [@media(min-height:54rem)]:flex">
              <PostOffice className="h-32" />
              <Pigeon className="h-13" />
            </div>
          </div>
        </aside>
      )}
      <header
        data-top-bar={current ? '' : undefined}
        className={`framed relative z-5 flex flex-wrap items-center px-4 sm:px-6 ${current ? 'gap-x-2 lg:hidden' : 'justify-between'}`}
      >
        <div className="flex h-15 items-center">
          <Home small={current !== undefined} />
        </div>
        {current && (
          <div className="min-w-0 max-w-64 max-sm:flex-1 sm:w-44">
            <Switcher current={current} />
          </div>
        )}
        <button
          type="button"
          aria-label="Search"
          className={`${ICON_BUTTON} ${current ? 'max-md:ml-auto' : 'ml-auto'}`}
          onClick={search}
        >
          <Search aria-hidden />
        </button>
        {current ? (
          <Tabs
            projectId={current.id}
            hasData={hasData}
            isOpen={!!menuOpen}
            onMore={() => setMenuOpen(true)}
          />
        ) : (
          <div className="max-w-48">
            <Account />
          </div>
        )}
      </header>
      <main
        id="content"
        tabIndex={-1}
        className={`min-w-0 overflow-x-clip px-4 py-6 outline-none sm:px-6 ${current ? 'lg:px-9' : ''}`}
      >
        <div
          className={
            current
              ? 'max-w-330 has-data-split:max-w-none'
              : 'mx-auto max-w-3xl'
          }
        >
          {children}
        </div>
      </main>
      {current && menuOpen !== undefined && (
        <PhoneMenu
          open={menuOpen}
          setOpen={setMenuOpen}
          closeClass={ICON_BUTTON}
        >
          <Navigation
            projectId={current.id}
            withTabs={false}
            onNavigate={() => setMenuOpen(false)}
          />
          <div className="mt-auto pb-2">
            <Account />
          </div>
        </PhoneMenu>
      )}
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

/** Whether a page of the project, or something in it, is open. */
function useIsOpen(projectId: string) {
  const pathname = usePathname();
  const base = `/projects/${projectId}`;
  return (path: string) =>
    path ? pathname.startsWith(base + path) : pathname === base;
}

/**
 * True once the open page has its data. Other pages load in advance only after
 * that, because on a slow connection they would make this one wait.
 */
function useHasData(isProjectKnown: boolean) {
  const isWaiting = useIsFetching() > 0;
  const [hasData, setHasData] = useState(false);
  if (!hasData && isProjectKnown && !isWaiting) setHasData(true);
  return hasData;
}

function Navigation({
  projectId,
  hasData = true,
  withTabs = true,
  onNavigate,
}: {
  projectId: string;
  hasData?: boolean;
  /** Not in the menu of a phone, where they are always in sight. */
  withTabs?: boolean;
  onNavigate?: () => void;
}) {
  const isOpen = useIsOpen(projectId);
  const [reached, setReached] = useState<string[]>([]);
  const reach = (path: string) =>
    setReached((before) =>
      before.includes(path) ? before : [...before, path],
    );
  return (
    <nav aria-label="Project" className="space-y-4">
      {PAGES.map((group) => (
        <ul key={group[0][0]} className="space-y-0.5">
          {group
            .filter(([path]) => withTabs || !TABS.includes(path))
            .map(([path, name, Icon]) => (
              <li key={path}>
                <Link
                  href={`/projects/${projectId}${path}`}
                  // Who opens the menu of a phone is about to choose one.
                  prefetch={
                    !withTabs ||
                    (hasData && OFTEN.includes(path)) ||
                    reached.includes(path)
                  }
                  onPointerEnter={() => reach(path)}
                  onFocus={() => reach(path)}
                  aria-current={isOpen(path) ? 'page' : undefined}
                  onClick={onNavigate}
                  className={`flex min-h-11 items-center gap-3 rounded-control px-3 font-semibold ${isOpen(path) ? 'bg-ice text-night' : 'hover:bg-white/15'}`}
                >
                  <Icon className="size-5 shrink-0" aria-hidden />
                  {name}
                  {path === '/deliveries' && (
                    <span className="ml-auto">
                      <Failures />
                    </span>
                  )}
                </Link>
              </li>
            ))}
        </ul>
      ))}
    </nav>
  );
}

/** How many failures wait for someone, on every page. */
function Failures() {
  const count = useFailureCount();
  if (!count) return null;
  return (
    <span className="appears inline-block min-w-6 rounded-small bg-[#d3263a] px-1.5 text-center text-small leading-6 text-white">
      {count > 99 ? '99+' : count}
      <span className="sr-only"> failed</span>
    </span>
  );
}

/** The pages that a phone always shows, and the way to the others. */
function Tabs({
  projectId,
  hasData,
  isOpen: isMenuOpen,
  onMore,
}: {
  projectId: string;
  hasData: boolean;
  isOpen: boolean;
  onMore: () => void;
}) {
  const isOpen = useIsOpen(projectId);
  const pages = PAGES.flat().filter(([path]) => TABS.includes(path));
  const look = (isCurrent: boolean) =>
    `flex h-12 flex-auto items-center justify-center gap-1.5 rounded-t-control px-1.5 text-small font-semibold whitespace-nowrap max-[22.5rem]:gap-1 max-[22.5rem]:px-0.5 max-[22.5rem]:text-[0.8125rem] md:h-11 md:rounded-control md:px-3 ${isCurrent ? 'bg-ice text-night' : 'hover:bg-white/15'}`;
  return (
    <nav
      aria-label="Project"
      className="-mx-2 flex basis-[calc(100%+1rem)] md:mx-0 md:ml-auto md:basis-auto md:gap-1"
    >
      {pages.map(([path, name]) => (
        <Link
          key={path}
          href={`/projects/${projectId}${path}`}
          prefetch={hasData}
          aria-current={isOpen(path) ? 'page' : undefined}
          className={look(isOpen(path))}
        >
          {name}
          {path === '/deliveries' && <Failures />}
        </Link>
      ))}
      <button
        type="button"
        aria-label="More pages"
        aria-haspopup="dialog"
        aria-expanded={isMenuOpen}
        onClick={onMore}
        className={look(!pages.some(([path]) => isOpen(path)))}
      >
        More
      </button>
    </nav>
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
      className={`${CONTROL} w-full text-soft`}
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
          <span className="block truncate font-semibold">
            {name ?? 'Projects'}
          </span>{' '}
          {/* The space keeps the line, so that nothing moves once it is known. */}
          <span className="hidden truncate text-small text-soft lg:block">
            {current.organization ?? '\u00a0'}
          </span>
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
      <p className="max-w-64 px-2.5 py-2 text-bad">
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
        className="flex min-h-11 w-full items-center gap-2 rounded-control px-2.5 text-start hover:bg-white/15"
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
