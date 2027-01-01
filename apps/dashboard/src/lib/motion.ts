/** Starts fast and ends slowly. The same as `--ease-out` in globals.css. */
const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

const mayMove = () =>
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Lets a part that has just got a new place start from the old one, given as
 * the difference. The page is laid out only once: what moves is a picture.
 */
export function moveFrom(
  element: Element | null | undefined,
  { x = 0, y = 0, width = 1 }: { x?: number; y?: number; width?: number },
  ms = 200,
) {
  if (!element || (!x && !y && width === 1) || !mayMove()) return;
  element.animate(
    [
      {
        ...((x || y) && { translate: `${x}px ${y}px` }),
        ...(width !== 1 && { scale: `${width} 1` }),
      },
      {},
    ],
    { duration: ms, easing: EASE },
  );
}

/**
 * For `ref`: the element fades out after React has removed it. So whoever opens
 * a dialog can simply stop rendering it. Until it is gone, it is only a picture:
 * no click, key or screen reader reaches it.
 */
export function leaves(element: HTMLElement | null) {
  if (!element) return;
  return () =>
    queueMicrotask(() => {
      // React also calls this for an element that stays, to test components.
      if (element.isConnected || !mayMove()) return;
      element.inert = true;
      element.ariaHidden = 'true';
      element.removeAttribute('data-modal');
      document.body.append(element);
      const remove = () => element.remove();
      element
        .animate({ opacity: 0 }, { duration: 120, easing: EASE })
        .finished.then(remove, remove);
    });
}
