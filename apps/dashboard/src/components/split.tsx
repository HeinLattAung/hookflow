'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  type KeyboardEvent,
  memo,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { clockTime, dayName, fullTime } from '@/lib/format';
import { moveFrom } from '@/lib/motion';
import { Pigeon } from './drawings';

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
    // Where they stand beside each other, each has its own scroll bar.
    if (openId) window.scrollTo(0, 0);
    detailRef.current?.scrollTo(0, 0);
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
    <div
      data-split
      className="sm:-mx-6 sm:-my-6 sm:grid sm:grid-cols-[20rem_minmax(0,1fr)] md:grid-cols-[22rem_minmax(0,1fr)] lg:-mx-9 lg:grid-cols-[clamp(23rem,30vw,26.875rem)_minmax(0,1fr)] tall:h-[calc(100dvh-var(--top))] tall:grid-rows-[auto_minmax(0,1fr)]"
    >
      <section
        ref={listRef}
        // With enough height, its heading is above both and only the rows are
        // beside the details. Otherwise the heading scrolls away with the rows.
        className={`border-road sm:sticky sm:top-0 sm:h-dvh sm:self-start sm:overflow-y-auto sm:overscroll-contain sm:border-r-3 tall:contents ${openId ? 'max-sm:hidden' : ''}`}
      >
        {list}
      </section>
      <section
        ref={detailRef}
        tabIndex={-1}
        aria-label="Details"
        className={`@container min-w-0 outline-none sm:overflow-x-clip sm:p-6 lg:px-9 tall:col-start-2 tall:row-start-2 tall:overflow-x-hidden tall:overflow-y-auto tall:overscroll-contain ${openId ? '' : 'max-sm:hidden'}`}
      >
        <h1 className="sr-only sm:hidden">{title}</h1>
        {openId && (
          <Link
            href={back.href}
            className="relative z-1 -mt-2 mb-4 inline-flex min-h-11 items-center gap-2 font-semibold sm:hidden"
          >
            <ArrowLeft className="size-4.5" aria-hidden />
            {back.text}
          </Link>
        )}
        <div className="max-w-5xl">{children}</div>
      </section>
    </div>
  );
}

/** The title and the filters, above the road. */
export const ListHeader = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <header className="scene flex flex-wrap items-center justify-between gap-x-8 gap-y-3 pb-6 sm:px-6 sm:pt-6 lg:px-9 tall:col-span-full">
    <h1 className="headline text-title">{title}</h1>
    {children}
  </header>
);

/** Everything under the header: rows, or why there are none. */
export const ListBody = ({ children }: { children: ReactNode }) => (
  <div className="@container border-road max-sm:-mx-4 max-sm:overflow-clip tall:min-h-0 tall:overflow-y-auto tall:border-r-3 tall:overscroll-contain">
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
  /** The route, and its result in a word where there is room for both. */
  mark?: ReactNode;
  word?: ReactNode;
}

/** A long list has hundreds, so each is drawn again only if it changes. */
const ListRow = memo(function ListRow({
  item: { id, createdAt, href, title, note, mark, word },
  isOpen,
  isTabStop,
  onFocus,
}: {
  item: ListItem;
  isOpen: boolean;
  isTabStop: boolean;
  onFocus: (id: string) => void;
}) {
  return (
    <li className="relative border-t border-line">
      {isOpen && (
        <span data-picked className="absolute inset-0 -z-1 bg-picked" />
      )}
      <Link
        id={rowId(id)}
        href={href}
        prefetch={false}
        scroll={false}
        tabIndex={isTabStop ? 0 : -1}
        onFocus={() => onFocus(id)}
        aria-current={isOpen ? 'true' : undefined}
        className={`flex min-h-16 scroll-my-10 items-center gap-4 px-4 py-2.5 focus-visible:-outline-offset-2 sm:px-6 lg:pl-9 ${isOpen ? '' : 'hover:bg-tint'}`}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{title}</span>
          <span className="block truncate text-small text-soft">{note}</span>
        </span>
        <span className="grid shrink-0 items-center gap-x-3 @min-[24rem]:grid-cols-[auto_4.5rem] @min-[24rem]:justify-items-end">
          <span className="@min-[24rem]:row-span-2">{mark}</span>
          {word && (
            <span className="text-small font-medium @max-[24rem]:sr-only">
              {word}
            </span>
          )}
          <time
            dateTime={createdAt}
            title={fullTime(createdAt)}
            className="text-small whitespace-nowrap text-soft"
          >
            {clockTime(createdAt)}
          </time>
        </span>
      </Link>
    </li>
  );
});

const topOf = (element: Element) => element.getBoundingClientRect().top;

/** New rows come out from under the heading and push the others down. */
function useSlidingRows(
  root: RefObject<HTMLDivElement | null>,
  items: ListItem[],
) {
  const newest = useRef<string>(undefined);
  useLayoutEffect(() => {
    const before = newest.current;
    newest.current = items[0]?.id;
    const list = root.current;
    if (!list || !before || before === newest.current) return;
    const [first, old] = [newest.current ?? '', before].map((id) =>
      document.getElementById(rowId(id)),
    );
    if (!first || !old) return;
    // Someone who has scrolled down reads there, and the browser keeps the place.
    const top = Math.max(0, topOf(list.parentElement!));
    if (topOf(list) < top - 1) return;
    // After many at once, only the end of the way is shown.
    const y = Math.max(topOf(first) - topOf(old), -200);
    for (const [index, day] of [...list.children].entries()) {
      moveFrom(index === 0 ? day.lastElementChild : day, { y }, 300);
    }
  }, [root, items]);
}

/** The colour of the open row moves from the row that was open before. */
function useSlidingPick(
  root: RefObject<HTMLDivElement | null>,
  openId: string | undefined,
) {
  const last = useRef(openId);
  useLayoutEffect(() => {
    const before = last.current && document.getElementById(rowId(last.current));
    last.current = openId;
    const pick = root.current?.querySelector('[data-picked]');
    // Hidden on a phone, where the details have the whole screen.
    if (!before || !pick || !before.offsetParent) return;
    const y = topOf(before) - topOf(pick);
    // From far away it would only flash across the screen.
    if (Math.abs(y) < 400) moveFrom(pick, { y });
  }, [root, openId]);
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
  /** The same objects as long as nothing changes, for example from useMemo. */
  items: ListItem[];
  openId: string | undefined;
}) {
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  useSlidingRows(root, items);
  useSlidingPick(root, openId);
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
    <div ref={root} role="group" aria-label={label} onKeyDown={onKeyDown}>
      {[...days].map(([day, rows]) => (
        <section key={day}>
          <h2 className="sticky top-0 z-1 bg-ground px-4 max-sm:top-(--bar) py-2 text-small font-semibold text-soft sm:px-6 lg:pl-9">
            {day}
          </h2>
          <ul className="isolate">
            {rows.map((item) => (
              <ListRow
                key={item.id}
                item={item}
                isOpen={item.id === openId}
                isTabStop={item.id === tabStop}
                onFocus={setFocusedId}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** What happened, above the road. The drawing stands on it if there is room. */
export const DetailsTop = ({
  drawing,
  children,
}: {
  drawing?: ReactNode;
  children: ReactNode;
}) => (
  <header className="scene mb-8 flex items-end justify-between gap-x-8 pb-2">
    <div className="min-w-0 flex-1 pb-6">{children}</div>
    <div className="shrink-0 @max-[30rem]:hidden">{drawing}</div>
  </header>
);

/** Where the details will be. `children` help to read the list. */
export const NothingPicked = ({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) => (
  <>
    <DetailsTop drawing={<Pigeon className="h-24" />}>
      <p className="headline text-detail text-balance">{title}</p>
      <p className="mt-3 text-soft pointer-coarse:hidden">
        With the keyboard, move with the arrow keys and open with Enter.
      </p>
    </DetailsTop>
    {children}
  </>
);
