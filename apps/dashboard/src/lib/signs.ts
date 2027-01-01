import type { Endpoint } from './types';

/** The longest text that fits on the sign of a shop. */
const LENGTH = 14;
/** Names that say nothing about whose server it is. */
const COMMON = /^(www|api|app|webhooks?|hooks?|v\d+)$/;

const words = (text: string) =>
  text
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join(' ');

const cut = (text: string) => {
  const letters = Array.from(text);
  return letters.length <= LENGTH
    ? text
    : `${letters
        .slice(0, LENGTH - 1)
        .join('')
        .trimEnd()}…`;
};

/** The last part of the path that says something, if there is one. */
function pathName({ pathname }: URL): string {
  const part = pathname
    .split('/')
    .findLast((part) => part && !COMMON.test(part));
  try {
    return words(decodeURIComponent(part ?? ''));
  } catch {
    return words(part!);
  }
}

function hostName(url: URL): string {
  const { hostname, port } = url;
  // The name of a server of one's own says nothing either.
  if (/^(localhost|[\d.]+|\[.*\])$/.test(hostname)) {
    return pathName(url) || (port ? `Port ${port}` : hostname);
  }
  const labels = hostname.split('.');
  const names = labels.length > 1 ? labels.slice(0, -1) : labels;
  return words(names.find((name) => !COMMON.test(name)) ?? names.at(-1)!);
}

/**
 * What stands on the shop of each endpoint, by its ID. An endpoint has no name
 * of its own, so it comes from the address. Two on one server are told apart by
 * the end of their path.
 */
export function signsOf(
  endpoints: Pick<Endpoint, 'id' | 'url'>[],
): Map<string, string> {
  const shops = endpoints.map(({ id, url }) => {
    const parsed = URL.parse(url);
    return { id, parsed, sign: parsed ? hostName(parsed) : url };
  });
  const count = new Map<string, number>();
  for (const { sign } of shops) count.set(sign, (count.get(sign) ?? 0) + 1);
  return new Map(
    shops.map(({ id, parsed, sign }) => [
      id,
      cut((count.get(sign)! > 1 && parsed && pathName(parsed)) || sign),
    ]),
  );
}
