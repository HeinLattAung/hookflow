import type { ReactNode } from 'react';

/** The title of a page, above the road. The drawing stands on the road. */
export const PageTop = ({
  title,
  size = 'text-title',
  isLive = false,
  hasRoad = true,
  before,
  action,
  drawing,
  children,
}: {
  title: ReactNode;
  size?: 'text-title' | 'text-sentence' | 'text-detail';
  /** The title says how things are, and is read out when that changes. */
  isLive?: boolean;
  /** Not if the page goes on with a street, which has its own. */
  hasRoad?: boolean;
  /** The way back. */
  before?: ReactNode;
  /** The main button, beside the title. */
  action?: ReactNode;
  drawing?: ReactNode;
  children?: ReactNode;
}) => (
  <header
    className={`mb-8 flex flex-wrap items-end justify-between gap-x-10 lg:mb-10 lg:pt-6 ${hasRoad ? 'scene pb-2' : ''}`}
  >
    <div
      className={`min-w-0 flex-[1_1_20rem] ${hasRoad ? 'pb-6 lg:pb-8' : ''}`}
    >
      {before}
      <div className="flex flex-wrap items-center gap-x-7 gap-y-3">
        <div role={isLive ? 'status' : undefined} className="min-w-0">
          <h1
            className={`headline max-w-[16em] [overflow-wrap:anywhere] ${size}`}
          >
            {title}
          </h1>
        </div>
        {action && <div className="flex min-h-12 items-center">{action}</div>}
      </div>
      {children}
    </div>
    {drawing}
  </header>
);

/** What the page is for, in one sentence below its title. */
export const Lead = ({ children }: { children: ReactNode }) => (
  <p className="mt-3 max-w-prose text-lead text-soft">{children}</p>
);
