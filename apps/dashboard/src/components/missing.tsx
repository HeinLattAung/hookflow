import Link from 'next/link';

/** In place of a whole page that is not there. */
export const Missing = ({
  title,
  children,
  href,
  link,
  inside = false,
}: {
  title: string;
  children: string;
  href: string;
  link: string;
  /** Beside a list, which has the title of the page. */
  inside?: boolean;
}) => (
  <div className="max-w-prose">
    {inside ? (
      <h2 className="headline text-detail">{title}</h2>
    ) : (
      <h1 className="headline text-title">{title}</h1>
    )}
    <p className="mt-2 mb-6 text-soft">{children}</p>
    <Link href={href} className="tap font-semibold underline">
      {link}
    </Link>
  </div>
);
