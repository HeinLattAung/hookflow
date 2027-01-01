// Builds the public page for Vercel. That page is finished at build time, so it
// cannot have a new nonce for each visit. Instead a header lists the hashes of
// its inline scripts, and the browser refuses all others.
//
// Next.js reads the headers before it writes the pages, so this builds twice:
// once to learn the hashes, once with them. Changing the pages after the build
// does not work, because Vercel takes them as the last step of `next build`.
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { globSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const app = resolve(import.meta.dirname, '..');
// In `app`, or in `route-cache` when Vercel takes part in the build.
const pages = resolve(app, '.next/server');
// It is written into the scripts, so both builds need the same one.
const BUILD_ID = randomUUID();

function build(hashes: string): string {
  execFileSync('next', ['build'], {
    cwd: app,
    stdio: 'inherit',
    env: {
      ...process.env,
      NEXT_PUBLIC_SHOWCASE: 'true',
      BUILD_ID,
      SCRIPT_HASHES: hashes,
    },
  });
  const found = new Set<string>();
  for (const name of globSync('**/*.html', { cwd: pages })) {
    const html = readFileSync(resolve(pages, name), 'utf8');
    for (const [, code] of html.matchAll(
      /<script(?![^>]*\ssrc=)[^>]*>([^]*?)<\/script>/g,
    )) {
      const hash = createHash('sha256').update(code!).digest('base64');
      found.add(`'sha256-${hash}'`);
    }
  }
  return [...found].sort().join(' ');
}

const hashes = build('');
if (!hashes) throw new Error('Found no inline scripts, so something changed');
if (build(hashes) !== hashes) {
  throw new Error('The second build wrote other scripts than the first');
}
console.log(`${hashes.split(' ').length} inline scripts allowed`);
