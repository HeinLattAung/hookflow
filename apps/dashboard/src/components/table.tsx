import Link from 'next/link';
import type { ReactNode } from 'react';

/** A column of numbers has `number: true`, so that they line up. */
export type Column = string | { name: string; number: true };

export function Table({
  columns,
  children,
}: {
  columns: Column[];
  children: ReactNode;
}) {
  return (
    <table className="w-full">
      <thead className="text-small text-soft">
        <tr className="border-b-2 border-edge">
          {columns.map((column) => {
            const name = typeof column === 'string' ? column : column.name;
            return (
              <th
                key={name}
                className={`px-3 py-2 whitespace-nowrap ${typeof column === 'string' ? '' : 'text-end'}`}
              >
                {name}
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

export const Row = ({
  picked,
  children,
}: {
  /** The row whose details are open beside the table. */
  picked?: boolean;
  children: ReactNode;
}) => (
  <tr
    className={`relative border-b border-line ${picked ? 'bg-picked' : 'has-[a.row-link]:hover:bg-tint'}`}
  >
    {children}
  </tr>
);

export const Cell = ({
  number,
  children,
  className = '',
}: {
  number?: boolean;
  children?: ReactNode;
  className?: string;
}) => (
  <td
    className={`px-3 py-3 ${number ? 'text-end whitespace-nowrap' : ''} ${className}`}
  >
    {children}
  </td>
);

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
    className="row-link font-semibold after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-focus"
  >
    {children}
  </Link>
);
