import test from 'node:test'; import assert from 'node:assert/strict';
import { kindOf, packCount, judge, plausible, smallCoin, eachPrice } from '../site/lib/supplies.js';
test('what counts as a supply', () => { for (const [t, k] of [['3" x 4" Clear Regular TOPLOADER® Sleeves (35ct) for Standard Size Cards', 'toploader'], ['75PT 3x4 Premium Toploader', null], ['Exo-Tec Toploading Deck Box 80+', null], ['LPG Essentials Penny Sleeves', 'sleeve'], ['Soft Sleeves for Toploaders', null], ['3x7" Ticket/Currency Easy Glide Soft Sleeves', null], ['Ultra Pro Sleeve Series 4" X 6" Soft Sleeve 100pk', null], ['Palms Off Soft Penny Sleeves 100pc', 'sleeve'], ['Mamoru Penny Sleeve 66mm x 91mm (100 Sleeves)', 'sleeve'], ['Penny Card Game Card Sleeves (67x92mm) - 110 Pack', 'sleeve'], ['Graded Team Bag', null], ['Team Bags - 100pc', 'teambag'], ['Poly-lined Bubble Mailer Bags 150x220mm - 300 PACK', 'mailer'], ['Poly-lined Bubble Mailer Bags 305x400mm - 100 PACK', null], ['4x6 Fan-Fold Thermal Shipping Labels', 'label'], ['4x6 Label Printer', null], ['2" Circle Thermal Labels', null]]) assert.equal(kindOf(t), k, t); });
test('pack sizes', () => { for (const [a, n] of [[['12 Stacks (6000 Labels)'], 6000], [['(PK 25)'], 25], [['Carton (100 x 100pc)'], 10000], [['1,000 Sleeves'], 1000], [['', 'Bubble Mailer / 500 units'], 500], [['Penny Sleeves'], null]]) assert.equal(packCount(...a), n, a[0]); assert.ok(!plausible('mailer', 0.018)); });
test('a sale needs a lower price than usual', () => {
  assert.equal(judge(20, 30, [[100, 20]], 100).why, 'store');
  assert.equal(judge(20, 30, [[100, 20]], 120).sale, false, 'a permanent “was” price is not a sale');
  assert.deepEqual([judge(20, null, [[90, 30], [100, 20]], 100).sale, judge(20, null, [[90, 30], [100, 20]], 100).off], [true, 33]);
  assert.equal(judge(29, null, [[90, 30], [100, 29]], 100).sale, false);
  assert.equal(judge(20, null, [[99, 30], [100, 20]], 100).why, 'history');
});
test('the price of one follows the store’s currency', () => {
  assert.equal(smallCoin('GBP').name, 'pence'); for (const c of ['AUD', 'USD', 'CAD']) assert.equal(smallCoin(c).name, 'cents');
  for (const [n, cur, s] of [[0.19, 'GBP', '19p'], [0.016, 'GBP', '1.6p'], [1.38, 'GBP', '£1.38'], [0.08, 'AUD', '8c'], [1.49, 'USD', '$1.49']]) assert.equal(eachPrice(n, cur), s);
});
