import { type NextRequest, NextResponse } from 'next/server';
import { contentSecurityPolicy } from './lib/security';

/**
 * Gives every page a new nonce. Next.js finds it in the policy of the request
 * and puts it on its own scripts. The public page on Vercel is built without
 * this file, see next.config.ts.
 */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(
    crypto.getRandomValues(new Uint8Array(16)),
  ).toString('base64');
  const policy = contentSecurityPolicy(nonce);
  const headers = new Headers(request.headers);
  headers.set('Content-Security-Policy', policy);
  headers.set('X-Nonce', nonce);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', policy);
  return response;
}

export const config = { matcher: '/((?!_next/static|favicon.ico).*)' };
