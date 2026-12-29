import test from 'node:test'; import assert from 'node:assert/strict';
import { costsFor, moveCosts } from '../site/lib/costs.js';
const old = { region: 'AU', feePct: 13.25, feeFixed: 0.4, shopPct: 2.9, shopFixed: 0.3, post: 1.5 };
const pick = s => Object.fromEntries(Object.keys(costsFor('AU')).map(k => [k, s[k]]));
test('old saved data in Australia moves off the US costs', () => assert.deepEqual(pick(moveCosts(old)), costsFor('AU')));
test('a cost the person changed is kept, including 0', () => { const s = moveCosts({ ...old, feePct: 0, post: 2.2 }); assert.deepEqual([s.feePct, s.post, s.shopPct], [0, 2.2, 1.7]); assert.equal(moveCosts(s).feePct, 0); });
test('changing back to a US number in Australia sticks', () => { const s = { ...moveCosts(old), feePct: 13.25 }; assert.equal(moveCosts(s).feePct, 13.25); });
test('other countries keep the costs they had, and changing country swaps them', () => { assert.deepEqual(pick(moveCosts({ ...old, region: 'UK' })), pick(old)); assert.deepEqual(pick(moveCosts(moveCosts(old), 'US')), pick(old)); });
