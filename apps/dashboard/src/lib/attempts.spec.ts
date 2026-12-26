import { describe, expect, it } from 'vitest';
import { advice, isAccepted, longResult, shortResult } from './attempts';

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
