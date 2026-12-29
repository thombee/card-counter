// Tells one person their fixes are live. Maintainer only: needs ~/.config/card-counter/push-key.json.
// node scripts/notify.mjs <file>   the file holds the push address from their feedback, or the whole feedback JSON
import { createPrivateKey, sign } from 'node:crypto'; import { readFile } from 'node:fs/promises'; import { homedir } from 'node:os';
import { pushEndpoint, PUSH_KEY } from '../site/lib/feedback.js';
const raw = (await readFile(process.argv[2], 'utf8')).trim(); let v = raw; try { const j = JSON.parse(raw); v = typeof j === 'string' ? j : j.push ?? j.body?.push; } catch { /* a bare address */ }
const to = pushEndpoint(v); if (!to) { console.log('No usable notification address, so nobody was notified.'); process.exit(2); }
const key = createPrivateKey({ key: JSON.parse(await readFile(`${homedir()}/.config/card-counter/push-key.json`, 'utf8')), format: 'jwk' }), b = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const head = `${b({ typ: 'JWT', alg: 'ES256' })}.${b({ aud: new URL(to).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://thombee.github.io/card-counter/' })}`;
const jwt = `${head}.${sign('sha256', Buffer.from(head), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
const r = await fetch(to, { method: 'POST', headers: { TTL: '259200', Urgency: 'normal', Authorization: `vapid t=${jwt}, k=${PUSH_KEY}` }, signal: AbortSignal.timeout(15000) });
console.log(r.ok ? `Notified (${r.status})` : r.status === 404 || r.status === 410 ? 'They turned notifications off.' : `Not delivered: ${r.status} ${(await r.text()).slice(0, 200)}`); process.exit(r.ok ? 0 : 1);
