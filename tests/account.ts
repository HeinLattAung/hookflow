import { randomUUID } from 'node:crypto';
import { API_URL } from './stack.ts';

/** Calls the API as a signed-in user. */
export async function call<T>(
  method: string,
  path: string,
  token?: string,
  body?: object,
): Promise<T> {
  const response = await fetch(API_URL + path, {
    method,
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${path}: ${text}`);
  return (text ? JSON.parse(text) : undefined) as T;
}

export async function register(name = 'Test Person') {
  const id = randomUUID();
  const credentials = { email: `${id}@example.com`, password: `test-${id}` };
  const { accessToken: token } = await call<{ accessToken: string }>(
    'POST',
    '/v1/auth/register',
    undefined,
    { ...credentials, name },
  );
  return { ...credentials, token };
}

export async function createOrganization(token: string): Promise<string> {
  const { id } = await call<{ id: string }>(
    'POST',
    '/v1/organizations',
    token,
    { name: 'Test shop', slug: randomUUID() },
  );
  return id;
}

/** A project with an API key and one endpoint for all events. */
export async function createProject(
  token: string,
  organizationId: string,
  endpointUrl: string,
) {
  const { id: projectId } = await call<{ id: string }>(
    'POST',
    `/v1/organizations/${organizationId}/projects`,
    token,
    { name: 'Orders', slug: randomUUID() },
  );
  const path = `/v1/projects/${projectId}`;
  const [{ key }, { secret }] = await Promise.all([
    call<{ key: string }>('POST', `${path}/api-keys`, token, { name: 'Test' }),
    call<{ secret: string }>('POST', `${path}/endpoints`, token, {
      url: endpointUrl,
      subscribedEvents: ['*'],
    }),
  ]);
  return { projectId, key, secret };
}
