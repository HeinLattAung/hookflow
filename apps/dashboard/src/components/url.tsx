import { Fragment } from 'react';
import { shortUrl } from '@/lib/format';

/** An address in a title. It breaks before a slash, not inside a word. */
export const UrlInTitle = ({ url }: { url: string }) =>
  shortUrl(url)
    .split(/(?=\/)/)
    .map((part, index) => (
      <Fragment key={index}>
        <wbr />
        {part}
      </Fragment>
    ));

/**
 * An address on one line. Without enough space it loses its middle, because
 * endpoints of one server differ only at the end.
 */
export function UrlInRow({ url }: { url: string }) {
  const text = shortUrl(url);
  const at = text.lastIndexOf('/');
  if (at < 1) return <span className="block truncate">{text}</span>;
  return (
    <span className="flex">
      <span className="truncate">{text.slice(0, at)}</span>
      <span className="max-w-2/3 shrink-0 truncate">{text.slice(at)}</span>
    </span>
  );
}
