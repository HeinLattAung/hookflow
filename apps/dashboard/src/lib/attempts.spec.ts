import { describe, expect, it } from 'vitest';
import {
  advice,
  headlineOf,
  isAccepted,
  longResult,
  shortResult,
  tookIt,
} from './attempts';

const answered = (responseStatus: number) => ({
  responseStatus,
  errorCode: null,
});
const failed = (errorCode: string) => ({ responseStatus: null, errorCode });

describe('results of attempts', () => {
  it('accepts only 2xx, like the worker', () => {
    expect([199, 200, 299, 300].map((s) => isAccepted(answered(s)))).toEqual([
      false,
      true,
      true,
      false,
    ]);
    expect(isAccepted(failed('timeout'))).toBe(false);
  });

  it('names the answer or what went wrong', () => {
    expect(shortResult(answered(503))).toBe('503');
    expect(longResult(answered(503))).toBe('Refused with 503');
    expect(longResult(answered(204))).toBe('Accepted with 204');
    expect(shortResult(failed('timeout'))).toBe('No answer');
    // A code that a newer worker may add.
    expect(shortResult(failed('new'))).toBe('Error');
    expect(longResult(failed('new'))).toBe('It failed');
    expect(advice(failed('new'))).toBe('');
  });

  it('says what to do', () => {
    expect(advice(answered(301))).toContain('final URL');
    expect(advice(answered(401))).toContain('signing secret');
    expect(advice(answered(404))).toContain('URL of the endpoint');
    expect(advice(answered(422))).toContain('may say why');
    expect(advice(answered(429))).toContain('more requests');
    expect(advice(answered(500))).toContain('logs');
    expect(advice(failed('blocked_ip'))).toContain('public URL');
  });
});

describe('headlineOf', () => {
  const answers = (...statuses: (number | null)[]) =>
    statuses.map((responseStatus) => ({
      responseStatus,
      errorCode: responseStatus === null ? 'timeout' : null,
    }));
  const say = (
    status: Parameters<typeof headlineOf>[0]['status'],
    attempts: ReturnType<typeof answers>,
    wasShut = false,
  ) => headlineOf({ status, attempts }, 'Night Shop', wasShut);

  it('says nobody answered only if that is so', () => {
    expect(say('dead', answers(503, 503, null, 503, 503))).toBe(
      'Five knocks, and nobody answered',
    );
    expect(say('dead', answers(503, 404))).toBe('Night Shop did not take it');
    expect(say('dead', answers(400))).toBe('Night Shop did not take it');
    expect(say('pending', answers(null))).toBe('Nobody answered yet');
    expect(say('pending', answers(429))).toBe('Night Shop did not take it yet');
  });

  it('says how it arrived', () => {
    expect(say('succeeded', answers(200))).toBe('Delivered at the first knock');
    expect(say('succeeded', answers(503, 200))).toBe('Delivered at knock 2');
    expect(say('succeeded', answers(200), true)).toBe(
      'Night Shop opened the door',
    );
    expect(say('pending', [])).toBe('On its way to Night Shop');
  });

  it('draws the shop open until someone knew better', () => {
    expect(tookIt('pending', 0)).toBe(true);
    expect(tookIt('pending', 0, true)).toBe(false);
    expect(tookIt('processing', 1)).toBe(false);
    expect(tookIt('canceled', 0)).toBe(false);
    expect(tookIt('succeeded', 2, true)).toBe(true);
  });
});
