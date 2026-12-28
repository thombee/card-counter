// Reads supply prices, keeps a price history, writes site/data/supplies.json and sends sale alerts.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { KINDS, kindOf, packCount, judge, dayNumber, plausible } from '../site/lib/supplies.js';
import { STORES, REGIONS, TOPIC } from '../site/lib/stores.js';
const STATE = new URL('../state/supplies.json', import.meta.url), OUT = new URL('../site/data/supplies.json', import.meta.url);
const HEAD = { 'content-type': 'application/json', 'user-agent': 'card-counter/1.0.0' };
const query = `{shop{paymentSettings{currencyCode}} ${Object.entries(KINDS).map(([k, v]) => `${k}:products(first:20,query:${JSON.stringify(v.search)}){nodes{id title handle featuredImage{url(transform:{maxWidth:160})} variants(first:12){nodes{id title availableForSale price{amount} compareAtPrice{amount}}}}}`).join(' ')}}`;
const state = await readFile(STATE, 'utf8').then(JSON.parse).catch(() => ({ history: {}, sales: {} }));
const today = dayNumber(), first = !Object.keys(state.history).length;

async function read(store, tries = 3) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(`https://${store.host}/api/2026-10/graphql.json`, { method: 'POST', headers: HEAD, body: JSON.stringify({ query }), signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json(); if (!j.data) throw new Error(JSON.stringify(j.errors).slice(0, 160));
      return j.data;
    } catch (e) { if (i >= tries - 1) throw e; await new Promise(r => setTimeout(r, 3000 * (i + 1))); }
  }
}
const items = [], status = [];
await Promise.all([0, 1, 2].map(async lane => {
  for (const s of STORES.filter((_, i) => i % 3 === lane)) {
    try {
      const d = await read(s), seen = new Set(); let n = 0;
      const cur = d.shop.paymentSettings.currencyCode;
      for (const k of Object.keys(KINDS)) for (const p of d[k].nodes) for (const v of p.variants.nodes) {
        const vt = v.title === 'Default Title' ? '' : v.title, vid = v.id.split('/').pop();
        const kind = kindOf(p.title, vt), count = packCount(vt, p.title);
        if (!kind || !count || count < 20 || seen.has(vid)) continue;
        const price = +v.price.amount, was = v.compareAtPrice ? +v.compareAtPrice.amount : null;
        if (!plausible(kind, price / count)) continue;
        seen.add(vid); n++;
        items.push({ id: `${s.host}:${vid}`, kind, title: p.title.trim(), variant: vt, count, price, was, stock: v.availableForSale, cur, store: s.name, region: s.region, img: p.featuredImage?.url || null, url: `https://${s.host}/products/${p.handle}?variant=${vid}` });
      }
      status.push({ store: s.name, region: s.region, ok: true, n });
    } catch (e) { status.push({ store: s.name, region: s.region, ok: false }); console.warn(`${s.name}: ${e.message}`); }
  }
}));
if (!items.length) throw new Error('No store answered, keeping the old supplies page');

const fresh = [];
for (const it of items) {
  if (!(it.price > 0)) continue;
  const h = state.history[it.id] ??= [];
  if (!h.length || h.at(-1)[1] !== it.price) { if (h.length && h.at(-1)[0] === today) h.at(-1)[1] = it.price; else h.push([today, it.price]); }
  if (h.length > 40) h.splice(0, h.length - 40);
  it.unit = it.price / it.count; Object.assign(it, { deal: judge(it.price, it.was, h, today) });
  const on = it.deal.sale && it.stock;
  if (on && state.sales[it.id] !== it.price) { fresh.push(it); state.sales[it.id] = it.price; }
  if (!on) delete state.sales[it.id];
}
// A store that didn't answer keeps its last known items, marked with their age.
const old = await readFile(OUT, 'utf8').then(JSON.parse).catch(() => null) ?? (process.env.LIVE_DATA_URL ? await fetch(new URL('supplies.json', process.env.LIVE_DATA_URL)).then(r => r.ok ? r.json() : null).catch(() => null) : null);
for (const s of status.filter(s => !s.ok)) for (const it of old?.items.filter(i => i.store === s.store) || []) if (today - dayNumber(Date.parse(it.asOf || old.checked)) < 4) items.push({ ...it, asOf: it.asOf || old.checked });

items.sort((a, b) => a.unit - b.unit);
status.sort((a, b) => a.store.localeCompare(b.store));
await mkdir(new URL('../site/data/', import.meta.url), { recursive: true });
await writeFile(OUT, JSON.stringify({ checked: new Date().toISOString(), status, items }));
await writeFile(STATE, JSON.stringify(state, null, 0).replace(/("[^"]+:\d+":)/g, '\n$1') + '\n');
console.log(`${items.length} items, ${status.filter(s => s.ok).length}/${STORES.length} stores, ${fresh.length} new sales`);

if (process.env.SEND_ALERTS === '1' && !first) for (const r of Object.keys(REGIONS)) {
  const list = fresh.filter(i => i.region === r).sort((a, b) => b.deal.off - a.deal.off); if (!list.length) continue;
  const body = list.slice(0, 5).map(i => `${i.deal.off}% off: ${i.title}${i.variant ? ` (${i.variant})` : ''}, ${i.cur} ${i.price.toFixed(2)} at ${i.store}`).join('\n') + (list.length > 5 ? `\n+ ${list.length - 5} more` : '');
  const res = await fetch('https://ntfy.sh/', { method: 'POST', body: JSON.stringify({ topic: TOPIC(r), title: list.length === 1 ? 'Supply sale' : `${list.length} supply sales`, message: body, tags: ['package'], click: list.length === 1 ? list[0].url : process.env.SITE_URL + '#supplies' }) }).catch(e => ({ ok: false, status: e.message }));
  if (!res.ok) console.warn(`Alert for ${r} failed: ${res.status}`);
}
