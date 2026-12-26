'use client';

import { AlertDialog } from '@base-ui/react/alert-dialog';
import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { Menu as BaseMenu } from '@base-ui/react/menu';
import { ChevronDown, KeyRound, type LucideIcon } from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';
import { Button, CopyButton, Notice } from './ui';

export const BACKDROP =
  'fixed inset-0 bg-frame/50 supports-[-webkit-touch-callout:none]:absolute supports-[-webkit-touch-callout:none]:min-h-dvh';
const POPUP =
  'floats fixed top-1/2 left-1/2 max-h-[calc(100dvh-2rem)] w-[min(30rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-dialog p-6 outline-none';
const TITLE = 'mb-4 text-section font-semibold';

/** Mount it to open it. Escape, a click outside and finishing call onClose. */
export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <BaseDialog.Root open onOpenChange={(open) => !open && onClose()}>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className={BACKDROP} />
        <BaseDialog.Popup data-modal className={POPUP}>
          <BaseDialog.Title className={TITLE}>{title}</BaseDialog.Title>
          {children}
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}

/**
 * Asks before something that cannot be undone or reaches many receivers.
 * A click outside does not close it.
 */
export function Confirm({
  title,
  action,
  kind = 'danger',
  busy,
  disabled,
  error,
  onConfirm,
  onClose,
  children,
}: {
  title: string;
  action: string;
  kind?: 'primary' | 'danger';
  busy: boolean;
  /** Until something in the dialog is filled in. */
  disabled?: boolean;
  error: Error | null;
  onConfirm: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <AlertDialog.Root open onOpenChange={(open) => !open && onClose()}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className={BACKDROP} />
        <AlertDialog.Popup data-modal className={POPUP}>
          <AlertDialog.Title className={TITLE}>{title}</AlertDialog.Title>
          <div className="space-y-5">
            <AlertDialog.Description render={<div />} className="text-soft">
              {children}
            </AlertDialog.Description>
            <Notice error={error} />
            <Actions>
              <Button onClick={onClose}>Cancel</Button>
              <Button
                kind={kind}
                busy={busy}
                disabled={disabled}
                onClick={onConfirm}
              >
                {action}
              </Button>
            </Actions>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

/** The buttons at the end of a dialog or form, the main one last. */
export const Actions = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap justify-end gap-2">{children}</div>
);

/**
 * A key or secret that the API returns only once. It cannot be closed by
 * accident, and asks again if nothing was copied.
 */
export function SecretDialog({
  title,
  secret,
  onClose,
  children,
}: {
  title: string;
  secret: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const [isCopied, setIsCopied] = useState(false);
  const [isWarned, setIsWarned] = useState(false);
  const copyRef = useRef<HTMLButtonElement>(null);
  const leave = () => (isCopied ? onClose() : setIsWarned(true));
  const isWarning = isWarned && !isCopied;
  return (
    <AlertDialog.Root open onOpenChange={(open) => !open && leave()}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className={BACKDROP} />
        <AlertDialog.Popup data-modal className={POPUP} initialFocus={copyRef}>
          <AlertDialog.Title className={TITLE}>{title}</AlertDialog.Title>
          <div className="space-y-5">
            <AlertDialog.Description className="text-soft">
              {children}
            </AlertDialog.Description>
            <code
              className="block rounded-code bg-tint p-4 break-all"
              // Selected and copied by hand is as good as the button.
              onCopy={() => setIsCopied(true)}
            >
              {secret}
            </code>
            <p
              role="status"
              className={`flex gap-2.5 font-medium ${isWarning ? 'text-red' : ''}`}
            >
              <KeyRound className="mt-0.5 size-4.5 shrink-0" aria-hidden />
              {isWarning
                ? 'You have not copied it yet. Nobody can show it to you later.'
                : 'Save it now. HookFlow will not show it again.'}
            </p>
            <Actions>
              <CopyButton
                ref={copyRef}
                text={secret}
                kind={isCopied ? 'secondary' : 'primary'}
                onCopied={() => setIsCopied(true)}
              />
              <Button
                kind={isCopied ? 'primary' : 'secondary'}
                onClick={isWarning ? onClose : leave}
              >
                {isWarning ? 'Close without copying' : 'Done'}
              </Button>
            </Actions>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export const MENU_ITEM =
  'flex min-h-9 cursor-default items-center gap-2.5 rounded-code py-1.5 pr-4 pl-2.5 outline-none select-none data-highlighted:bg-picked pointer-coarse:min-h-11';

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
      <BaseMenu.Popup className="floats max-h-(--available-height) min-w-44 origin-(--transform-origin) overflow-y-auto rounded-control p-1 outline-none">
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
        <ChevronDown aria-hidden />
      </BaseMenu.Trigger>
      <MenuPopup align="end">
        {items.map(({ text, icon: Icon, onSelect, danger }) => (
          <BaseMenu.Item
            key={text}
            onClick={onSelect}
            className={`${MENU_ITEM} ${danger ? 'text-red not-first:mt-1' : ''}`}
          >
            {Icon && <Icon className="size-4.5" aria-hidden />}
            {text}
          </BaseMenu.Item>
        ))}
      </MenuPopup>
    </BaseMenu.Root>
  );
}
