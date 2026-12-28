import { CardIndex } from './lib/match.js';
import { DEFAULTS } from './lib/deal.js';
import { evaluate } from './lib/listing.js';
const SITE = 'https://thombee.github.io/card-counter/';
const store = chrome.storage.local;

const memo = {};
async function data(file) { // one download a day, kept between restarts of this worker
  const cache = await caches.open('prices'), url = `${SITE}data/${file}`, hit = await cache.match(url);
  if (hit && Date.now() - Number(hit.headers.get('x-at')) < 12 * 36e5) return hit.json();
  try {
    const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(`Prices: ${r.status}`);
    const body = await r.text(); await cache.put(url, new Response(body, { headers: { 'x-at': String(Date.now()) } })); return JSON.parse(body);
  } catch (e) { if (hit) return hit.json(); throw e; }
}
const once = (k, fn) => (memo[k] && Date.now() - memo[k].at < 6 * 36e5 ? memo[k].p : (memo[k] = { at: Date.now(), p: fn() }).p.catch(e => { delete memo[k]; throw e; }));
const index = lang => once(lang, async () => new CardIndex({ data: await data(`cards-${lang}.json`), lang }));
const fx = () => once('fx', async () => (await data('meta.json')).fx);
const isJa = t => /\b(japanese|japan|jpn?|jap)\b/i.test(t);
async function settings() {
  const { settings: s } = await store.get('settings'); if (s) return { ...DEFAULTS, ...s, cond: { ...DEFAULTS.cond, ...s.cond } };
  const z = Intl.DateTimeFormat().resolvedOptions().timeZone; const currency = z.startsWith('Australia/') ? 'AUD' : /Auckland/.test(z) ? 'NZD' : z === 'Europe/London' ? 'GBP' : z.startsWith('Europe/') ? 'EUR' : /Toronto|Vancouver|Edmonton|Winnipeg|Halifax/.test(z) ? 'CAD' : 'USD';
  return { ...DEFAULTS, currency };
}
async function price(items) {
  const s = await settings(), rates = await fx(), out = {};
  for (const it of items) out[it.id] = evaluate(it, await index(isJa(it.title) ? 'ja' : 'en'), s, rates);
  return out;
}

/* Keep checking one search: only if turned on, only while its tab is open. */
async function stop(why) {
  await store.remove('watch'); await chrome.alarms.clear('check'); chrome.action.setBadgeText({ text: '' });
  if (why) chrome.notifications.create(`stop-${Date.now()}`, { type: 'basic', iconUrl: 'icons/128.png', title: 'Stopped checking', message: why });
}
const plan = every => chrome.alarms.create('check', { delayInMinutes: every * (0.85 + Math.random() * 0.3) });
chrome.alarms.onAlarm.addListener(async a => {
  if (a.name !== 'check') return; const { watch } = await store.get('watch'); if (!watch) return;
  try { const t = await chrome.tabs.get(watch.tabId); if (!/facebook\.com\/marketplace/.test(t.url || '')) return stop('That tab isn’t on Marketplace any more.'); await store.set({ watch: { ...watch, pending: (watch.pending || 0) + 1 } }); if ((watch.pending || 0) >= 2) return stop('Marketplace stopped showing listings. Open the tab and check you’re still logged in.'); await chrome.tabs.reload(watch.tabId); plan(watch.every); }
  catch { stop('The Marketplace tab was closed.'); }
});
chrome.tabs.onRemoved.addListener(async id => { const { watch } = await store.get('watch'); if (watch?.tabId === id) stop(); });
async function alertNew(tabId, items, results) {
  const { watch, phone } = await store.get(['watch', 'phone']); if (!watch || watch.tabId !== tabId || !items.length) return;
  const seen = new Set(watch.seen || []), fresh = items.filter(i => !seen.has(i.id)); fresh.forEach(i => seen.add(i.id));
  await store.set({ watch: { ...watch, pending: 0, ready: true, last: Date.now(), seen: [...seen].slice(-1500) } });
  if (!watch.ready) return; // the first look only learns what's already there
  for (const i of fresh.filter(i => results[i.id]?.tone === 'good').slice(0, 5)) {
    const r = results[i.id], url = `https://www.facebook.com/marketplace/item/${i.id}/`, title = `${r.asking}: ${r.name}`, message = `${r.pct}% of market (${r.market}). ${i.place || ''}`.trim();
    chrome.notifications.create(`item-${i.id}`, { type: 'basic', iconUrl: 'icons/128.png', title, message });
    if (phone?.on) fetch('https://ntfy.sh/', { method: 'POST', body: JSON.stringify({ topic: phone.topic, title, message, click: url, tags: ['moneybag'] }) }).catch(() => {});
  }
}
chrome.notifications.onClicked.addListener(id => { const m = /^item-(\d+)$/.exec(id); if (m) chrome.tabs.create({ url: `https://www.facebook.com/marketplace/item/${m[1]}/` }); chrome.notifications.clear(id); });

chrome.runtime.onMessage.addListener((m, from, reply) => {
  (async () => {
    if (m.type === 'price') { const r = await price(m.items); if (m.search && from.tab) await alertNew(from.tab.id, m.items, r); return r; }
    if (m.type === 'open') { const d = { text: String(m.text).slice(0, 4000), ask: m.ask, url: m.url }; await chrome.tabs.create({ url: `${SITE}#deal=${encodeURIComponent(JSON.stringify(d))}` }); return true; }
    if (m.type === 'watch') { await store.set({ watch: { tabId: m.tabId, every: m.every, url: m.url, seen: [], ready: false, pending: 0 } }); chrome.action.setBadgeBackgroundColor({ color: '#ffd93b' }); chrome.action.setBadgeText({ text: 'ON' }); plan(m.every); await chrome.tabs.reload(m.tabId); return true; }
    if (m.type === 'stop') { await stop(); return true; }
    if (m.type === 'status') { await fx(); return { ...(await store.get(['watch', 'phone'])), settings: await settings() }; }
  })().then(v => reply({ ok: true, v }), e => reply({ ok: false, error: String(e.message || e) }));
  return true;
});
