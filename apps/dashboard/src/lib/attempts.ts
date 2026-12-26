import type { Attempt } from './types';

type Result = Pick<Attempt, 'responseStatus' | 'errorCode'>;

/** Without an answer: a few words for the route, a sentence, and what to do. */
const ERRORS: Record<string, [short: string, long: string, advice: string]> = {
  timeout: [
    'No answer',
    'The receiver did not answer in time',
    'It has 10 seconds. Let it answer first, and do slow work afterwards.',
  ],
  dns: [
    'No host',
    'The host name was not found',
    'Check the host name in the URL of the endpoint.',
  ],
  connection: [
    'No connection',
    'The connection failed',
    'Check that the receiver is running and that its certificate is valid.',
  ],
  blocked_ip: [
    'Blocked',
    'Blocked: the address is not public',
    'Change the endpoint to a public URL.',
  ],
  worker_lost: [
    'Unknown',
    'HookFlow was interrupted, so the result is unknown',
    'The receiver may have it already. It can tell by the event ID.',
  ],
};

export const isAccepted = ({ responseStatus }: Result) =>
  responseStatus !== null && responseStatus >= 200 && responseStatus < 300;

export const shortResult = ({ responseStatus, errorCode }: Result): string =>
  responseStatus !== null
    ? String(responseStatus)
    : (ERRORS[errorCode ?? '']?.[0] ?? 'Error');

export const longResult = (attempt: Result): string =>
  attempt.responseStatus !== null
    ? `${isAccepted(attempt) ? 'Accepted' : 'Refused'} with ${attempt.responseStatus}`
    : (ERRORS[attempt.errorCode ?? '']?.[1] ?? 'It failed');

/** What to do about an attempt that failed. */
export function advice({ responseStatus: status, errorCode }: Result): string {
  if (status === null) return ERRORS[errorCode ?? '']?.[2] ?? '';
  if (status < 400) {
    return 'HookFlow does not follow redirects. Change the endpoint to the final URL.';
  }
  if (status === 401 || status === 403) {
    return 'Check that the receiver has the right signing secret and needs no login.';
  }
  if (status === 404 || status === 410) {
    return 'Nothing is there. Check the URL of the endpoint.';
  }
  if (status === 429) return 'The receiver gets more requests than it allows.';
  if (status >= 500) {
    return 'The receiver has a problem of its own. Look in its logs.';
  }
  return 'The receiver does not accept this request. Its answer may say why.';
}
