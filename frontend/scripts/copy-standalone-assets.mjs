import { cp, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const standalone = '.next/standalone';
const staticSource = '.next/static';
const publicSource = 'public';

if (!existsSync(standalone)) {
  throw new Error('Next.js standalone output is missing. Ensure next.config.mjs has output: "standalone".');
}

await mkdir(`${standalone}/.next`, { recursive: true });

if (existsSync(staticSource)) {
  await cp(staticSource, `${standalone}/.next/static`, { recursive: true, force: true });
} else {
  throw new Error('Next.js static assets were not generated at .next/static.');
}

if (existsSync(publicSource)) {
  await cp(publicSource, `${standalone}/public`, { recursive: true, force: true });
}

console.log('Standalone deployment assets copied: public/ and .next/static/.');
