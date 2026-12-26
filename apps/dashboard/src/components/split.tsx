'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { clockTime, dayName, fullTime } from '@/lib/format';

const rowId = (id: string) => `row-${id}`;

/**
 * A list with the details of one row beside it. On a phone they are two views,
 * and the details have a way back.
 */
export function Split({
  title,
  openId,
  back,
  list,
  children,
}: {
  /** The same as in the list, which a phone hides while details are open. */
  title: string;
  /** The row whose details are open, from the URL. */
  openId: string | undefined;
  back: { href: string; text: string };
  list: ReactNode;
  children: ReactNode;
}) {
  const listRef = useRef<HTMLElement>(null);
  const detailRef = useRef<HTMLElement>(null);
  const lastId = useRef(openId);
  useEffect(() => {
    const previous = lastId.current;
    if (previous === openId) return;
    lastId.current = openId;
    if (openId) window.scrollTo(0, 0);
    // The focused element may be gone, and the keyboard would start at the top.
    const active = document.activeElement;
    const isLost =
      !active ||
      active === document.body ||
      (active as HTMLElement).offsetParent === null;
    if (!isLost) return;
    if (openId) detailRef.current?.focus();
    else if (previous) document.getElementById(rowId(previous))?.focus();
  }, [openId]);
  return (
    <div className="sm:-my-6 sm:-ml-6 sm:grid sm:grid-cols-[20rem_minmax(0,1fr)] md:grid-cols-[22rem_minmax(0,1fr)] lg:-ml-9 lg:grid-cols-[25rem_minmax(0,1fr)]">
      <section
        ref={listRef}
        className={`border-line sm:sticky sm:top-0 sm:flex sm:h-dvh sm:flex-col sm:self-start sm:border-r ${openId ? 'max-sm:hidden' : ''}`}
      >
        {list}
      </section>
      <section
        ref={detailRef}
        tabIndex={-1}
        aria-label="Details"
        className={`@container min-w-0 outline-none sm:py-6 sm:pl-6 lg:pl-9 ${openId ? '' : 'max-sm:hidden'}`}
      >
        <h1 className="sr-only sm:hidden">{title}</h1>
        {openId && (
          <Link
            href={back.href}
            className="-mt-2 mb-4 inline-flex min-h-11 items-center gap-2 font-medium sm:hidden"
          >
            <ArrowLeft className="size-4.5" aria-hidden />
            {back.text}
          </Link>
        )}
        {children}
      </section>
    </div>
  );
}

/** The title and the filters. They stay while the rows scroll. */
export const ListHeader = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <header className="space-y-3 pb-4 sm:px-6 sm:pt-6 lg:pl-9">
    <h1 className="text-title-phone font-semibold sm:text-title">{title}</h1>
    {children}
  </header>
);

/** Everything under the header: rows, or why there are none. */
export const ListBody = ({ children }: { children: ReactNode }) => (
  <div className="max-sm:-mx-4 sm:min-h-0 sm:flex-1 sm:overflow-y-auto sm:overscroll-contain">
    {children}
  </div>
);

/** For parts of the list that are not rows: the same distance to the edge. */
export const Inset = ({ children }: { children: ReactNode }) => (
  <div className="px-1 empty:hidden sm:px-3 lg:pl-6">{children}</div>
);

export interface ListItem {
  id: string;
  createdAt: string;
  href: string;
  title: string;
  note: ReactNode;
  mark?: ReactNode;
}

/**
 * Rows by day, newest first. For the Tab key they are one stop, so the details
 * are one step away: the arrow keys move between rows.
 */
export function List({
  label,
  items,
  openId,
}: {
  label: string;
  items: ListItem[];
  openId: string | undefined;
}) {
  const router = useRouter();
  const [focusedId, setFocusedId] = useState<string>();
  const tabStop =
    [focusedId, openId].find((id) => items.some((item) => item.id === id)) ??
    items[0]?.id;

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey)
      return;
    const rows = [...event.currentTarget.querySelectorAll('a')];
    const at = rows.indexOf(document.activeElement as HTMLAnchorElement);
    const next = {
      ArrowDown: rows[at + 1],
      ArrowUp: rows[at - 1],
      Home: rows[0],
      End: rows.at(-1),
    }[event.key];
    if (at < 0 || !next) return;
    event.preventDefault();
    next.focus();
    // With details open, they follow, like in a mail program.
    if (openId) router.replace(next.getAttribute('href')!, { scroll: false });
  }

  const days = Map.groupBy(items, ({ createdAt }) => dayName(createdAt));
  return (
    <div role="group" aria-label={label} onKeyDown={onKeyDown}>
      {[...days].map(([day, rows]) => (
        <section key={day}>
          <h2 className="sticky top-0 z-1 bg-ground px-4 py-2 text-small font-medium text-soft sm:px-6 lg:pl-9">
            {day}
          </h2>
          <ul>
            {rows.map(({ id, createdAt, href, title, note, mark }) => (
              <li key={id} className="border-t border-line">
                <Link
                  id={rowId(id)}
                  href={href}
                  prefetch={false}
                  scroll={false}
                  tabIndex={id === tabStop ? 0 : -1}
                  onFocus={() => setFocusedId(id)}
                  aria-current={id === openId ? 'true' : undefined}
                  className={`grid min-h-14 scroll-my-10 grid-cols-[minmax(0,1fr)_auto_4rem] items-center gap-3 px-4 py-2 focus-visible:-outline-offset-2 sm:px-6 lg:pl-9 ${id === openId ? 'bg-picked' : 'hover:bg-tint'}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{title}</span>
                    <span className="block truncate text-small text-soft">
                      {note}
                    </span>
                  </span>
                  <span>{mark}</span>
                  <time
                    dateTime={createdAt}
                    title={fullTime(createdAt)}
                    className="text-end text-small whitespace-nowrap text-soft"
                  >
                    {clockTime(createdAt)}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Where the details will be. `children` help to read the list. */
export const NothingPicked = ({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) => (
  <div className="max-w-prose space-y-8">
    <div>
      <p className="text-section font-semibold">{title}</p>
      <p className="mt-2 text-soft pointer-coarse:hidden">
        With the keyboard, move with the arrow keys and open with Enter.
      </p>
    </div>
    {children}
  </div>
);
