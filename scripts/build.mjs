// Packs the Marketplace helper into site/card-counter-extension.zip. dist/ also holds it unpacked, for testing.
import { cp, rm, mkdir, readdir } from 'node:fs/promises'; import { execFileSync } from 'node:child_process';
const root = new URL('..', import.meta.url).pathname, out = `${root}dist/card-counter-helper`, zip = `${root}site/card-counter-extension.zip`;
await rm(`${root}dist`, { recursive: true, force: true }); await mkdir(`${out}/lib`, { recursive: true });
await cp(`${root}extension`, out, { recursive: true });
for (const f of ['match.js', 'deal.js', 'listing.js']) await cp(`${root}site/lib/${f}`, `${out}/lib/${f}`);
await rm(zip, { force: true }); execFileSync('zip', ['-qrX', zip, 'card-counter-helper'], { cwd: `${root}dist` });
console.log('Built', (await readdir(out)).join(' '));
