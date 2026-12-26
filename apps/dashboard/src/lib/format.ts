const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['day', 86_400],
  ['hour', 3600],
  ['minute', 60],
  ['second', 1],
];
const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/** For example "3 minutes ago" or "in 5 seconds". */
export function relativeTime(time: string, now = Date.now()): string {
  const seconds = Math.round((new Date(time).getTime() - now) / 1000);
  const [unit, size] =
    UNITS.find(([, size]) => Math.abs(seconds) >= size) ?? UNITS[3]!;
  return relative.format(Math.trunc(seconds / size), unit);
}

export const fullTime = (time: string) =>
  new Date(time).toLocaleString('en', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  });

export const clockTime = (time: string, seconds = false) =>
  new Date(time).toLocaleTimeString('en', {
    timeStyle: seconds ? 'medium' : 'short',
  });

/** The heading above the rows of one day, for example "Today" or "Dec 24". */
export function dayName(time: string, now = new Date()): string {
  const date = new Date(time);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === now.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString('en', {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
}

/** An endpoint in a sentence or a list: its URL without the usual parts. */
export function shortUrl(url: string): string {
  const parsed = URL.parse(url);
  if (!parsed) return url;
  return parsed.host + (parsed.pathname + parsed.search).replace(/^\/$/, '');
}

/** For example "85 ms", "6.3 s" or "2 min 5 s". */
export function duration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${+(ms / 1000).toFixed(1)} s`;
  const seconds = Math.round(ms / 1000);
  const rest = seconds % 60;
  return `${Math.floor(seconds / 60)} min${rest ? ` ${rest} s` : ''}`;
}

/** Never rounds up to 100% while something has failed. */
export function percent(rate: number | null): string {
  if (rate === null) return '–';
  if (rate === 1) return '100%';
  return `${(Math.floor(rate * 1000) / 10).toFixed(1)}%`;
}

/**
 * The API wants a unique slug. People never see it here, so a random ending
 * avoids conflicts and covers names without Latin letters.
 */
export function slugFor(name: string): string {
  const words = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-/, '')
    .slice(0, 40)
    .replace(/-$/, '');
  const random = crypto.randomUUID().slice(0, 8);
  return words ? `${words}-${random}` : random;
}

/** Only paths of this site, so a link cannot send a user elsewhere after login. */
export function safePath(path: string | null): string {
  const base = 'http://dashboard.invalid';
  const url = path?.startsWith('/') ? URL.parse(path, base) : null;
  if (url?.origin !== base) return '/projects';
  // "/.//evil.test" becomes "//evil.test", which is another site.
  return url.pathname.startsWith('//')
    ? '/projects'
    : url.pathname + url.search;
}
