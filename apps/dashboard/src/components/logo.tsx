/** A hook that ends in an arrow: something caught and passed on. */
export const Logo = () => (
  <span className="flex items-center gap-2 text-lg font-bold tracking-tight">
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M6 3v10a6 6 0 0 0 12 0V6"
        strokeWidth="3"
        strokeLinecap="round"
        className="stroke-blue"
      />
      <path
        d="m13.5 9.5 4.5-4.5 4.5 4.5"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-red"
      />
    </svg>
    HookFlow
  </span>
);
