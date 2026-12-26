import dns, { type LookupAddress } from 'node:dns';
import { once } from 'node:events';
import http, { type IncomingMessage } from 'node:http';
import https from 'node:https';
import type { LookupFunction } from 'node:net';
import { isPublicAddress, literalAddress } from '@hookflow/shared';

const MAX_RESPONSE_BYTES = 4096;

export type AttemptResult = { startedAt: Date; durationMs?: number } & (
  | { responseStatus: number; responseBody: string; retryAfter?: string }
  | {
      errorCode:
        'timeout' | 'dns' | 'connection' | 'blocked_ip' | 'worker_lost';
    }
);

/**
 * Sends one POST request. It never throws for a problem on the receiver's side.
 * Redirects are not followed, so a receiver cannot send us to another address.
 *
 * It uses node:http instead of fetch to choose the IP address of the connection
 * itself. For the same reason connections are never reused.
 */
export async function sendWebhook(
  url: string,
  headers: Record<string, string>,
  body: string,
  { timeoutMs, allowPrivate }: { timeoutMs: number; allowPrivate: boolean },
): Promise<AttemptResult> {
  const startedAt = new Date();
  const start = performance.now();
  const timing = () => ({
    startedAt,
    durationMs: Math.round(performance.now() - start),
  });

  // One deadline for everything: DNS, connecting, sending and the answer.
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    if (!allowPrivate) {
      // Node.js does not look up a host that already is an IP address.
      const address = literalAddress(new URL(url));
      if (address) assertPublic(address);
    }
    const { request } = url.startsWith('https:') ? https : http;
    const outgoing = request(url, {
      method: 'POST',
      agent: false,
      lookup: allowPrivate ? undefined : lookupPublic,
      headers: { ...headers, 'Content-Length': Buffer.byteLength(body) },
      signal,
    });
    // A receiver may answer and hang up before it has read the whole body.
    outgoing.on('error', () => undefined);
    outgoing.end(body);
    const [response] = (await once(outgoing, 'response')) as [IncomingMessage];
    const responseBody = await readStart(response);
    return {
      ...timing(),
      responseStatus: response.statusCode ?? 0,
      responseBody,
      retryAfter: response.headers['retry-after'],
    };
  } catch (error) {
    return { ...timing(), errorCode: errorCode(error, signal) };
  }
}

/** The status already decides the result, so a body that breaks off is fine. */
async function readStart(response: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for await (const chunk of response as AsyncIterable<Buffer>) {
      chunks.push(chunk);
      size += chunk.length;
      if (size >= MAX_RESPONSE_BYTES) break; // also closes the connection
    }
  } catch {
    // keep what arrived
  }
  const start = Buffer.concat(chunks).subarray(0, MAX_RESPONSE_BYTES);
  // stream: true drops a character that was cut in half.
  // PostgreSQL text cannot hold NUL.
  return new TextDecoder().decode(start, { stream: true }).replaceAll('\0', '');
}

class BlockedAddressError extends Error {}

function assertPublic(address: string): void {
  if (!isPublicAddress(address)) throw new BlockedAddressError();
}

/**
 * Resolves the name, checks every address and connects to exactly those. Checking
 * the name earlier would not be enough: it can resolve to a public address first
 * and to a private one a moment later (DNS rebinding).
 */
const lookupPublic: LookupFunction = (hostname, options, callback) => {
  dns.lookup(
    hostname,
    { ...options, all: true },
    (error, addresses: LookupAddress[]) => {
      if (error) return callback(error, '');
      try {
        for (const { address } of addresses) assertPublic(address);
      } catch (blocked) {
        return callback(blocked as Error, '');
      }
      if (options.all) return callback(null, addresses);
      const [first] = addresses;
      callback(null, first?.address ?? '', first?.family);
    },
  );
};

function errorCode(
  error: unknown,
  signal: AbortSignal,
): 'timeout' | 'dns' | 'connection' | 'blocked_ip' {
  if (error instanceof BlockedAddressError) return 'blocked_ip';
  const { code, syscall } = error as NodeJS.ErrnoException;
  if (signal.aborted || code === 'ETIMEDOUT') return 'timeout';
  return syscall === 'getaddrinfo' ? 'dns' : 'connection';
}
