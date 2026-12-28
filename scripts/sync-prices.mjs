// Builds site/data/cards-en.json and cards-ja.json from tcgcsv.com (TCGplayer prices).
// TCGCSV asks for one sync a day, a named User-Agent and ~100 ms between requests.
import { mkdir, writeFile, readFile } from 'node:fs/promises';
const UA = { 'User-Agent': 'card-counter/1.0.0' };
const ROOT = 'https://tcgcsv.com';
const OUT = new URL('../site/data/', import.meta.url);
const LIVE = process.env.LIVE_DATA_URL; // reuse the published copy when prices haven't changed
const CATS = { en: 3, ja: 85 };
const sleep = ms => new Promise(r => setTimeout(r, ms));

let slot = 0;
async function get(url, tries = 4) {
  for (let i = 0; ; i++) {
    const now = Date.now(); slot = Math.max(now, slot + 100); await sleep(slot - now);
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
      if (r.ok) return r;
      if (r.status === 404) return null;
      throw new Error(`${r.status} ${url}`);
    } catch (e) { if (i >= tries - 1) throw e; await sleep(2000 * 2 ** i); }
  }
}
const json = async url => { const r = await get(url); return r ? (await r.json()).results : []; };
async function pool(items, n, fn) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

await mkdir(OUT, { recursive: true });
if (process.argv.includes('--keep')) { // the price source is down: carry the published prices forward
  for (const f of ['cards-en.json', 'cards-ja.json', 'meta.json']) { const r = await fetch(new URL(f, LIVE)); if (!r.ok) throw new Error(`No published ${f} to keep`); await writeFile(new URL(f, OUT), await r.text()); }
  console.log('Kept the published prices'); process.exit(0);
}
const updated = (await (await get(`${ROOT}/last-updated.txt`)).text()).trim();

async function reuse(base, read) {
  try {
    const meta = JSON.parse(await read('meta.json'));
    if (meta.updated !== updated || meta.format !== 1) return false;
    for (const f of ['cards-en.json', 'cards-ja.json', 'meta.json']) await writeFile(new URL(f, OUT), await read(f));
    console.log(`Prices unchanged since ${updated}, reused ${base}`);
    return true;
  } catch { return false; }
}
const live = LIVE && await reuse('the published copy', async f => {
  const r = await fetch(new URL(f, LIVE), { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw 0; return r.text();
});
if (!live && !await reuse('local copy', f => readFile(new URL(f, OUT), 'utf8'))) {
  const counts = {};
  const round = v => v == null ? null : v >= 20 ? Math.round(v * 10) / 10 : v;
  for (const [lang, cat] of Object.entries(CATS)) {
    const groups = await json(`${ROOT}/tcgplayer/${cat}/groups`);
    const subs = [], sets = [], cards = [];
    const sub = s => { let i = subs.indexOf(s); if (i < 0) i = subs.push(s) - 1; return i; };
    const rar = []; const rarity = s => { if (!s) return -1; let i = rar.indexOf(s); if (i < 0) i = rar.push(s) - 1; return i; };
    const got = await pool(groups, 5, async g => {
      const [p, pr] = await Promise.all([json(`${ROOT}/tcgplayer/${cat}/${g.groupId}/products`), json(`${ROOT}/tcgplayer/${cat}/${g.groupId}/prices`)]);
      return { g, p, pr };
    });
    for (const { g, p, pr } of got) {
      const by = new Map();
      for (const x of pr) {
        const v = x.marketPrice ?? null; if (v == null) continue;
        if (!by.has(x.productId)) by.set(x.productId, []);
        by.get(x.productId).push(sub(x.subTypeName), round(v));
      }
      const si = sets.push([g.name, g.abbreviation || '', (g.publishedOn || '').slice(0, 10)]) - 1;
      for (const c of p) {
        const prices = by.get(c.productId); if (!prices) continue;
        const ext = n => c.extendedData?.find(e => e.name === n)?.value ?? '';
        const num = ext('Number');
        let name = c.name; if (num && name.endsWith(` - ${num}`)) name = name.slice(0, -num.length - 3);
        cards.push([c.productId, name, num, si, rarity(ext('Rarity')), prices]);
      }
    }
    if (cards.length < 1000) throw new Error(`Only ${cards.length} ${lang} cards came back, keeping the old prices`);
    counts[lang] = cards.length;
    await writeFile(new URL(`cards-${lang}.json`, OUT), JSON.stringify({ updated, subs, rar, sets, cards }));
    console.log(lang, groups.length, 'sets', cards.length, 'products');
  }
  let fx = { USD: 1 }, fxDate = null;
  const r = await fetch('https://api.frankfurter.dev/v1/latest?base=USD&symbols=AUD,CAD,GBP,EUR,NZD', { headers: UA });
  if (!r.ok) throw new Error('No exchange rates'); 
  const f = await r.json(); fx = { USD: 1, ...f.rates }; fxDate = f.date;
  await writeFile(new URL('meta.json', OUT), JSON.stringify({ format: 1, updated, fx, fxDate, counts }));
}
