// Runs after `next build` for the public page on Vercel. That page is finished
// at build time, so it cannot have a new nonce for each visit. Instead it lists
// the hashes of its own inline scripts, and the browser refuses all others.
import { createHash } from 'node:crypto';
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const pages = resolve(import.meta.dirname, '../.next/server/app');
/** Has to come before the scripts, but the browser wants the charset first. */
const CHARSET = '<meta charSet="utf-8"/>';

for (const name of globSync('**/*.html', { cwd: pages })) {
  const file = resolve(pages, name);
  const html = readFileSync(file, 'utf8');
  const start = html.indexOf(CHARSET);
  if (start < 0 || html.includes('http-equiv')) {
    throw new Error(`${name} does not look as expected`);
  }
  const hashes = new Set(
    [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([^]*?)<\/script>/g)].map(
      ([, code]) =>
        `'sha256-${createHash('sha256').update(code!).digest('base64')}'`,
    ),
  );
  const rule = `<meta http-equiv="Content-Security-Policy" content="script-src 'self' ${[...hashes].join(' ')}"/>`;
  const end = start + CHARSET.length;
  writeFileSync(file, html.slice(0, end) + rule + html.slice(end));
  console.log(`${name}: ${hashes.size} scripts allowed`);
}
