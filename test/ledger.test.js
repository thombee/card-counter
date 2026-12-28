import test from 'node:test'; import assert from 'node:assert/strict';
import { readExport, applyImport, totals, matchStock, linkSale, unlinkSale, buyDeal, isoDate, slashDates } from '../site/lib/ledger.js';
import { parseCSV, toCSV } from '../site/lib/csv.js';
import { DEFAULTS } from '../site/lib/deal.js';
const db = () => ({ settings: { ...DEFAULTS, start: 2000 }, deals: [], stock: [], sales: [], expenses: [] });
const EBAY = `﻿"Transaction report",,
"Seller","someone",

"Transaction creation date","Type","Order number","Legacy order ID","Buyer username","Net amount","Payout currency","Item ID","Transaction ID","Item title","Custom label","Quantity","Item subtotal","Shipping and handling","eBay collected tax","Final Value Fee - fixed","Final Value Fee - variable","International fee","Gross transaction amount","Reference ID","Description"
"5 Dec 2026","Order","11-1","x","bob","258.30","USD","1","T1","Charizard ex 199/165 Pokemon 151 NM","","1","290","5","3","-0.4","-36.3","--","295","--","--"
"6 Dec 2026","Order","11-2","x","amy","26.10","USD","--","--","--","--","--","--","--","--","--","--","--","30","--","--"
"6 Dec 2026","Order","11-2","x","amy","--","USD","2","T2","Pikachu 58/102 Base Set","","1","10","2","--","-0.2","-1.1","--","12","--","--"
"6 Dec 2026","Order","11-2","x","amy","--","USD","3","T3","Mew ex 205/165","","2","18","0","--","-0.2","-2.4","--","18","--","--"
"6 Dec 2026","Shipping label","11-1","--","--","-5.25","USD","--","--","--","--","--","--","--","--","--","--","--","-5.25","L1","--"
"8 Dec 2026","Refund","11-2","x","amy","-10","USD","2","--","Pikachu 58/102 Base Set","--","--","--","--","--","--","--","--","-10","R1","--"
"9 Dec 2026","Payout","--","--","--","-200","USD","--","--","--","--","--","--","--","--","--","--","--","-200","P1","--"`;
const SHOP = `Name,Email,Financial Status,Paid at,Currency,Subtotal,Shipping,Taxes,Total,Discount Code,Discount Amount,Created at,Lineitem quantity,Lineitem name,Lineitem price,Lineitem sku,Refunded Amount,Cancelled at
#1001,a@b.c,paid,2026-12-05 10:11:12 +1100,AUD,90.00,10.00,0,100.00,TEN,10.00,2026-12-05 10:11:12 +1100,1,"Umbreon VMAX, 215/203",60.00,UMB,0.00,
#1001,a@b.c,,,,,,,,,,2026-12-05 10:11:12 +1100,2,Potion,20.00,,,
#1002,a@b.c,pending,,AUD,50,0,0,50,,0,2026-12-06 10:00:00 +1100,1,Mew,50,,0,
#1003,a@b.c,partially_refunded,2026-12-07 10:11:12 +1100,AUD,30,0,0,30,,0,2026-12-07 10:11:12 +1100,1,Mew ex,30,,5.00,`;
test('eBay transaction report', () => { const r = readExport(EBAY); assert.equal(r.source, 'ebay-transactions'); assert.equal(r.currency, 'USD'); assert.equal(r.sales.length, 3); const c = r.sales[0]; assert.equal(c.date, '2026-12-05'); assert.equal(c.price, 290); assert.equal(c.ship, 5); assert.ok(Math.abs(c.fees - 36.7) < 1e-9); assert.deepEqual(r.expenses.map(e => [e.kind, e.amount]), [['post', 5.25], ['refund', 10]]); });
test('Shopify orders, with discounts shared and unpaid orders left out', () => { const r = readExport(SHOP); assert.equal(r.source, 'shopify'); assert.equal(r.sales.length, 3); const [u, p] = r.sales; assert.ok(Math.abs(u.price + u.ship + p.price + p.ship - 100) < 1e-9); assert.ok(Math.abs(u.fees + p.fees - 3.2) < 1e-9); assert.equal(r.expenses[0].amount, 5); assert.match(r.notes.join(), /1 unpaid/); });
test('SortSwift inventory', () => { const r = readExport('Product Name,Set,Collector Number,Condition,Printing Type,Quantity,Cost,Price,skuId\nCharizard ex,151,199/165,Near Mint,Holofoil,1,220,300,77\nPotion,Base,94/102,NM,Normal,4,,1,78\nGone,Base,1/102,NM,Normal,0,5,1,79'); assert.equal(r.source, 'stock'); assert.equal(r.stock.length, 2); assert.equal(r.stock[0].name, 'Charizard ex 199/165'); assert.equal(r.stock[1].cost, null); assert.match(r.notes[0], /no cost/); });
test('unknown files say so', () => { assert.ok(readExport('a,b\n1,2').problem); assert.ok(readExport('').problem); });
test('profit adds up, and importing twice changes nothing', () => {
  const d = db(); d.stock.push({ id: 's1', name: 'Charizard ex 199/165', set: '151', qty: 1, cost: 220 }, { id: 's2', name: 'Pikachu 58/102', set: 'Base Set', qty: 3, cost: 2 });
  const r = applyImport(d, readExport(EBAY)); assert.deepEqual([r.sales, r.linked, r.expenses], [3, 2, 2]); const t = totals(d);
  assert.equal(t.revenue, 325); assert.equal(t.cost, 222); assert.ok(Math.abs(t.fees - 40.6) < 1e-9); assert.equal(t.post, 5.25); assert.equal(t.refunds, 10); assert.ok(Math.abs(t.net - (325 - 222 - 40.6 - 5.25 - 10)) < 1e-9); assert.equal(t.noCost, 1); assert.equal(t.tiedUp, 4); assert.ok(Math.abs(t.canSpend - (2000 + t.net - 4)) < 1e-9);
  const again = applyImport(d, readExport(EBAY)); assert.equal(again.sales, 0); assert.equal(again.dupes, 5); assert.equal(totals(d).net, t.net); });
test('the reel’s example: $1,240 revenue is $415 profit', () => { const d = db(); d.sales.push({ id: 1, date: '2026-12-01', source: 'eBay', qty: 17, price: 930, fees: 110, cost: 470 }, { id: 2, date: '2026-12-02', source: 'Shopify', qty: 6, price: 310, fees: 30, cost: 150 }); d.expenses.push({ kind: 'supplies', date: '2026-12-03', amount: 65 }); const t = totals(d); assert.equal(t.revenue, 1240); assert.equal(t.net, 415); assert.equal(totals(d, { from: '2026-12-02' }).revenue, 310); });
test('linking a sale moves stock and undoing puts it back', () => { const st = [{ id: 'a', name: 'Mew ex 205/165', set: '151', qty: 2, cost: 15 }], s = { name: 'Mew ex 205/165 151 NM', qty: 1 }; assert.ok(linkSale(s, matchStock(s, st))); assert.equal(st[0].qty, 1); assert.equal(s.cost, 15); unlinkSale(s, st); assert.equal(st[0].qty, 2); assert.equal(s.cost, null); });
test('a different print is not matched', () => { assert.equal(matchStock({ name: 'Charizard ex 6/165', qty: 1 }, [{ id: 'a', name: 'Charizard ex 199/165', qty: 1, cost: 220 }]), null); assert.equal(matchStock({ name: 'Pikachu', qty: 1 }, [{ id: 'a', name: 'Pikachu ex 238/191', qty: 1, cost: 90 }]), null); });
test('buying a deal splits the cost by value', () => { const d = db(), deal = { id: 'd', bulk: 100, lines: [{ qty: 1, condition: 'NM' }, { qty: 2, condition: 'NM' }] }; buyDeal(d, deal, 150, [150, 48], [{ name: 'A' }, { name: 'B' }], '2026-12-01'); assert.equal(d.stock.length, 3); assert.ok(Math.abs(d.stock.reduce((a, s) => a + s.qty * s.cost, 0) - 150) < 1e-9); assert.ok(Math.abs(d.stock[0].cost - 112.5) < 1e-9); });
test('dates', () => { assert.equal(isoDate('Dec 5, 2026'), '2026-12-05'); assert.equal(isoDate('5-Dec-26'), '2026-12-05'); assert.deepEqual(slashDates(['03/04/2026', '25/04/2026'], false), ['2026-04-03', '2026-04-25']); assert.deepEqual(slashDates(['03/04/2026'], false), ['2026-03-04']); });
test('csv round trip and spreadsheet-safe cells', () => { assert.deepEqual(parseCSV(toCSV([['a,b', 'c"d'], ['x\ny', '1']])), [['a,b', 'c"d'], ['x\ny', '1']]); assert.equal(toCSV([['=1+1']]), "'=1+1"); });
