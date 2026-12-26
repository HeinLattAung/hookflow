import type { NextConfig } from 'next';

// All data comes from the API in the browser, after sign-in. The server only
// sends the pages, so there is nothing for it to cache.
const nextConfig: NextConfig = {
  // Without the API, these pages could only show errors.
  redirects: () =>
    Promise.resolve(
      process.env.NEXT_PUBLIC_SHOWCASE === 'true'
        ? ['/login', '/register', '/projects/:path*'].map((source) => ({
            source,
            destination: '/',
            permanent: false,
          }))
        : [],
    ),
  headers: () =>
    Promise.resolve([
      {
        source: '/:path*',
        headers: [
          // Nobody may show the dashboard inside another site (clickjacking).
          {
            key: 'Content-Security-Policy',
            value:
              "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
          },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'same-origin' },
        ],
      },
    ]),
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
