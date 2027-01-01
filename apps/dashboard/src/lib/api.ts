import { API_URL } from './api-url';

export { API_URL };

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** What is wrong with which field, by its name in the API. */
    readonly fields: Record<string, string> = {},
    /** Whether `fields` says everything that `message` does. */
    readonly isAboutFields = false,
  ) {
    super(message);
  }
}

/** There is no session any more: the user has to sign in again. */
export class SignedOutError extends Error {}

/**
 * Only in memory, so a script on another page or in storage cannot read it. After
 * a reload, the httpOnly refresh cookie gets a new one.
 */
let accessToken: string | null = null;
let refreshing: Promise<void> | null = null;

interface Options {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: object;
}

export async function api<T>(path: string, options?: Options): Promise<T> {
  const text = await apiText(path, options);
  return (text ? JSON.parse(text) : undefined) as T;
}

/** For answers that JSON.parse would change, such as large numbers. */
export async function apiText(
  path: string,
  options?: Options,
): Promise<string> {
  if (!accessToken) await refresh();
  const usedToken = accessToken;
  let response = await send(path, options);
  if (response.status === 401) {
    // Unless another request has already fetched a new token meanwhile.
    if (accessToken === usedToken) await refresh();
    response = await send(path, options);
  }
  return readText(response);
}

export async function signIn(
  path: 'login' | 'register',
  body: object,
): Promise<void> {
  await readToken(await send(`/v1/auth/${path}`, { method: 'POST', body }));
}

export async function signOut(): Promise<void> {
  await readText(await send('/v1/auth/logout', { method: 'POST' }));
  accessToken = null;
  channel()?.postMessage('signed-out');
}

/** Other tabs sign out too, instead of keeping the last user's data on screen. */
export function onSignOut(callback: () => void): () => void {
  const listener = channel();
  if (!listener) return () => undefined;
  listener.onmessage = () => {
    accessToken = null;
    callback();
  };
  return () => listener.close();
}

const channel = () =>
  typeof BroadcastChannel === 'undefined'
    ? null
    : new BroadcastChannel('hookflow');

/**
 * Each refresh token works once, so only one refresh may run at a time: in this
 * tab through the shared promise, and across tabs through the lock.
 */
function refresh(): Promise<void> {
  refreshing ??= withLock(async () => {
    const response = await send('/v1/auth/refresh', { method: 'POST' });
    if (response.status === 401) {
      accessToken = null;
      throw new SignedOutError('Sign in to continue');
    }
    await readToken(response);
  }).finally(() => (refreshing = null));
  return refreshing;
}

const withLock = async (work: () => Promise<void>): Promise<void> =>
  typeof navigator !== 'undefined' && navigator.locks
    ? navigator.locks.request('hookflow-refresh', work)
    : work();

async function send(
  path: string,
  { method = 'GET', body }: Options = {},
): Promise<Response> {
  try {
    return await fetch(API_URL + path, {
      method,
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
      },
      body: body && JSON.stringify(body),
      // The refresh cookie only exists for these routes.
      credentials: path.startsWith('/v1/auth/') ? 'include' : 'omit',
    });
  } catch {
    throw new ApiError(0, `Cannot reach the API at ${API_URL}`);
  }
}

async function readToken(response: Response): Promise<void> {
  const body = JSON.parse(await readText(response)) as { accessToken: string };
  accessToken = body.accessToken;
}

async function readText(response: Response): Promise<string> {
  const text = await response.text();
  if (response.ok) return text;
  const messages = messagesOf(text);
  const fields = Object.fromEntries(
    messages.flatMap((message) => {
      const match = FIELD.exec(message);
      if (!match) return [];
      return [[match[1]!, upperFirst(message.slice(match[0].length + 2))]];
    }),
  );
  throw new ApiError(
    response.status,
    messages.map(readable).join('. ') || `The API answered ${response.status}`,
    fields,
    messages.length > 0 && messages.every((message) => FIELD.test(message)),
  );
}

function messagesOf(text: string): string[] {
  try {
    const { message } = JSON.parse(text) as { message?: unknown };
    return message ? [message].flat().map(String) : [];
  } catch {
    return []; // not JSON
  }
}

/** The field in "subscribedEvents.1: must be...", before the colon. */
const FIELD = /^([a-z][a-zA-Z]*)(\.\d+)*(?=: )/;
const upperFirst = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

/** "subscribedEvents.1: must be..." becomes "Subscribed events: must be..." */
const readable = (message: string) =>
  message.replace(FIELD, (_, field: string) =>
    field === 'url'
      ? 'URL'
      : upperFirst(field.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`)),
  );

/** What the API says about one field of a form, for the place below it. */
export const fieldError = (error: Error | null, field: string) =>
  error instanceof ApiError ? error.fields[field] : undefined;

/** The error, unless the form shows all of it below these fields. */
export const otherError = (error: Error | null, ...shown: string[]) =>
  error instanceof ApiError &&
  error.isAboutFields &&
  Object.keys(error.fields).every((field) => shown.includes(field))
    ? null
    : error;
