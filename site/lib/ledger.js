// Stock, sales and profit. Every number on the Profit page comes from here.
import { parseCSV } from './csv.js';
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const num = v => { const s = String(v ?? '').trim(); if (!s || /^(--|n\/a|-)$/i.test(s)) return 0; const neg = /^\(.*\)$/.test(s) || /^[^\d]*[-−]/.test(s); let t = s.replace(/[^\d.,]/g, ''); if (/,\d{1,2}$/.test(t) && !/\.\d/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else t = t.replace(/,/g, ''); return (neg ? -1 : 1) * (Number(t) || 0); };
const key = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function isoDate(s) {
  s = String(s || '').trim(); let m;
  if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s))) return m[0];
  const M = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
  if ((m = /^(\d{1,2})[ \-/]([a-z]{3})[a-z]*\.?[ \-/,]+(\d{2,4})/i.exec(s)) || (m = /^([a-z]{3})[a-z]*\.?[ \-](\d{1,2}),?[ \-](\d{2,4})/i.exec(s))) {
    const [d, mo] = /^\d/.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]]; const i = M.indexOf(mo.toLowerCase().slice(0, 3)); if (i < 0) return null;
    return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${String(i + 1).padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  return null; // 03/04/2026 is ambiguous, see slashDates
}
/** 03/04/2026: use any date in the file with a day over 12 to settle the order, else the person's region. */
export function slashDates(list, dayFirst) {
  const p = list.map(s => /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(String(s || '').trim()));
  if (p.some(m => m && +m[1] > 12)) dayFirst = true; else if (p.some(m => m && +m[2] > 12)) dayFirst = false;
  return list.map((s, i) => { const m = p[i]; if (!m) return isoDate(s); const [d, mo] = dayFirst ? [m[1], m[2]] : [m[2], m[1]]; return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`; });
}
const COL = {
  sortswift: { name: ['product name', 'card name', 'name', 'title'], set: ['set', 'set name', 'expansion'], number: ['collector number', 'number', 'card number'], qty: ['quantity', 'qty', 'total quantity', 'in stock'], cost: ['cost', 'unit cost', 'cost basis', 'acquisition cost', 'purchase price', 'cost price', 'average cost', 'avg cost', 'cost per item'], condition: ['condition'], printing: ['printing type', 'printing', 'finish'], price: ['price', 'sell price', 'list price', 'market price'], sku: ['skuid', 'sku id', 'sku', 'productid', 'product id'] },
};
const finder = head => { const h = head.map(key); return names => { for (const n of names) { const i = h.indexOf(key(n)); if (i >= 0) return i; } return -1; }; };

/** Reads an export from eBay, Shopify or SortSwift. -> {source, sales, stock, expenses, currency, notes, problem} */
export function readExport(text, { dayFirst = false, shopPct = 2.9, shopFixed = 0.3 } = {}) {
  const rows = parseCSV(text), out = { source: null, sales: [], stock: [], expenses: [], currency: null, notes: [] };
  let hi = -1, src = null;
  for (let i = 0; i < Math.min(rows.length, 40) && !src; i++) {
    const h = rows[i].map(key), has = (...n) => n.every(x => h.includes(x));
    if (has('type', 'net amount') && (has('order number') || has('item title'))) src = 'ebay-transactions';
    else if (has('lineitem name', 'lineitem price')) src = 'shopify';
    else if (has('item title', 'order number') && (has('sold for') || has('total price'))) src = 'ebay-orders';
    else { const f = finder(rows[i]), C = COL.sortswift; if (f(C.name) >= 0 && f(C.qty) >= 0 && (f(C.condition) >= 0 || f(C.set) >= 0 || f(C.cost) >= 0)) src = 'stock'; }
    if (src) hi = i;
  }
  if (!src) return { ...out, problem: rows.length < 2 ? 'That file has no rows in it.' : 'This isn’t a file I recognise. It should be an eBay transaction report, a Shopify orders export or a SortSwift inventory export.' };
  out.source = src;
  const head = rows[hi], body = rows.slice(hi + 1).filter(r => r.length > 1), col = finder(head);
  const at = (r, ...n) => { const i = col(n); return i < 0 ? '' : r[i] ?? ''; };
  const dates = n => slashDates(body.map(r => at(r, ...n)), dayFirst);

  if (src === 'ebay-transactions') {
    const when = dates(['transaction creation date', 'transaction date', 'date']);
    const feeCols = head.map((h, i) => [key(h), i]).filter(([h]) => /final value fee|regulatory operating fee|item not as described|below standard|international fee|deposit processing|payment processing/.test(h)).map(x => x[1]);
    const orders = new Map();
    body.forEach((r, i) => {
      const type = key(at(r, 'type')), order = at(r, 'order number').replace(/^--$/, ''), net = num(at(r, 'net amount')), title = at(r, 'item title').replace(/^--$/, ''), date = when[i];
      out.currency ??= at(r, 'payout currency').replace(/^--$/, '') || null;
      if (type === 'order') { if (!orders.has(order)) orders.set(order, []); orders.get(order).push({ r, date, title, net }); }
      else if (/postage label|shipping label/.test(type)) out.expenses.push({ ref: `ebay:label:${at(r, 'reference id', 'transaction id') || order + net + date}`, date, kind: 'post', amount: -net, note: 'eBay label', order });
      else if (/refund|claim|payment dispute/.test(type)) out.expenses.push({ ref: `ebay:refund:${order}:${at(r, 'reference id', 'transaction id') || net}`, date, kind: 'refund', amount: -net, note: title || `Order ${order}`, order });
      else if (/other fee|charity|subscription|^fee/.test(type)) out.expenses.push({ ref: `ebay:fee:${at(r, 'reference id', 'transaction id') || date + net}`, date, kind: 'fee', amount: -net, note: at(r, 'description').replace(/^--$/, '') || 'eBay fee' });
    });
    for (const [order, list] of orders) {
      const items = list.filter(x => x.title), sum = list.find(x => !x.title);
      const total = l => l.reduce((a, x) => a + num(at(x.r, 'item subtotal')), 0) || 1;
      const feeOf = r => feeCols.reduce((a, i) => a + Math.abs(num(r[i])), 0);
      const itemFees = items.reduce((a, x) => a + feeOf(x.r), 0), itemShip = items.reduce((a, x) => a + num(at(x.r, 'shipping and handling', 'postage and packaging', 'postage and handling')), 0);
      for (const [n, x] of items.entries()) {
        const share = num(at(x.r, 'item subtotal')) / total(items);
        const ship = num(at(x.r, 'shipping and handling', 'postage and packaging', 'postage and handling')) || (sum && !itemShip ? num(at(sum.r, 'shipping and handling', 'postage and packaging', 'postage and handling')) * share : 0);
        const fees = feeOf(x.r) || (sum && !itemFees ? feeOf(sum.r) * share : 0);
        out.sales.push({ ref: `ebay:${order}:${at(x.r, 'transaction id').replace(/^--$/, '') || at(x.r, 'item id') + ':' + n}`, order, source: 'eBay', date: x.date, name: x.title, sku: at(x.r, 'custom label'), qty: num(at(x.r, 'quantity')) || 1, price: num(at(x.r, 'item subtotal')), ship, fees });
      }
    }
  } else if (src === 'ebay-orders') {
    const when = dates(['sale date', 'paid on date', 'order date']);
    body.forEach((r, i) => { const name = at(r, 'item title'), order = at(r, 'order number'); if (!name || !order) return; const qty = num(at(r, 'quantity')) || 1;
      out.sales.push({ ref: `ebay:${order}:${at(r, 'transaction id') || at(r, 'item number') + ':0'}`, order, source: 'eBay', date: when[i], name, sku: at(r, 'custom label', 'custom label sku'), qty, price: num(at(r, 'sold for')) * qty || num(at(r, 'total price')), ship: num(at(r, 'shipping and handling', 'postage and packaging', 'postage and handling')), fees: null }); });
    out.notes.push('This eBay file leaves out fees, so they are estimated from your settings. The transaction report has the exact ones.');
  } else if (src === 'shopify') {
    const when = dates(['paid at', 'created at']), created = dates(['created at']); let o = null; const groups = new Map();
    body.forEach((r, i) => {
      const id = at(r, 'name'); if (!id) return;
      if (!groups.has(id)) { groups.set(id, o = { id, date: when[i] || created[i], status: key(at(r, 'financial status')), ship: num(at(r, 'shipping')), disc: num(at(r, 'discount amount')), total: num(at(r, 'total')), refund: num(at(r, 'refunded amount')), cancelled: !!at(r, 'cancelled at'), items: [] }); out.currency ??= at(r, 'currency') || null; }
      const name = at(r, 'lineitem name'); if (name) groups.get(id).items.push({ name, sku: at(r, 'lineitem sku'), qty: num(at(r, 'lineitem quantity')) || 1, price: num(at(r, 'lineitem price')), lineDisc: num(at(r, 'lineitem discount')) });
    });
    let skipped = 0;
    for (const g of groups.values()) {
      if (/pending|voided|expired|authorized|unpaid/.test(g.status) || g.cancelled && !/paid|refunded/.test(g.status)) { skipped++; continue; }
      const gross = g.items.reduce((a, x) => a + x.price * x.qty, 0) || 1;
      g.items.forEach((x, n) => { const share = x.price * x.qty / gross; out.sales.push({ ref: `shopify:${g.id}:${n}`, order: g.id, source: 'Shopify', date: g.date, name: x.name, sku: x.sku, qty: x.qty, price: x.price * x.qty - g.disc * share, ship: g.ship * share, fees: (g.total * shopPct / 100 + shopFixed) * share, feesEstimated: true }); });
      if (g.refund) out.expenses.push({ ref: `shopify:refund:${g.id}`, date: g.date, kind: 'refund', amount: g.refund, note: `Order ${g.id}`, order: g.id });
    }
    if (out.sales.length) out.notes.push('Shopify’s file leaves out payment fees, so they are estimated from your settings.');
    if (skipped) out.notes.push(`${skipped} unpaid or cancelled ${skipped === 1 ? 'order was' : 'orders were'} left out.`);
  } else {
    const C = COL.sortswift; let noCost = 0;
    for (const r of body) {
      const name = at(r, ...C.name), qty = num(at(r, ...C.qty)); if (!name || qty <= 0) continue;
      const cost = at(r, ...C.cost); if (!String(cost).trim()) noCost++;
      const set = at(r, ...C.set), no = at(r, ...C.number);
      out.stock.push({ name: [name, no && !name.includes(no) ? no : ''].filter(Boolean).join(' '), set, condition: at(r, ...C.condition), printing: at(r, ...C.printing), qty, cost: String(cost).trim() ? num(cost) : null, sku: at(r, ...C.sku), source: 'SortSwift' });
    }
    if (noCost) out.notes.push(`${noCost} ${noCost === 1 ? 'card has' : 'cards have'} no cost in the file. Add what you paid so your profit is right.`);
  }
  if (!out.sales.length && !out.stock.length && !out.expenses.length) out.problem = 'I recognised the file, but there were no sales or cards in it.';
  return out;
}

const toks = s => new Set(key(s).split(' ').filter(t => t.length > 1 && !/^(pokemon|card|cards|tcg|the|near|mint|nm|lp|holo|rare|english|and)$/.test(t)));
/** Best stock item for a sale: SKU first, then a name that clearly fits one item. */
export function matchStock(sale, stock) {
  const open = stock.filter(s => s.qty > 0);
  if (sale.sku) { const k = open.find(s => s.sku && s.sku === sale.sku); if (k) return k; }
  const want = toks(sale.name), num = /(\d+)\s*\/\s*(\d+)/.exec(sale.name), norm = m => `${+m[1]}/${+m[2]}`;
  const scored = open.map(s => {
    const have = toks(s.name); if (!have.size) return [0, s];
    const n = /(\d+)\s*\/\s*(\d+)/.exec(s.name); if (num && n && norm(num) !== norm(n)) return [0, s];
    const words = [...have].filter(t => !/^\d+$/.test(t)); const hit = words.filter(t => want.has(t)).length;
    if (!words.length || hit < words.length) return [0, s];
    return [hit + (num && n ? 5 : 0) + [...toks(s.set)].filter(t => want.has(t)).length * 0.5, s];
  }).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]);
  if (!scored.length || (scored.length > 1 && scored[0][0] === scored[1][0] && scored[0][1].cost !== scored[1][1].cost)) return null;
  return scored[0][0] >= 5 || scored[0][0] >= 1.5 ? scored[0][1] : null;
}
export function linkSale(sale, item) { // moves cards out of stock and fixes their cost
  if (!item || item.cost == null) return false;
  const n = Math.min(sale.qty, item.qty); if (n < sale.qty) return false;
  item.qty -= n; sale.stockId = item.id; sale.cost = item.cost * n; return true;
}
export function unlinkSale(sale, stock) {
  const it = stock.find(s => s.id === sale.stockId); if (it) it.qty += sale.qty;
  delete sale.stockId; sale.cost = null;
}
export function applyImport(db, r, rate = 1) {
  const known = new Set([...db.sales, ...db.expenses].map(x => x.ref)), res = { sales: 0, linked: 0, stock: 0, expenses: 0, dupes: 0 };
  if (r.source === 'stock') { // a fresh inventory export replaces the last one
    db.stock = db.stock.filter(s => s.source !== 'SortSwift');
    for (const s of r.stock) { db.stock.push({ ...s, cost: s.cost == null ? null : s.cost * rate, id: uid(), bought: null }); res.stock += s.qty; }
  }
  for (const s of r.sales) {
    if (known.has(s.ref)) { res.dupes++; continue; }
    const sale = { ...s, id: uid(), price: s.price * rate, ship: s.ship * rate, fees: s.fees == null ? null : s.fees * rate, post: null, cost: null };
    if (sale.fees == null) { sale.fees = (sale.price + sale.ship) * db.settings.feePct / 100 + db.settings.feeFixed; sale.feesEstimated = true; }
    if (linkSale(sale, matchStock(sale, db.stock))) res.linked++;
    db.sales.push(sale); res.sales++;
  }
  for (const e of r.expenses) { if (known.has(e.ref)) { res.dupes++; continue; } db.expenses.push({ ...e, id: uid(), amount: e.amount * rate }); res.expenses++; }
  return res;
}

export function totals(db, { from = null, to = null } = {}) {
  const inside = d => (!from || (d && d >= from)) && (!to || (d && d <= to));
  const sum = (l, f) => l.reduce((a, x) => a + (f(x) || 0), 0);
  const calc = (sales, exp) => {
    const t = { revenue: sum(sales, s => s.price + (s.ship || 0)), cost: sum(sales, s => s.cost), fees: sum(sales, s => s.fees) + sum(exp.filter(e => e.kind === 'fee'), e => e.amount), post: sum(sales, s => s.post) + sum(exp.filter(e => e.kind === 'post'), e => e.amount), supplies: sum(exp.filter(e => e.kind === 'supplies'), e => e.amount), refunds: sum(exp.filter(e => e.kind === 'refund'), e => e.amount), other: sum(exp.filter(e => !['fee', 'post', 'supplies', 'refund'].includes(e.kind)), e => e.amount), sold: sum(sales, s => s.qty), orders: new Set(sales.map(s => s.order || s.id)).size, noCost: sales.filter(s => s.cost == null).length, estimated: sales.filter(s => s.feesEstimated).length };
    t.net = t.revenue - t.cost - t.fees - t.post - t.supplies - t.refunds - t.other; return t;
  };
  const sales = db.sales.filter(s => inside(s.date)), t = calc(sales, db.expenses.filter(e => inside(e.date)));
  t.channels = {}; for (const s of sales) { const c = t.channels[s.source || 'Other'] ??= { revenue: 0, qty: 0 }; c.revenue += s.price + (s.ship || 0); c.qty += s.qty; }
  t.tiedUp = sum(db.stock, s => s.qty * (s.cost || 0)); t.inStock = sum(db.stock, s => s.qty); t.stockNoCost = db.stock.filter(s => s.qty > 0 && s.cost == null).length;
  // Money you started with, plus all profit so far, minus what is still sitting in cards.
  const all = calc(db.sales, db.expenses);
  t.canSpend = db.settings.start == null ? null : db.settings.start + all.net - t.tiedUp - (db.settings.reserve || 0);
  t.allNet = all.net; t.allNoCost = all.noCost;
  return t;
}
/** Splits what was paid across the cards by what each is worth. */
export function buyDeal(db, deal, paid, values, names, date) {
  const total = values.reduce((a, v) => a + (v || 0), 0) + deal.bulk * db.settings.bulk; const ids = [];
  const add = (x) => { const id = uid(); db.stock.push({ id, source: 'Deal', dealId: deal.id, bought: date, ...x }); ids.push(id); };
  const units = deal.lines.reduce((a, l) => a + l.qty, 0) + deal.bulk;
  deal.lines.forEach((l, i) => add({ name: names[i].name, set: names[i].set, cardId: l.cardId, condition: l.condition, qty: l.qty, cost: total ? paid * (values[i] || 0) / total / l.qty : paid / units }));
  if (deal.bulk) add({ name: 'Bulk cards', set: '', qty: deal.bulk, cost: total ? paid * deal.bulk * db.settings.bulk / total / deal.bulk : paid / units });
  return ids;
}
