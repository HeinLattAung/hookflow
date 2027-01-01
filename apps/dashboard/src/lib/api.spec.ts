import { beforeEach, describe, expect, it, vi } from 'vitest';

// A small API: tokens are numbered, and only the newest one is valid.
describe('api', () => {
  let api: typeof import('./api');
  let issued: number;
  let valid: string;
  let hasSession: boolean;
  let calls: { path: string; init: RequestInit }[];

  beforeEach(async () => {
    vi.resetModules();
    api = await import('./api');
    issued = 0;
    valid = '';
    hasSession = true;
    calls = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      const path = url.replace(api.API_URL, '');
      calls.push({ path, init });
      await new Promise((resolve) => setTimeout(resolve, 5));
      if (path === '/v1/auth/refresh' || path === '/v1/auth/login') {
        if (!hasSession) return new Response('{}', { status: 401 });
        valid = `token-${++issued}`;
        return Response.json({ accessToken: valid });
      }
      const { Authorization } = init.headers as Record<string, string>;
      if (Authorization !== `Bearer ${valid}`) {
        return new Response('{}', { status: 401 });
      }
      if (path === '/bad') {
        return Response.json(
          { message: ['eventTypes.1: is bad', 'Other'] },
          { status: 400 },
        );
      }
      return path === '/empty'
        ? new Response(null, { status: 204 })
        : Response.json({ ok: true });
    });
  });

  const refreshes = () =>
    calls.filter(({ path }) => path === '/v1/auth/refresh').length;

  it('refreshes once for requests that run together', async () => {
    await Promise.all([api.api('/a'), api.api('/b'), api.api('/c')]);
    expect(refreshes()).toBe(1);
  });

  it('refreshes once when the token expires, then tries again', async () => {
    await api.api('/a');
    valid = 'expired';
    const results = await Promise.all([api.api('/a'), api.api('/b')]);
    expect(results).toEqual([{ ok: true }, { ok: true }]);
    expect(refreshes()).toBe(2);
  });

  it('says when the session has ended', async () => {
    hasSession = false;
    await expect(api.api('/a')).rejects.toBeInstanceOf(api.SignedOutError);
    expect(calls).toHaveLength(1);
  });

  it('sends cookies only to the sign-in routes', async () => {
    await api.signIn('login', {});
    await api.api('/a');
    expect(calls.map(({ init }) => init.credentials)).toEqual([
      'include',
      'omit',
    ]);
  });

  it('explains errors and accepts empty answers', async () => {
    await expect(api.api('/bad')).rejects.toMatchObject({
      status: 400,
      message: 'Event types: is bad. Other',
      fields: { eventTypes: 'Is bad' },
    });
    // A form shows what is about its fields there, and the rest as a whole.
    const wrong = new api.ApiError(400, 'URL: x', { url: 'X' }, true);
    expect(api.fieldError(wrong, 'url')).toBe('X');
    expect(api.otherError(wrong, 'url')).toBeNull();
    expect(api.otherError(wrong, 'name')).toBe(wrong);
    const mixed = new api.ApiError(400, 'URL: x. Other', { url: 'X' });
    expect(api.otherError(mixed, 'url')).toBe(mixed);
    expect(await api.api('/empty')).toBeUndefined();
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('x')));
    await expect(api.api('/a')).rejects.toMatchObject({ status: 0 });
  });
});
