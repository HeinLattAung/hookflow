/** A hook that ends in an arrow: something caught and passed on. */
export const Logo = ({ small = false }: { small?: boolean }) => (
  <span className="flex items-center gap-2 headline text-[1.3125rem] leading-none">
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M6 3v10a6 6 0 0 0 12 0V6" stroke="currentColor" />
      <path d="m13.5 9.5 4.5-4.5 4.5 4.5" className="stroke-tip" />
    </svg>
    <span className={small ? 'hidden sm:inline' : undefined}>HookFlow</span>
  </span>
);
