// Adds a demo account with one day of invented history to the local app.
// Needs pnpm dev. Run it with: pnpm demo:seed
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createPrismaClient } from '@hookflow/database';
import { addHistory } from './history.ts';

// Not a secret: this account only ever exists on your own computer.
const DEMO = { email: 'demo@example.com', password: 'hookflow-demo' };

const envFile = resolve(import.meta.dirname, '../../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);
const databaseUrl = process.env.DATABASE_URL ?? '';
const isLocal =
  URL.canParse(databaseUrl) &&
  ['localhost', '127.0.0.1'].includes(new URL(databaseUrl).hostname);
if (!isLocal || process.env.NODE_ENV === 'production') {
  throw new Error('The demo account has a public password: local use only');
}
const API = `http://localhost:${process.env.API_PORT ?? 4000}`;

let token = '';
const post = async <T>(path: string, body: object): Promise<T> => {
  const response = await fetch(API + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`${path}: ${response.status} ${await response.text()}`);
  }
  return (await response.json()) as T;
};

const prisma = createPrismaClient(databaseUrl);
try {
  if (await prisma.user.findFirst({ where: { email: DEMO.email } })) {
    console.log('The demo account exists already.');
  } else {
    ({ accessToken: token } = await post<{ accessToken: string }>(
      '/v1/auth/register',
      { ...DEMO, name: 'Demo' },
    ));
    const organization = await post<{ id: string }>('/v1/organizations', {
      name: 'Demo shop',
      slug: 'demo-shop',
    });
    const project = await post<{ id: string }>(
      `/v1/organizations/${organization.id}/projects`,
      { name: 'Orders', slug: 'orders' },
    );
    const endpointIds = [];
    for (const name of ['warehouse', 'email']) {
      const { id } = await post<{ id: string }>(
        `/v1/projects/${project.id}/endpoints`,
        // Nothing listens there, so new events to it will fail.
        { url: `http://localhost:4999/${name}`, subscribedEvents: ['*'] },
      );
      endpointIds.push(id);
    }
    await addHistory(prisma, project.id, endpointIds);
    console.log('Created the demo account.');
  }
  console.log('Its email and password are at the top of tests/demo/seed.ts');
} finally {
  await prisma.$disconnect();
}
