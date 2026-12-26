import { describe, expect, it } from 'vitest';
import {
  dayName,
  duration,
  percent,
  relativeTime,
  safePath,
  shortUrl,
  slugFor,
} from './format';

describe('format', () => {
  it('never calls a failure 100%', () => {
    expect(percent(0.99999)).toBe('99.9%');
    expect(percent(1)).toBe('100%');
    expect(percent(0)).toBe('0.0%');
    expect(percent(null)).toBe('–');
  });

  it('writes durations and times for people', () => {
    expect([85, 6000, 6300, 60_000, 125_000].map(duration)).toEqual([
      '85 ms',
      '6 s',
      '6.3 s',
      '1 min',
      '2 min 5 s',
    ]);
    const at = (seconds: number) =>
      relativeTime(new Date(seconds * 1000).toISOString(), 0);
    expect([-7300, -90, -5, 0, 5].map(at)).toEqual([
      '2 hours ago',
      '1 minute ago',
      '5 seconds ago',
      'now',
      'in 5 seconds',
    ]);
  });

  it('names days in the time zone of the reader', () => {
    const now = new Date(2026, 0, 1, 0, 30);
    const at = (...date: [number, number, number, number]) =>
      dayName(new Date(...date).toISOString(), now);
    expect(at(2026, 0, 1, 0)).toBe('Today');
    expect(at(2025, 11, 31, 23)).toBe('Yesterday');
    expect(at(2025, 11, 30, 23)).toBe('Dec 30, 2025');
    expect(at(2026, 5, 3, 1)).toBe('Jun 3');
  });

  it('shortens the URL of an endpoint', () => {
    expect(shortUrl('https://example.com/')).toBe('example.com');
    expect(shortUrl('http://a.test:81/hooks/?x=1')).toBe(
      'a.test:81/hooks/?x=1',
    );
    expect(shortUrl('Deleted endpoint')).toBe('Deleted endpoint');
    expect(shortUrl('')).toBe('');
  });

  it('makes a valid slug from any name', () => {
    const valid = /^[a-z0-9]+(-[a-z0-9]+)*$/;
    for (const name of ['My Shop!', 'ဆိုင်', '--', `${'a'.repeat(39)} b`]) {
      expect(slugFor(name)).toMatch(valid);
      expect(slugFor(name).length).toBeLessThanOrEqual(50);
    }
    expect(slugFor('My Shop!')).toMatch(/^my-shop-/);
    expect(slugFor('a')).not.toBe(slugFor('a'));
  });

  it('only returns to pages of this site after signing in', () => {
    expect(safePath('/projects/1?range=7d')).toBe('/projects/1?range=7d');
    for (const path of [
      null,
      'https://evil.test',
      '//evil.test',
      '/\\evil.test',
      '/\t/evil.test',
      '/.//evil.test',
      'javascript:alert(1)',
      'http://[',
    ]) {
      expect(safePath(path)).toBe('/projects');
    }
  });
});
