import {
  call,
  createOrganization,
  createProject,
  register,
} from '../account.ts';
import { addHistory } from '../demo/history.ts';
import { startStack } from '../stack.ts';

/** What the tests get: an account whose project has a day of deliveries. */
export interface Sample {
  user: { email: string; password: string; token: string };
  projectId: string;
  key: string;
}

export default async function setup() {
  const { prisma, stop } = await startStack({ dashboard: true });
  try {
    const user = await register();
    const organizationId = await createOrganization(user.token);
    // Nothing is sent, so nobody has to listen there.
    const { projectId, key } = await createProject(
      user.token,
      organizationId,
      'http://localhost:9/warehouse',
    );
    const path = `/v1/projects/${projectId}/endpoints`;
    await call('POST', path, user.token, {
      url: 'http://localhost:9/email',
      subscribedEvents: ['order.paid'],
    });
    const endpoints = await call<{ id: string }[]>('GET', path, user.token);
    await addHistory(
      prisma,
      projectId,
      endpoints.map(({ id }) => id),
    );
    // PostgreSQL does this by itself about a minute after so many new rows. Until
    // then it guesses, and analytics take ten times as long.
    await prisma.$executeRaw`ANALYZE`;
    const sample: Sample = { user, projectId, key };
    process.env.SPEED_SAMPLE = JSON.stringify(sample);
  } catch (error) {
    await stop();
    throw error;
  }
  return stop;
}
