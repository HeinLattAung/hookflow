'use client';

import { Menu as BaseMenu } from '@base-ui/react/menu';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { later } from './later';
import { Button } from './ui';

export const BACKDROP =
  'dims fixed inset-0 bg-night/60 supports-[-webkit-touch-callout:none]:absolute supports-[-webkit-touch-callout:none]:min-h-dvh';

const dialogs = () => import('./dialogs');
export const Dialog = later(() => dialogs().then(({ Dialog }) => Dialog));
export const Confirm = later(() => dialogs().then(({ Confirm }) => Confirm));
export const SecretDialog = later(() =>
  dialogs().then(({ SecretDialog }) => SecretDialog),
);

/**
 * The buttons at the end of a dialog or a band, the main one last. Those of a
 * dialog stay in sight where it is higher than the screen.
 */
export const Actions = ({ children }: { children: ReactNode }) => (
  <div
    data-actions
    className="sticky bottom-0 z-1 -mx-6 -mt-3 flex flex-wrap justify-end gap-2 bg-ground px-6 pt-3 pb-6 in-data-band:static in-data-band:m-0 in-data-band:justify-start in-data-band:bg-transparent in-data-band:p-0"
  >
    {children}
  </div>
);

export const MENU_ITEM =
  'flex min-h-11 cursor-default items-center gap-2.5 rounded-small py-1.5 pr-4 pl-2.5 outline-none select-none data-highlighted:bg-picked';

/** The floating part of a menu, for the content of a `Menu.Root`. */
export const MenuPopup = ({
  align,
  children,
}: {
  align: 'start' | 'end';
  children: ReactNode;
}) => (
  <BaseMenu.Portal>
    <BaseMenu.Positioner
      className="z-10 outline-none"
      sideOffset={4}
      align={align}
    >
      <BaseMenu.Popup className="floats pops max-h-(--available-height) min-w-44 origin-(--transform-origin) overflow-y-auto rounded-control p-1 outline-none">
        {children}
      </BaseMenu.Popup>
    </BaseMenu.Positioner>
  </BaseMenu.Portal>
);

export interface MenuItem {
  text: string;
  icon?: LucideIcon;
  onSelect: () => void;
  /** Red, and apart from the others. */
  danger?: boolean;
}

/** Things to do that are not needed every day. */
export function Menu({
  text = 'More',
  label,
  items,
}: {
  text?: string;
  /** For screen readers, if several menus on a page have the same text. */
  label?: string;
  items: MenuItem[];
}) {
  return (
    <BaseMenu.Root modal={false}>
      <BaseMenu.Trigger aria-label={label} render={<Button />}>
        {text}
        <ChevronDown className="turns" aria-hidden />
      </BaseMenu.Trigger>
      <MenuPopup align="end">
        {items.map(({ text, icon: Icon, onSelect, danger }) => (
          <BaseMenu.Item
            key={text}
            onClick={onSelect}
            className={`${MENU_ITEM} ${danger ? 'text-bad not-first:mt-1' : ''}`}
          >
            {Icon && <Icon className="size-4.5" aria-hidden />}
            {text}
          </BaseMenu.Item>
        ))}
      </MenuPopup>
    </BaseMenu.Root>
  );
}
