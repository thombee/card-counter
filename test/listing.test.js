import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { CardIndex } from '../site/lib/match.js'; import { evaluate } from '../site/lib/listing.js'; import { DEFAULTS } from '../site/lib/deal.js';
const ix = new CardIndex({ data: JSON.parse(fs.readFileSync(new URL('./fixtures/cards.json', import.meta.url))), lang: 'en' }), ev = (title, price) => evaluate({ title, price }, ix, DEFAULTS, { USD: 1 });
test('photo labels', () => { assert.equal(ev('Charizard ex 199/165 NM', 210).tone, 'good'); assert.equal(ev('Charizard ex 199/165 NM', 300).tone, 'ok'); assert.equal(ev('Charizard ex 199/165 NM', 400).tone, 'over'); assert.match(ev('Charizard ex 151', 20).label, /Could be/); assert.equal(ev('Couch', 20), null); });
test('a placeholder price is never called a good deal', () => { for (const p of [0, 1, 1234]) assert.equal(ev('Charizard ex 199/165 NM', p).tone, 'plain', p); });
