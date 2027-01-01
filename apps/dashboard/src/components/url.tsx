import { Fragment } from 'react';
import { shortUrl } from '@/lib/format';

const breaking = (text: string, before: RegExp) =>
  text.split(before).map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ));

/** Text with an address in it. It breaks before a slash, not inside a word. */
export const WithUrl = ({ text }: { text: string }) =>
  breaking(text, /(?<=[^/])(?=\/[^/])/);

/** An address in a title. */
export const UrlInTitle = ({ url }: { url: string }) => (
  <>
    <wbr />
    <WithUrl text={shortUrl(url)} />
  </>
);

/** Event types can be long too. They break before a dot or an underscore. */
export const EventTypes = ({ text }: { text: string }) =>
  breaking(text, /(?=[._])/);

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
