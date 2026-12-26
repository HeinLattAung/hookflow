import { startStack } from '../stack.ts';

/** Playwright calls the returned function after the last test. */
export default async function setup() {
  const { stop } = await startStack({ dashboard: true });
  return stop;
}
