'use client';

import { AlertDialog } from '@base-ui/react/alert-dialog';
import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { KeyRound } from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';
import { leaves } from '@/lib/motion';
import { Actions, BACKDROP } from './overlays';
import { Button, CopyButton, Notice } from './ui';

const POPUP =
  'floats pops fixed top-1/2 left-1/2 max-h-[calc(100dvh-2rem)] w-[min(30rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 scroll-pb-20 overflow-y-auto overscroll-contain rounded-dialog p-6 has-data-actions:pb-0 outline-none';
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
        <BaseDialog.Backdrop ref={leaves} className={BACKDROP} />
        <BaseDialog.Popup ref={leaves} data-modal className={POPUP}>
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
        <AlertDialog.Backdrop ref={leaves} className={BACKDROP} />
        <AlertDialog.Popup ref={leaves} data-modal className={POPUP}>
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
        <AlertDialog.Backdrop ref={leaves} className={BACKDROP} />
        <AlertDialog.Popup
          ref={leaves}
          data-modal
          className={POPUP}
          initialFocus={copyRef}
        >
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
