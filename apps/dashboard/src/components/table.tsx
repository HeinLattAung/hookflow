import Link from 'next/link';
import type { ReactNode } from 'react';

export function Table({
  columns,
  children,
}: {
  columns: string[];
  children: ReactNode;
}) {
  return (
    <table className="w-full">
      <thead className="text-sm text-muted">
        <tr>
          {columns.map((column) => (
            <th key={column} className="px-4 py-2.5 whitespace-nowrap">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

export const Row = ({ children }: { children: ReactNode }) => (
  <tr className="relative border-t border-line has-[a.row-link]:hover:bg-page">
    {children}
  </tr>
);

export const Cell = ({
  children,
  className = '',
}: {
  children?: ReactNode;
  className?: string;
}) => <td className={`px-4 py-2.5 ${className}`}>{children}</td>;

/** Its click area covers the whole row. */
export const RowLink = ({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) => (
  <Link
    href={href}
    className="row-link font-medium after:absolute after:inset-0"
  >
    {children}
  </Link>
);
