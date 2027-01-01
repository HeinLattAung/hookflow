import { API_URL } from './api-url';
import { SHOWCASE } from './showcase';

const isDevelopment = process.env.NODE_ENV === 'development';

/**
 * What a page may load and run. With a nonce, only scripts that carry it run
 * inline, so one that somebody managed to put into a page does nothing.
 */
export function contentSecurityPolicy(nonce?: string): string {
  const policy: Record<string, string[]> = {
    'default-src': ["'self'"],
    // While developing, React needs eval and Next.js adds its styles inline.
    ...(nonce && {
      'script-src': [
        "'self'",
        `'nonce-${nonce}'`,
        ...(isDevelopment ? ["'unsafe-eval'"] : []),
      ],
      'style-src-elem': [
        "'self'",
        isDevelopment ? "'unsafe-inline'" : `'nonce-${nonce}'`,
      ],
    }),
    // Places and lengths in the drawings are style attributes.
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:'],
    'connect-src': ["'self'", ...(SHOWCASE ? [] : [API_URL])],
    'object-src': ["'none'"],
    'frame-src': ["'none'"],
    // Nobody may show the dashboard inside another site (clickjacking).
    'frame-ancestors': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
  };
  // The public page lists its scripts instead: scripts/build-public-page.mts.
  if (!nonce) {
    policy['script-src'] = ["'self'", process.env.SCRIPT_HASHES ?? ''];
  }
  return Object.entries(policy)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
}

/** Off for every page and everything in it. Copying and full screen stay on. */
const UNUSED = [
  'accelerometer',
  'camera',
  'display-capture',
  'geolocation',
  'gyroscope',
  'hid',
  'magnetometer',
  'microphone',
  'midi',
  'payment',
  'serial',
  'usb',
];

export const SECURITY_HEADERS = [
  {
    key: 'Permissions-Policy',
    value: UNUSED.map((feature) => `${feature}=()`).join(', '),
  },
  // Another site that opened this one gets no hold of its window.
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'same-origin' },
];
