import { retryDelayMs } from './retry-policy.js';

const timing = { startedAt: new Date(), durationMs: 1 };
const status = (responseStatus: number, retryAfter?: string) => ({
  ...timing,
  responseStatus,
  responseBody: '',
  retryAfter,
});

describe('retryDelayMs', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    [1, 5_000],
    [2, 30_000],
    [3, 120_000],
    [4, 600_000],
  ])('waits after attempt %i for %i ms plus up to half', (attempt, base) => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    expect(retryDelayMs(attempt, status(500))).toBe(base);
    random.mockReturnValue(1);
    expect(retryDelayMs(attempt, status(500))).toBe(base * 1.5);
  });

  it('stops after the fifth attempt', () => {
    expect(retryDelayMs(5, status(500))).toBeNull();
  });

  it('retries only temporary failures', () => {
    for (const code of [408, 429, 500, 503, 599]) {
      expect(retryDelayMs(1, status(code))).not.toBeNull();
    }
    for (const code of [301, 400, 401, 404, 410, 422]) {
      expect(retryDelayMs(1, status(code))).toBeNull();
    }
    for (const errorCode of ['timeout', 'dns', 'connection'] as const) {
      expect(retryDelayMs(1, { ...timing, errorCode })).not.toBeNull();
    }
    expect(retryDelayMs(1, { ...timing, errorCode: 'blocked_ip' })).toBeNull();
  });

  it('waits as long as the receiver asks, up to an hour', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const inTwoMinutes = new Date(Date.now() + 120_000).toUTCString();
    expect(retryDelayMs(1, status(429, '60'))).toBe(60_000);
    expect(retryDelayMs(1, status(503, inTwoMinutes))).toBeGreaterThan(110_000);
    expect(retryDelayMs(1, status(429, '999999999'))).toBe(3_600_000);
    // Never sooner than our own schedule.
    for (const value of ['1', '-5', 'soon', 'Mon, 01 Jan 2001 00:00:00 GMT']) {
      expect(retryDelayMs(1, status(429, value))).toBe(5_000);
    }
  });
});
