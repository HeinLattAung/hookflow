import type { NextConfig } from 'next';
import { contentSecurityPolicy, SECURITY_HEADERS } from './src/lib/security';
import { SHOWCASE } from './src/lib/showcase';

// All data comes from the API in the browser, after sign-in. The server only
// sends the pages, so there is nothing for it to cache.
const nextConfig: NextConfig = {
  // Without the API, these pages could only show errors.
  redirects: () =>
    Promise.resolve(
      SHOWCASE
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
          ...SECURITY_HEADERS,
          // The app sets its own for each request, in proxy.app.ts.
          ...(SHOWCASE
            ? [
                {
                  key: 'Content-Security-Policy',
                  value: contentSecurityPolicy(),
                },
              ]
            : []),
        ],
      },
    ]),
  // Only the app has proxy.app.ts. The public page stays finished files, so
  // that a visit starts no program.
  pageExtensions: SHOWCASE ? ['tsx', 'ts'] : ['app.ts', 'tsx', 'ts'],
  generateBuildId: () => process.env.BUILD_ID ?? null,
  poweredByHeader: false,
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
