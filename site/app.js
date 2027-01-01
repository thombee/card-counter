import { CardIndex, pickFinish } from './lib/match.js';
import { DEFAULTS, CONDITIONS, money, priceText, dealMath, lineValue, nextMessage, readReply, parsePrice, roundOffer, offerRange, soldSearch, moveOffers, listingUrl, readShare, readSales } from './lib/deal.js';
import { readExport, applyImport, totals, linkSale, unlinkSale, buyDeal, uid } from './lib/ledger.js';
import { KINDS, smallCoin, eachPrice } from './lib/supplies.js';
import { REGIONS, TOPIC } from './lib/stores.js';
import { costsFor, moveCosts } from './lib/costs.js';
import { toCSV } from './lib/csv.js';
import { MAX_CHARS, PUSH_KEY, hookFrom, codeFrom, linkCode } from './lib/feedback.js';
import { exampleDb, EXAMPLES } from './lib/example.js';

const KEY = 'card-counter:v1', $ = s => document.querySelector(s), view = $('#view'), dlg = $('#dlg');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const REGION_CUR = { AU: 'AUD', NZ: 'NZD', US: 'USD', CA: 'CAD', UK: 'GBP', EU: 'EUR' };
const REGION_NAME = { AU: 'Australia', NZ: 'New Zealand', US: 'United States', CA: 'Canada', UK: 'United Kingdom', EU: 'Europe' };
const EBAY = { AU: 'com.au', NZ: 'com.au', US: 'com', CA: 'ca', UK: 'co.uk', EU: 'de' };
const COND = { NM: 'Near Mint', LP: 'Lightly Played', MP: 'Moderately Played', HP: 'Heavily Played', DMG: 'Damaged' };
const EXP = { supplies: 'Supplies', post: 'Postage', fee: 'Fees', refund: 'Refund', other: 'Other' };

function guessRegion() {
  const z = Intl.DateTimeFormat().resolvedOptions().timeZone || '', l = navigator.language || '';
  if (z.startsWith('Australia/')) return 'AU'; if (/Auckland|Chatham/.test(z)) return 'NZ'; if (z === 'Europe/London') return 'UK'; if (z.startsWith('Europe/')) return 'EU';
  if (/Toronto|Vancouver|Edmonton|Winnipeg|Halifax|Regina|St_Johns|Montreal/.test(z)) return 'CA';
  return { AU: 'AU', NZ: 'NZ', GB: 'UK', CA: 'CA' }[l.split('-')[1]] || 'US';
}
const blank = () => { const region = guessRegion(); return { v: 1, settings: { ...DEFAULTS, cond: { ...DEFAULTS.cond }, region, currency: REGION_CUR[region], start: null, reserve: 0, ...costsFor(region), costRegion: region, maxPack: 500, orders: 50 }, deals: [], draft: null, stock: [], sales: [], expenses: [], kit: {} }; };
const tidy = d => { const b = blank(); if (d?.settings) d = { ...d, settings: moveOffers(d.settings) }; if (d?.settings) Object.assign(b.settings, costsFor(d.settings.costRegion), { costRegion: d.settings.costRegion }); return { ...b, ...d, settings: moveCosts({ ...b.settings, ...d?.settings, cond: { ...b.settings.cond, ...d?.settings?.cond } }) }; };
let mine; try { mine = tidy(JSON.parse(localStorage.getItem(KEY)) || {}); } catch { mine = blank(); }
let db = mine, demo = false;
const save = () => { if (demo) return; try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { toast('This browser is not letting me save. Make a backup in Setup.'); } };
try { const o = JSON.parse(localStorage.getItem(KEY))?.settings; if (o && o.offerV !== db.settings.offerV) save(); } catch { /* nothing saved yet */ } // so the helper reads the same numbers
const ui = { tab: 'deals', period: 'all', book: 'sales', text: '', ask: '', edit: false, more: 25, picking: null, q: '' };

const get = f => fetch(`data/${f}`, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(f); return r.json(); });
let meta = { fx: { USD: 1 } }, index = null, supplies = null, supErr = false, loadErr = false; const loaded = {};
const $m = (n, o) => money(n, db.settings.currency, o);
async function needCards(ja) {
  meta = loaded.meta ??= await get('meta.json');
  loaded.en ??= await get('cards-en.json'); let fresh = !index;
  if (ja && !loaded.ja) { loaded.ja = await get('cards-ja.json'); fresh = true; }
  if (fresh) index = new CardIndex(...['en', 'ja'].filter(l => loaded[l]).map(lang => ({ data: loaded[lang], lang })));
}
const wantsJa = t => /\b(japanese|japan|jpn?|jap)\b/i.test(t) || /[\u3040-\u30ff\u4e00-\u9fff]/.test(t);
const img = (id, cls = '') => `<img class="${cls}" loading="lazy" alt="" src="https://tcgplayer-cdn.tcgplayer.com/product/${+id}_200w.jpg" data-fallback>`;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const niceDate = d => { if (!d) return 'No date'; const x = new Date(`${d}T12:00`); return isNaN(x) ? 'No date' : x.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: x.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); };
const plural = (n, a, b = a + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? a : b}`;
let tt; function toast(msg, undo) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); t.style.pointerEvents = undo ? 'auto' : 'none'; if (undo) { const b = document.createElement('button'); b.className = 'link'; b.style.marginLeft = '14px'; b.textContent = 'Undo'; b.onclick = () => { undo(); t.classList.remove('on'); }; t.append(b); } clearTimeout(tt); tt = setTimeout(() => { t.classList.remove('on'); t.style.pointerEvents = 'none'; }, undo ? 7000 : 2600); }
async function copy(text, done = 'Copied') { try { await navigator.clipboard.writeText(text); toast(done); return true; } catch { const a = document.createElement('textarea'); a.value = text; (dlg.open ? dlg : document.body).append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); toast(ok ? done : 'Could not copy. Select the text and copy it.'); return ok; } }
const undoable = (msg, fn) => { const before = JSON.stringify(db); fn(); save(); render(); toast(msg, () => { Object.assign(db, JSON.parse(before)); save(); render(); }); };
const download = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };

/* ---------- Deals ---------- */
const mathOf = d => dealMath(d, index, db.settings, meta.fx);
const cardOf = l => l.cardId ? index?.byId.get(l.cardId) : null;
const lineName = l => { const c = cardOf(l); return c ? { name: [c.name, c.number].filter(Boolean).join(' '), set: c.set } : { name: l.text, set: '' }; };
const dealName = d => { const n = d.lines.reduce((a, l) => a + l.qty, 0) + (d.bulk || 0); return d.lines.length === 1 && !d.bulk ? lineName(d.lines[0]).name : d.lines.length ? `${lineName(d.lines[0]).name} and ${plural(n - d.lines[0].qty, 'more card')}` : plural(n, 'bulk card'); };
const talkName = d => d.lines.length === 1 && !d.bulk && d.lines[0].qty === 1 ? `the ${cardOf(d.lines[0])?.name.replace(/\s*\(.*/, '') || 'card'}` : 'the collection';

const nextFor = d => { const m = mathOf(d), base = { ask: d.ask, turns: d.turns, offers: m.offers, name: talkName(d), currency: db.settings.currency }; if (!m.market) return null; const first = nextMessage(base); if (first.kind !== 'offer') return first; const range = offerRange({ ...m, ask: d.ask, turns: d.turns, price: first.price }); if (!d.turns.some(t => t.who === 'me' && t.price != null) && first.price === m.offers.open) range.at = Math.min(range.max, Math.round(db.settings.open)); const at = d.pct == null ? range.at : Math.min(range.max, Math.max(range.min, d.pct)); return { ...(d.pct == null ? first : nextMessage({ ...base, chosen: roundOffer(m.market * at / 100) })), range: { ...range, at } }; };
const readyOffer = d => { const n = d.status === 'open' && d.turns?.at(-1)?.who !== 'me' && nextFor(d); return n && n.kind !== 'walk' ? `. Offer ${$m(n.price)}` : ''; };
const live = d => d.status === 'open' && d.lines.length && d.lines.every(l => !l.cardId || cardOf(l)), worth = d => live(d) ? mathOf(d).market : d.market; // a deal set aside before prices loaded still shows its value
const offerNote = (pct, s) => pct > s.max ? `Over your ${s.max}% limit` : '';
const SEARCHES = [['Singles', 'pokemon card single'], ['Japanese singles', 'pokemon japanese card'], ['Graded', 'pokemon psa graded card']];
const phoneSteps = () => {
  const i = /iPhone|iPad|iPod/.test(navigator.userAgent), s = db.settings, open = keep('card-counter:guide') === 'open';
  const steps = [
    `Once only: ${i ? 'open this page in Safari, press Share, then <b>Add to Home Screen</b>' : 'open this page in Chrome, press the ⋮ menu, then <b>Add to Home screen</b> and <b>Install</b>'}. If you saved deals somewhere else, like Facebook’s own browser, save a backup in <a href="#setup">Setup</a> there and restore it here.`,
    'Save your searches on Marketplace and turn on their alerts, so Facebook tells you about new listings.',
    `On a listing, copy the title and price. ${i ? 'Take a screenshot, open it, hold your finger on the words and press <b>Copy</b>.' : 'Hold the home button or bar for Circle to Search and select the words, or take a screenshot and open it in Google Lens.'}`,
    `Open Card Counter and press <b>Paste a listing</b>. You get a ${s.open}% offer, and it says if the price is inside your ${s.upTo}% limit.`,
    'For a graded card, press <b>Use recent sales</b> and paste its sales from PriceCharting or eBay. The last 10 are averaged. This works for any card.',
    'Move the slider to the offer you want and press <b>Offer</b>. Then paste the message to the seller and send it.',
    ...(i ? [] : ['To keep the link to a listing, press Share on it first and choose Card Counter.']),
  ];
  return `<section class="box" id="guide"><details ${open ? 'open' : ''}><summary>How to use it on your phone</summary><ol class="steps small">${steps.map(x => `<li>${x}</li>`).join('')}</ol><p class="small mute" style="margin-top:12px">Card Counter can’t scan Facebook or send offers for you, because Facebook’s rules don’t allow it.</p></details></section>`;
};
const findUrl = q => `https://www.facebook.com/marketplace/search/?query=${encodeURIComponent(q)}&sortBy=creation_time_descend`;
function dealsView() {
  const d = db.draft, open = db.deals.filter(x => x.status === 'open'), done = db.deals.filter(x => x.status !== 'open'), sent = open.filter(x => x.turns?.at(-1)?.who === 'me'), todo = open.filter(x => !sent.includes(x));
  const list = (l, title) => l.length ? `<section class="box stack"><h2>${title}</h2><div class="list">${l.slice().reverse().slice(0, 30).map(x => `<div class="li"><div><b>${esc(live(x) ? dealName(x) : x.title)}</b><div class="small mute">${x.status === 'bought' ? `Bought for ${$m(x.paid)}` : x.status === 'passed' ? 'Passed' : `${worth(x) ? `Worth ${$m(worth(x))}` : 'No price yet'}, ${x.ask != null ? `asking ${$m(x.ask)}` : 'no asking price'}${readyOffer(x)}`} · ${niceDate(x.created)}</div></div><div class="row">${x.status === 'open' ? `<button class="btn sm" data-act="deal-open" data-id="${x.id}">${todo.includes(x) ? 'Review' : 'Open'}</button>` : ''}<button class="link small" data-act="deal-del" data-id="${x.id}">Remove</button></div></div>`).join('')}</div></section>` : '';
  if (!d || ui.edit) return `
<div class="head"><div><h1>What’s it worth, and what should you offer?</h1><p class="sub">Paste a Marketplace listing or type the cards. You’ll get today’s TCGplayer market price, an offer to open with and the most you should pay.</p></div></div>
${ui.edit ? '' : phoneSteps()}<div class="deal"><form class="box stack" data-form="price">
${db.link && !ui.edit ? '<p class="note g">Listing link saved. Now copy its title and price, then press Paste a listing.</p>' : ''}<label class="f">The listing, or one card per line<textarea name="text" rows="6" placeholder="Charizard ex 151 199/165 NM&#10;2x Pikachu 58/102 LP&#10;800 bulk commons" required>${esc(ui.text)}</textarea></label>
<label class="f">Asking price <span class="money"><i>${money(0, db.settings.currency)[0]}</i><input name="ask" inputmode="decimal" autocomplete="off" placeholder="Leave empty if they haven’t said" value="${esc(ui.ask)}"></span></label>
<div class="row"><button class="btn main" type="submit">Price it</button>${ui.edit ? '<button class="btn" type="button" data-act="edit-cancel">Cancel</button>' : '<button class="btn" type="button" data-act="paste">Paste a listing</button>'}<button class="link" type="button" data-act="photos">I only have photos</button></div>
</form>
<div class="stack">${d ? '' : `<section class="box stack gap8"><h3>Try one</h3>${EXAMPLES.map((e, i) => `<button class="btn" style="justify-content:start;text-align:left;white-space:normal" data-act="try" data-i="${i}">${esc(e.name)}</button>`).join('')}</section>`}
<section class="box stack gap8"><h3>Newest on Marketplace</h3><div class="row">${SEARCHES.map(([n, q]) => `<a class="btn sm" href="${esc(findUrl(q))}" target="_blank" rel="noopener noreferrer">${n}</a>`).join('')}</div><p class="mute small">Opens Facebook near the location you set there. Copy a listing’s title and price back here to get an offer.</p><p class="mute">On a computer, the Marketplace helper for Chrome puts these prices on listings while you scroll, and can alert you to good ones.</p><a class="link" href="#setup-helper">Set up the helper</a></section></div></div>
${list(todo, 'Offers to review')}${list(sent, 'Waiting for a reply')}${list(done, 'Finished deals')}`;

  const m = mathOf(d), s = db.settings, vs = d.lines.length === 1 && d.lines[0].sales && !d.bulk ? 'recent sales' : 'market', unsure = d.lines.filter(l => !l.cardId && l.manual == null), noCond = d.lines.filter(l => l.cardId && l.manual == null && !l.conditionSaid).length;
  const say = { none: '', offer: `${vs === 'market' ? `Worth ${$m(m.market)} at market` : `Recent sales average ${$m(m.market)}`}. Open at ${$m(m.offers.open)} and stop at ${$m(m.offers.max)}.`, buy: `They want ${$m(d.ask)}, already ${Math.round(m.pct)}% of ${vs}. Good price if the cards check out.`, fair: `They want ${$m(d.ask)}, ${Math.round(m.pct)}% of ${vs}. Inside your limit, with a little room to ask.`, haggle: `They want ${$m(d.ask)}, ${Math.round(m.pct)}% of ${vs}. Open at ${$m(m.offers.open)} and stop at ${$m(m.offers.max)}.`, over: `They want ${$m(d.ask)}, ${Math.round(m.pct)}% of ${vs}. ${m.pct <= s.upTo ? `That’s inside your ${s.upTo}% limit, so it’s worth an offer. Open` : `That’s past your ${s.upTo}% limit, so skip it, or open`} at ${$m(m.offers.open)} and stop at ${$m(m.offers.max)}.` }[m.verdict];
  const top = Math.max(100, Math.min(m.pct || 0, 130)), at = p => Math.max(0, Math.min(100, p / top * 100));
  const next = nextFor(d), slide = next?.range && next.range.min < next.range.max ? next.range : null;
  const agreed = next?.kind === 'agree' ? next.price : null, buyAt = agreed ?? m.offers.target, clear = m.clear(buyAt);
  return `
<div class="head"><h1>${esc(dealName(d))}</h1><div class="row"><button class="btn sm" data-act="edit">Edit list</button><button class="btn sm" data-act="new">New deal</button></div></div>
<div class="deal"><div class="stack">
<section class="box stack">${m.market ? `
<div class="sticker"><span>${agreed != null ? 'Pay' : d.ask != null && m.verdict === 'buy' ? 'Most you should pay' : 'Open at'}</span><b>${$m(agreed ?? (m.verdict === 'buy' && d.ask != null ? m.offers.max : m.offers.open))}</b></div>
<p>${say}</p>
<div class="scale${m.pct == null ? ' noask' : ''}" role="img" aria-label="Market ${$m(m.market)}. Your range ${$m(m.offers.open)} to ${$m(m.offers.max)}.${d.ask != null ? ` Asking ${$m(d.ask)}.` : ''}"><div class="bar"></div><div class="zone" style="left:${at(s.open)}%;width:${at(s.max) - at(s.open)}%"></div>${m.pct != null ? `<div class="ask" style="left:${at(m.pct)}%"></div><span class="t" style="${at(m.pct) > 60 ? `right:${100 - at(m.pct)}%` : `left:${at(m.pct)}%`}">Asking ${$m(d.ask)}</span>` : ''}<span class="b" style="right:${100 - at((s.open + s.max) / 2)}%;transform:translateX(50%)">${innerWidth < 420 ? '' : 'Your range '}${s.open}–${s.max}%</span>${top <= 104 ? `<span class="b" style="right:0">${innerWidth < 420 ? '' : 'Market '}${$m(m.market)}</span>` : ''}</div>
<p class="small mute">Buy at ${$m(buyAt)}, sell at market, and you’d keep about <b class="${clear >= 0 ? 'good' : 'bad'}">${$m(clear)}</b> after roughly ${$m(m.costs)} in fees and postage.</p>` : `<p>${d.lines.some(l => l.status === 'unsure') ? 'Pick the right card below to see what to offer.' : 'Nothing here has a price yet. Search for each card below, or type what it’s worth.'}</p>`}
${m.pct != null && m.pct < 40 ? '<p class="note w">That’s far below market. It could be a fake, a scam or a placeholder price. See the cards in person before you pay anything.</p>' : ''}
${unsure.length && m.market ? `<p class="note w">${plural(unsure.length, 'line has', 'lines have')} no price yet, so the real value is higher than ${$m(m.market)}.</p>` : ''}
${noCond ? `<p class="note">Condition wasn’t given for ${plural(noCond, 'card')}, so ${noCond === 1 ? 'it’s' : 'they’re'} priced as Near Mint. Check the corners, edges and back before you agree.</p>` : ''}</section>
<section class="box"><div class="lines">${d.lines.map((l, i) => lineView(l, i, m.vals[i])).join('')}
<div class="ln" style="grid-template-columns:minmax(0,1fr) auto"><div><div class="nm">Bulk cards</div><div class="ctl"><input aria-label="Number of bulk cards" type="number" min="0" max="999999" value="${d.bulk || 0}" data-ch="bulk" style="width:92px!important"><span class="small mute">at ${eachPrice(s.bulk, s.currency)} each</span></div></div><div class="pr">${$m((d.bulk || 0) * s.bulk)}</div></div></div>
<div class="row between" style="border-top:1px solid var(--line);padding-top:14px"><button class="btn sm" data-act="add-line">Add a card</button><div class="num">Market value <b>${$m(m.market)}</b></div></div></section></div>
<div class="stack"><section class="box stack"><div class="row between"><h2>Messages</h2>${d.url ? `<a class="small" href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">Open listing</a>` : ''}</div>
<label class="f">Asking price<span class="money"><i>${money(0, s.currency)[0]}</i><input data-ch="ask" inputmode="decimal" value="${d.ask ?? ''}" placeholder="Not given"></span></label>
${d.turns.length ? `<div class="chat">${d.turns.map(t => `<div class="msg ${t.who}">${esc(t.text)}</div>`).join('')}</div>` : ''}
${next ? `<div class="next">${slide ? `<label class="f"><span class="row between"><span>Your offer <b class="num" id="offer-amt">${$m(next.price)}</b></span><span class="num" id="offer-pct">${slide.at}% of market</span></span><input type="range" data-ch="pct" min="${slide.min}" max="${slide.max}" step="1" value="${slide.at}" aria-valuetext="${$m(next.price)}, ${slide.at}% of market"><span class="hint warn" id="offer-note">${offerNote(slide.at, s)}</span></label>` : ''}<label class="f">${{ offer: d.turns.length ? 'Send this next' : 'Send this first', agree: 'You have a deal', walk: 'Time to walk away' }[next.kind]}<textarea id="msg" rows="4" style="min-height:96px">${esc(next.text)}</textarea></label><div class="row"><button class="btn main" data-act="sent" data-kind="${next.kind}">${next.kind === 'offer' ? `Offer ${$m(next.price)}` : 'Copy, I’ll send it'}</button>${next.kind === 'agree' ? `<button class="btn" data-act="bought" data-p="${next.price}">Bought it</button>` : ''}</div>${next.kind === 'offer' ? `<p class="small mute">This copies the message${d.url ? ' and opens the listing' : ''}. Paste it to the seller and press send.</p>` : ''}</div>
<form data-form="reply" class="stack gap8"><label class="f">What did they say?<input name="r" autocomplete="off" placeholder="How about 250?"></label><div class="row"><button class="btn sm" type="submit">Add reply</button><button class="btn sm" type="button" data-act="ask-photos">Ask for photos</button>${d.turns.length ? '<button class="link small" type="button" data-act="turn-undo">Undo last</button>' : ''}</div></form>` : '<p class="mute">Your messages appear here once there’s a price.</p>'}</section>
<section class="box row">${agreed == null ? '<button class="btn" data-act="bought">Bought it</button>' : ''}<button class="btn" data-act="save-deal">Save for later</button><button class="btn" data-act="pass">Pass</button></section></div></div>`;
}
function lineView(l, i, v) {
  const c = cardOf(l), s = db.settings, opts = (l.options || []).map(id => index.byId.get(id)).filter(Boolean);
  const each = c ? c.prices[l.finish] * (meta.fx[s.currency] || 1) : null, q = encodeURIComponent([c ? `${c.name} ${c.number}` : l.text, l.grade].filter(Boolean).join(' '));
  const sold = `<a class="small" href="https://www.ebay.${EBAY[s.region]}/sch/i.html?_nkw=${q}&LH_Sold=1&LH_Complete=1" target="_blank" rel="noopener noreferrer">eBay sold</a> <a class="small" href="https://www.pricecharting.com/search-products?type=prices&q=${encodeURIComponent(soldSearch(c || (l.status === 'graded' && opts.length === 1 ? opts[0] : null), l.text))}" target="_blank" rel="noopener noreferrer">PriceCharting</a>`;
  const avg = l.sales ? `Average of ${plural(l.sales.n, 'recent sale')}, ${$m(l.sales.low)} to ${$m(l.sales.high)}` : '', recent = `<button class="link small" data-act="sales" data-i="${i}">Use recent sales</button>`;
  const rm = `<button class="link small" data-act="ln-del" data-i="${i}">Remove</button>`;
  const qty = `<input type="number" min="1" max="999" aria-label="Quantity" value="${l.qty}" data-ch="qty" data-i="${i}">`;
  if (c) return `<div class="ln">${img(c.id)}<div><div class="nm">${esc(c.name)} ${esc(c.number)}</div><div class="small mute">${esc(c.set)}${c.rarity ? ` · ${esc(c.rarity)}` : ''}</div>
<div class="ctl">${qty}<select aria-label="Condition" data-ch="cond" data-i="${i}">${CONDITIONS.map(k => `<option value="${k}" ${k === l.condition ? 'selected' : ''}>${COND[k]}</option>`).join('')}</select>${Object.keys(c.prices).length > 1 ? `<select aria-label="Printing" data-ch="fin" data-i="${i}">${Object.keys(c.prices).map(k => `<option ${k === l.finish ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>` : ''}</div>
<div class="row" style="gap:4px 16px"><button class="link small" data-act="search" data-i="${i}">Wrong card?</button><a class="small" href="https://www.tcgplayer.com/product/${c.id}" target="_blank" rel="noopener noreferrer">TCGplayer</a>${sold}${recent}${rm}</div>${l.manual != null ? `<div class="small mute">${avg || 'Your price'}. <button class="link small" data-act="sales-off" data-i="${i}">Use TCGplayer instead</button></div>` : ''}</div><div class="pr">${$m(v)}${l.manual == null && (l.qty > 1 || l.condition !== 'NM') ? `<div class="small mute" style="font-weight:400">${$m(each)} NM each</div>` : ''}</div></div>`;
  const why = l.manual != null ? avg || 'Your price' : l.status === 'graded' ? `${esc(l.grade)}: graded cards sell for different prices. Paste its recent sales from PriceCharting or eBay, or type the value.` : l.status === 'unsure' ? 'More than one card fits. Which one is it?' : l.status === 'lot' ? 'This is a lot. List the cards inside to price it, or type a value.' : 'No match. Search for it, or type what it’s worth.';
  return `<div class="ln"><div class="ph">?</div><div><div class="nm">${esc(l.text)}</div><div class="small ${l.manual != null ? 'mute' : 'warn'}">${why}</div><div class="ctl">${qty}<label class="small row" style="gap:6px">Worth each <input inputmode="decimal" value="${l.manual ?? ''}" data-ch="manual" data-i="${i}" aria-label="Worth each"></label></div><div class="row" style="gap:4px 16px"><button class="link small" data-act="search" data-i="${i}">Search cards</button>${sold}${recent}${rm}</div></div><div class="pr">${v == null ? '–' : $m(v)}</div>
${l.status === 'unsure' && l.manual == null ? `<div class="pick">${opts.slice(0, ui.picking === i ? 24 : 6).map(o => pickBtn(o, i)).join('')}</div>${opts.length > 6 && ui.picking !== i ? `<button class="link small" style="grid-column:1/-1;justify-self:start" data-act="more-opts" data-i="${i}">Show ${opts.length - 6} more</button>` : ''}` : ''}</div>`;
}
const pickBtn = (o, i) => `<button data-act="pick" data-i="${i}" data-id="${o.id}">${img(o.id)}<b>${$m(Math.min(...Object.values(o.prices)) * (meta.fx[db.settings.currency] || 1))}</b><span>${esc(o.name)} ${esc(o.number)}</span><span class="mute">${esc(o.set)}</span></button>`;
function searchDialog(i) {
  const l = i === -1 ? null : db.draft.lines[i];
  open(`<h2>${l ? 'Find the right card' : 'Add a card'}</h2><label class="f">Name and number<input id="q" autocomplete="off" value="${esc(l?.text || '')}" placeholder="Umbreon 215/203"></label><div class="pick" id="hits"></div><div class="row"><button class="btn" type="button" data-act="close">Close</button></div>`);
  const run = async () => { const q = $('#q').value.trim(); if (wantsJa(q)) await needCards(true).catch(() => {}); if (!$('#hits')) return; const r = q.length > 1 ? index.search(q, 18) : []; $('#hits').innerHTML = r.map(o => pickBtn(o, i)).join('') || `<p class="mute" style="grid-column:1/-1">${q ? 'No cards found. Try the name and the number printed on the card.' : ''}</p>`; };
  $('#q').addEventListener('input', () => { clearTimeout(run.t); run.t = setTimeout(run, 150); }); run();
}
const PROMPT = `List every trading card you can see in these photos so I can price them.

Write one card per line, in this format:
[quantity]x [card name] [number printed on the card, like 199/165] [set name if you can tell] [condition: NM, LP, MP, HP or DMG]

Rules:
- Read the number from the bottom corner of each card. If you can't read it, leave it out. Never guess it.
- Say "reverse holo", "holo" or "1st edition" when you can see it.
- Say "Japanese" for Japanese cards.
- For graded cards, write the company and grade, like PSA 9.
- Judge condition only from what shows in the photo. Leave it out if you can't tell.
- If there is a pile of commons, write a line like "300 bulk commons" with your best count.
- Give me only the list, nothing else.`;

async function startDeal(text, ask, url) {
  ui.text = text; ui.ask = ask ?? ''; view.innerHTML = '<p class="wait">Looking up prices…</p>';
  try { await needCards(wantsJa(text)); } catch { loadErr = true; toast('Card prices did not load. Check your connection and try again.'); ui.edit = true; return render(); }
  const p = priceText(text, index); const old = ui.edit && db.draft;
  db.draft = { id: old?.id || uid(), text, ask: parsePrice(String(ask ?? '')) ?? p.ask, bulk: p.bulk, lines: p.lines, turns: old?.turns || [], created: old?.created || today(), url: url || old?.url || (!ui.edit && db.link) || null, status: 'open' };
  if (!p.lines.length && !p.bulk) { db.draft = old || null; toast('I couldn’t find any cards in that. Try one card per line.'); ui.edit = !!old; return render(); }
  if (!ui.edit) delete db.link; ui.edit = false; ui.picking = null; save(); render(); scrollTo(0, 0);
}
function takeShare(d) { // from Android's Share menu, or the Paste button
  const s = readShare(d); ui.tab = 'deals'; ui.edit = false; if (!s.text && !s.url) { render(); return toast('There was nothing to price in that.'); }
  if (db.draft) stashQuiet(); if (s.text) return startDeal(s.text, '', s.url); db.link = s.url; ui.text = ui.ask = ''; save(); render(); scrollTo(0, 0);
}
function salesSummary() { const r = readSales($('[name=sales]').value), c = $('[name=cur]'), s = db.settings; if (r && !c.dataset.set) c.value = r.currency; const k = (meta.fx[s.currency] || 1) / (meta.fx[c.value] || 1); return r && { ...r, average: r.average * k, low: r.low * k, high: r.high * k }; }
function showSales() { const r = salesSummary(); $('#sales-sum').innerHTML = r ? `Average of ${plural(r.n, 'sale')}: <b>${$m(r.average)}</b>, from ${$m(r.low)} to ${$m(r.high)}.${r.high > r.low * 2.5 ? ' <span class="warn">These are far apart. Check they’re all this card and grade.</span>' : ''}` : $('[name=sales]').value.trim() ? 'I can’t see any prices in that.' : ''; }
function stash(status, extra = {}) { const d = db.draft, m = mathOf(d); const rec = { ...d, ...extra, status, title: dealName(d), market: m.market }; const i = db.deals.findIndex(x => x.id === d.id); if (i >= 0) db.deals[i] = rec; else db.deals.push(rec); db.draft = null; ui.text = ui.ask = ''; }

/* ---------- Profit ---------- */
const RANGES = { all: 'All time', month: 'This month', d90: '90 days', year: 'This year' };
const range = () => { const t = today(); if (ui.period === 'month') return { from: t.slice(0, 7) + '-01' }; if (ui.period === 'year') return { from: t.slice(0, 4) + '-01-01' }; if (ui.period === 'd90') return { from: new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10) }; return {}; };
function profitView() {
  const t = totals(db, range()), s = db.settings, empty = !db.sales.length && !db.stock.length && !db.expenses.length;
  const imp = `<label class="drop" id="drop"><input type="file" accept=".csv,.tsv,.txt,text/csv" multiple data-ch="file"><h3>Add your sales and stock</h3><span class="mute small">Drop files here or choose them: an eBay transaction report, a Shopify orders export or a SortSwift inventory export.</span></label><details><summary>Where to find each file</summary><ul class="steps small" style="list-style:disc"><li><b>eBay</b>: Seller Hub, Payments, Reports, Transaction report. This one includes the exact fees.</li><li><b>Shopify</b>: Orders, Export, then “CSV for Excel, Numbers, or other spreadsheet programs”.</li><li><b>SortSwift</b>: Inventory, Export, CSV. Include Cost, Quantity, Condition, Set and Collector Number.</li></ul><p class="small mute" style="margin-top:8px">Add SortSwift first so sales can find what each card cost you. Importing the same file twice is fine: repeats are skipped.</p></details>`;
  const adds = `<div class="row"><button class="btn sm" data-act="add-sale">Add a sale</button><button class="btn sm" data-act="add-stock">Add cards</button><button class="btn sm" data-act="add-exp">Add a cost</button></div>`;
  if (empty) return `<div class="head"><div><h1>What you actually made</h1><p class="sub">Revenue isn’t profit. Bring in your sales and what you paid, and this shows what’s left after cards, fees, postage and supplies.</p></div></div><div class="two"><section class="box stack">${imp}</section><section class="box stack"><h3>Or enter things by hand</h3>${adds}<p class="mute small">Cards you mark as bought in Deals land here on their own, with the cost split across them.</p><button class="link" style="justify-self:start" data-act="demo-on">See it with example numbers</button></section></div>`;
  const rows = [['Revenue', t.revenue], ['What the cards cost', -t.cost], ['Selling fees', -t.fees], ['Postage', -t.post], ['Supplies', -t.supplies], t.refunds ? ['Refunds', -t.refunds] : 0, t.other ? ['Other costs', -t.other] : 0].filter(Boolean);
  const best = Math.max(...Object.values(t.channels).map(c => c.revenue), 1);
  const warn = [t.noCost ? `<p class="note w">${plural(t.noCost, 'sale has', 'sales have')} no card cost yet, so real profit is lower than shown. <button class="link small" data-act="fix-costs">Fix ${t.noCost === 1 ? 'it' : 'them'}</button></p>` : '', t.stockNoCost ? `<p class="note w">${plural(t.stockNoCost, 'stock item has', 'stock items have')} no cost, so “tied up” is too low. <button class="link small" data-act="book" data-b="stock">See stock</button></p>` : '', t.sold && !t.post ? '<p class="note w">No postage recorded for these sales. Add it as a cost so profit is right.</p>' : ''].join('');
  return `<div class="head"><h1>Profit</h1><div class="seg" role="group" aria-label="Period">${Object.entries(RANGES).map(([k, v]) => `<button data-act="period" data-p="${k}" aria-pressed="${ui.period === k}">${v}</button>`).join('')}</div></div>
<div class="tiles"><div class="tile"><span>Tied up in cards</span><b>${$m(t.tiedUp, { cents: false })}</b><small class="mute">${plural(t.inStock, 'card')} in stock now</small></div><div class="tile"><span>Revenue</span><b>${$m(t.revenue, { cents: false })}</b><small class="mute">${plural(t.orders, 'order')}</small></div><div class="tile"><span>Net profit</span><b class="${t.net < 0 ? 'bad' : 'good'}">${$m(t.net, { cents: false })}</b><small class="mute">${t.noCost ? 'At most, costs missing' : t.revenue ? `${Math.round(t.net / t.revenue * 100)}% of revenue` : 'No sales yet'}</small></div><div class="tile"><span>Can spend on cards</span>${t.canSpend == null ? `<button class="btn sm" style="justify-self:start;margin-top:6px" data-act="set-start">Work it out</button>` : `<b class="${t.canSpend < 0 ? 'bad' : ''}">${$m(t.canSpend, { cents: false })}</b><button class="link small" style="justify-self:start;padding:0;min-height:24px" data-act="set-start">Change</button>`}</div></div>
${warn}
<div class="two"><section class="box stack"><h2>From sales to profit</h2><table class="sum"><tbody>${rows.map(([n, v]) => `<tr><td>${n}</td><td class="${v < 0 ? 'bad' : ''}">${$m(v || 0)}</td></tr>`).join('')}<tr class="tot"><td>Net profit</td><td class="${t.net < 0 ? 'bad' : 'good'}">${$m(t.net)}</td></tr></tbody></table>${t.estimated ? `<p class="small mute">Fees are estimated on ${plural(t.estimated, 'sale')}. Change the rates in Setup.</p>` : ''}</section>
<div class="stack">${Object.keys(t.channels).length ? `<section class="box stack"><h2>Where it sold</h2>${Object.entries(t.channels).sort((a, b) => b[1].revenue - a[1].revenue).map(([n, c]) => `<div class="stack gap8" style="gap:5px"><div class="row between"><b>${esc(n)}</b><span class="num">${$m(c.revenue)} <span class="mute small">${plural(c.qty, 'card')}</span></span></div><div class="meter"><i style="width:${c.revenue / best * 100}%"></i></div></div>`).join('')}</section>` : ''}<section class="box stack">${imp}${adds}</section></div></div>
<section class="box stack"><div class="row between"><div class="seg" role="group" aria-label="List">${[['sales', 'Sales'], ['stock', 'Stock'], ['costs', 'Costs']].map(([k, n]) => `<button data-act="book" data-b="${k}" aria-pressed="${ui.book === k}">${n}</button>`).join('')}</div><button class="link small" data-act="csv">Download as CSV</button></div>${bookView()}</section>`;
}
function bookView() {
  const { from } = range(), more = n => n > ui.more ? `<button class="btn sm" data-act="more" style="justify-self:start">Show more (${n - ui.more} left)</button>` : '';
  if (ui.book === 'stock') { const l = db.stock.filter(x => x.qty > 0).sort((a, b) => (a.cost == null ? -1 : 0) - (b.cost == null ? -1 : 0) || b.qty * b.cost - a.qty * a.cost); return l.length ? `<div class="tw"><table class="tb"><thead><tr><th>Card</th><th class="r">Qty</th><th class="r">Paid each</th><th class="r">Tied up</th><th></th></tr></thead><tbody>${l.slice(0, ui.more).map(x => `<tr><td class="nmx"><b>${esc(x.name)}</b><div class="small mute">${esc([x.set, COND[x.condition] || x.condition, x.source].filter(Boolean).join(' · '))}</div></td><td class="r">${x.qty}</td><td class="r">${x.cost == null ? '<span class="tag w">Missing</span>' : $m(x.cost, { cents: true })}</td><td class="r">${x.cost == null ? '–' : $m(x.cost * x.qty)}</td><td class="r"><button class="link small" data-act="edit-stock" data-id="${x.id}">Edit</button></td></tr>`).join('')}</tbody></table></div>${more(l.length)}` : '<p class="mute">No cards in stock.</p>'; }
  if (ui.book === 'costs') { const l = db.expenses.filter(x => !from || x.date >= from).sort((a, b) => (b.date || '').localeCompare(a.date || '')); return l.length ? `<div class="tw"><table class="tb"><thead><tr><th>Date</th><th>Cost</th><th class="r">Amount</th><th></th></tr></thead><tbody>${l.slice(0, ui.more).map(x => `<tr><td style="white-space:nowrap">${niceDate(x.date)}</td><td class="nmx"><b>${EXP[x.kind] || 'Other'}</b> <span class="small mute">${esc(x.note)}</span></td><td class="r">${$m(x.amount, { cents: true })}</td><td class="r"><button class="link small" data-act="del-exp" data-id="${x.id}">Remove</button></td></tr>`).join('')}</tbody></table></div>${more(l.length)}` : '<p class="mute">No postage, supplies or other costs yet.</p>'; }
  const l = db.sales.filter(x => !from || x.date >= from).sort((a, b) => ui.fix ? (a.cost == null ? 0 : 1) - (b.cost == null ? 0 : 1) || (b.date || '').localeCompare(a.date || '') : (b.date || '').localeCompare(a.date || ''));
  return l.length ? `<div class="tw"><table class="tb"><thead><tr><th>Date</th><th>Card</th><th class="r">Sold for</th><th class="r">Card cost</th><th class="r">Fees</th><th class="r">Made</th><th></th></tr></thead><tbody>${l.slice(0, ui.more).map(x => { const made = x.price + (x.ship || 0) - (x.cost || 0) - (x.fees || 0) - (x.post || 0); return `<tr><td style="white-space:nowrap">${niceDate(x.date)}</td><td class="nmx"><b>${esc(x.name)}</b><div class="small mute">${esc(x.source)}${x.qty > 1 ? ` · ${x.qty} cards` : ''}</div></td><td class="r">${$m(x.price + (x.ship || 0), { cents: true })}</td><td class="r">${x.cost == null ? `<button class="btn sm" data-act="cost" data-id="${x.id}">Add cost</button>` : `<button class="link small" data-act="cost" data-id="${x.id}">${$m(x.cost, { cents: true })}</button>`}</td><td class="r">${x.feesEstimated ? '~' : ''}${$m(x.fees || 0, { cents: true })}</td><td class="r">${x.cost == null ? '–' : `<b class="${made < 0 ? 'bad' : ''}">${$m(made, { cents: true })}</b>`}</td><td class="r"><button class="link small" data-act="del-sale" data-id="${x.id}">Remove</button></td></tr>`; }).join('')}</tbody></table></div>${more(l.length)}` : '<p class="mute">No sales in this period.</p>';
}
async function importFiles(files) {
  for (const f of files) {
    if (f.size > 25e6) { toast(`${f.name} is too big.`); continue; }
    await get('meta.json').then(m => meta = loaded.meta = m).catch(() => {});
    const s = db.settings, r = readExport(await f.text(), { dayFirst: s.region !== 'US', shopPct: s.shopPct, shopFixed: s.shopFixed });
    if (r.problem) { await ask(`<h2>${esc(f.name)}</h2><p>${esc(r.problem)}</p><div class="row"><button class="btn main" value="ok">OK</button></div>`); continue; }
    const cur = r.currency?.toUpperCase(), conv = cur && cur !== s.currency && meta.fx[cur], rate = conv ? meta.fx[s.currency] / meta.fx[cur] : 1;
    if (cur && cur !== s.currency && !conv) r.notes.push(`This file is in ${cur}, which I can’t convert. The amounts will be added as they are.`);
    if (conv) r.notes.push(`Amounts are converted from ${cur} to ${s.currency} at today’s rate.`);
    const ds = [...r.sales, ...r.expenses].map(x => x.date).filter(Boolean).sort(), n = r.stock.reduce((a, x) => a + x.qty, 0);
    const name = { 'ebay-transactions': 'eBay transaction report', 'ebay-orders': 'eBay orders', shopify: 'Shopify orders', stock: 'SortSwift inventory' }[r.source];
    const prev = db.stock.filter(x => x.source === 'SortSwift').length;
    const ok = await ask(`<h2>${name}</h2><p>${r.source === 'stock' ? `${plural(n, 'card')} across ${plural(r.stock.length, 'line')}.${prev ? ' This replaces your last SortSwift import.' : ''}` : `${plural(r.sales.length, 'sale')} worth ${money(r.sales.reduce((a, x) => a + x.price + x.ship, 0) * rate, s.currency)}${r.expenses.length ? `, plus ${plural(r.expenses.length, 'label, refund or fee', 'labels, refunds and fees')}` : ''}${ds.length ? `, from ${niceDate(ds[0])} to ${niceDate(ds.at(-1))}` : ''}.`}</p>${r.notes.map(x => `<p class="note">${esc(x)}</p>`).join('')}<div class="row"><button class="btn main" value="ok">Add to my books</button><button class="btn" value="">Cancel</button></div>`);
    if (!ok) continue;
    if (demo) demoOff(); const res = applyImport(db, r, rate); save(); render();
    toast(r.source === 'stock' ? `Added ${plural(res.stock, 'card')}` : `Added ${plural(res.sales, 'sale')}${res.dupes ? `, skipped ${res.dupes} already here` : ''}`);
  }
}

/* ---------- Supplies ---------- */
const supRegion = () => REGIONS[db.settings.supRegion || db.settings.region] ? db.settings.supRegion || db.settings.region : db.settings.region === 'NZ' ? 'AU' : db.settings.region === 'EU' ? 'UK' : 'US';
function suppliesView() {
  if (supErr) return '<h1>Supplies</h1><p class="note b">Supply prices didn’t load. Check your connection and refresh.</p>';
  if (!supplies) return '<p class="wait">Loading supply prices…</p>';
  const r = supRegion(), cur = REGIONS[r].cur, all = supplies.items.filter(i => i.region === r && i.stock), $s = n => money(n, cur, { cents: true }), cents = n => eachPrice(n, cur), coin = smallCoin(cur);
  const sales = all.filter(i => i.deal.sale).sort((a, b) => (a.deal.why === 'store') - (b.deal.why === 'store') || b.deal.off - a.deal.off), seen = new Set(), uniq = sales.filter(i => { const k = i.store + i.title; if (seen.has(k)) return false; seen.add(k); return true; });
  const st = supplies.status.filter(x => x.region === r), ago = Math.max(0, Math.round((Date.now() - Date.parse(supplies.checked)) / 6e4)), when = ago < 60 ? plural(ago, 'minute') : ago < 2880 ? plural(Math.round(ago / 60), 'hour') : plural(Math.round(ago / 1440), 'day');
  const best = k => all.filter(i => i.kind === k && i.count <= db.settings.maxPack).sort((a, b) => a.unit - b.unit)[0];
  const pic = i => i.img ? `<img src="${esc(i.img)}" alt="" loading="lazy" data-fallback>` : '<div class="ph">?</div>';
  const kit = Object.keys(KINDS).map(k => ({ k, b: best(k), paid: db.kit[k] })), save1 = kit.reduce((a, x) => a + (x.b && x.paid > x.b.unit * 100 ? x.paid / 100 - x.b.unit : 0), 0), used = kit.some(x => x.paid);
  return `<div class="head"><div><h1>Shipping supplies</h1><p class="sub">${plural(st.length, 'store')} watched day and night. Last checked ${when} ago.${st.some(x => !x.ok) ? ` ${st.filter(x => !x.ok).map(x => esc(x.store)).join(', ')} didn’t answer last time.` : ''}</p></div><label class="f">Stores in<select data-ch="supreg">${Object.entries(REGIONS).map(([k, v]) => `<option value="${k}" ${k === r ? 'selected' : ''}>${v.name}</option>`).join('')}</select></label></div>
<div class="deal"><div class="stack"><section class="box"><h2 style="margin-bottom:6px">On sale now</h2>${uniq.length ? uniq.slice(0, ui.allSales ? 99 : 6).map(i => `<a class="sale" href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">${pic(i)}<div><b class="t">${esc(i.title)}</b><span class="small mute">${esc([i.variant, i.store].filter(Boolean).join(' · '))}</span></div><div class="p"><b>${$s(i.price)}</b><div class="small mute"><s>${$s(i.deal.usual)}</s></div><span class="tag ${i.deal.why === 'store' ? '' : 'y'}">${i.deal.off}% off</span></div></a>`).join('') + (uniq.length > 6 && !ui.allSales ? `<button class="btn sm" data-act="all-sales" style="margin-top:12px">Show all ${uniq.length}</button>` : '') + `<p class="small mute" style="margin-top:14px">${uniq.some(i => i.deal.why === 'store') ? 'Grey discounts are the store’s own “was” price. Yellow ones are lower than what I’ve seen that store charge.' : 'Compared with what I’ve seen each store charge.'}</p>` : '<p class="mute">Nothing on sale right now. Turn on alerts and you’ll hear when something drops.</p>'}</section>
<section class="box"><div class="row between"><h2>Cheapest each</h2><label class="small row" style="gap:8px">Packs up to <select data-ch="maxpack" style="width:auto;min-height:36px;padding:4px 8px">${[100, 200, 500, 1000, 10000].map(n => `<option value="${n}" ${n === +db.settings.maxPack ? 'selected' : ''}>${n.toLocaleString('en-US')}</option>`).join('')}</select></label></div>
${Object.entries(KINDS).map(([k, v]) => { const i = best(k); return i ? `<a class="sale" href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">${pic(i)}<div><span class="small mute">${v.name}</span><b class="t">${esc(i.title)}</b><span class="small mute">${esc([i.store, i.variant].filter(Boolean).join(' · '))} · ${$s(i.price)} for ${i.count.toLocaleString('en-US')}</span></div><div class="p"><b>${cents(i.unit)}</b><div class="small mute">each</div></div></a>` : `<div class="sale"><div class="ph">–</div><div><span class="small mute">${v.name}</span><b class="t">None in stock at the stores I watch here</b></div><div></div></div>`; }).join('')}<p class="small mute" style="margin-top:14px">Prices are before delivery.</p></section></div>
<div class="stack"><section class="box stack"><h2>What you’d save</h2><p class="mute small">Type what you pay for each now, in ${coin.name}, so 5${coin.mark} is 5. Leave out anything you don’t use.</p><div class="grid2">${kit.map(x => `<label class="f">${KINDS[x.k].name.replace(/s$/, '')}<span class="hint">${x.b ? `Best now ${cents(x.b.unit)}` : 'No price now'}</span><input inputmode="decimal" data-ch="kit" data-k="${x.k}" value="${x.paid ?? ''}" placeholder="0"></label>`).join('')}<label class="f">Orders a month<span class="hint">&nbsp;</span><input inputmode="numeric" data-ch="orders" value="${db.settings.orders}"></label></div>
${used ? save1 > 0.0004 ? `<div class="sticker s"><span>Saved on every order</span><b>${cents(save1)}</b></div><p>${$s(save1 * db.settings.orders)} a month, ${$s(save1 * db.settings.orders * 12)} a year, before delivery.</p>` : '<p class="note g">You already pay less than the best price I can see.</p>' : ''}</section>
<section class="box stack" id="alerts"><h2>Sale alerts on your phone</h2>${alertSteps(TOPIC(r), `Card supplies ${REGIONS[r].name}`)}</section>
<section class="box stack gap8"><h3>Amazon, Walmart, Staples and Uline</h3><p class="small mute">They block price checkers like this one, so they aren’t watched. For Amazon, <a href="https://camelcamelcamel.com" target="_blank" rel="noopener noreferrer">CamelCamelCamel</a> sends price drop emails for free.</p></section></div></div>`;
}
const alertSteps = (topic, name) => `<ol class="steps"><li>Get the free ntfy app: <a href="https://apps.apple.com/app/ntfy/id1625396347" target="_blank" rel="noopener noreferrer">iPhone</a> or <a href="https://play.google.com/store/apps/details?id=io.heckel.ntfy" target="_blank" rel="noopener noreferrer">Android</a>. No account needed.</li><li>${/Android/i.test(navigator.userAgent) ? `<a href="ntfy://ntfy.sh/${topic}?display=${encodeURIComponent(name)}">Tap here to subscribe</a>, or press + and enter this name:` : 'In the app, press + and enter this name:'}<div class="row" style="margin-top:6px"><code>${topic}</code><button class="btn sm" data-act="copy" data-t="${topic}">Copy</button></div></li></ol>`;

/* ---------- Setup ---------- */
function setupView() {
  const s = db.settings, n = (k, label, hint, o = {}) => `<label class="f">${label}<input data-ch="set" data-k="${k}" inputmode="decimal" value="${s[k] ?? ''}" ${o.ph ? `placeholder="${o.ph}"` : ''}>${hint ? `<span class="hint">${hint}</span>` : ''}</label>`, has = document.documentElement.dataset.helper;
  return `<h1>Setup</h1><div class="two"><div class="stack">
<section class="box stack"><h2>You</h2><div class="grid2"><label class="f">Country<select data-ch="region">${Object.entries(REGION_NAME).map(([k, v]) => `<option value="${k}" ${k === s.region ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label class="f">Currency<select data-ch="currency">${['USD', 'AUD', 'NZD', 'CAD', 'GBP', 'EUR'].map(c => `<option ${c === s.currency ? 'selected' : ''}>${c}</option>`).join('')}</select></label></div>${s.currency !== 'USD' ? `<p class="small mute">TCGplayer prices are in US dollars. They’re converted at ${meta.fx[s.currency] ? `1 USD = ${meta.fx[s.currency].toFixed(2)} ${s.currency}` : 'today’s rate'}.</p>` : ''}</section>
<section class="box stack"><h2>Your offers</h2><p class="small mute">Percent of market price.</p><div class="grid3">${n('open', 'Open at')}${n('target', 'Aim for')}${n('max', 'Stop at')}</div><div class="grid3">${n('upTo', 'Alert me up to')}</div><p class="small mute">The Marketplace helper alerts you to listings priced up to this much of market, with an offer ready to review.</p><details><summary>Condition and bulk</summary><p class="small mute">How much of the Near Mint price a card is worth. These are rough guides, so set your own.</p><div class="grid3" style="margin-top:10px">${CONDITIONS.slice(1).map(k => `<label class="f">${COND[k]} %<input data-ch="cond-set" data-k="${k}" inputmode="decimal" value="${Math.round(s.cond[k] * 100)}"></label>`).join('')}${n('bulk', 'Bulk, each')}</div></details></section>
<section class="box stack"><h2>Selling costs</h2><p class="small mute">Used for estimates when a file doesn’t include the real fees. ${s.region === 'AU' ? 'These start at Australian rates: eBay Pro Starter, Shopify Basic and a large letter. Selling on eBay is free if you’ve sold $25,000 or less there in the past 12 months. If that’s you, set both eBay numbers to 0.' : 'These start at typical US rates, so change them to match yours.'}</p><div class="grid2">${n('feePct', 'eBay fee %')}${n('feeFixed', 'eBay fee per order')}${n('shopPct', 'Shopify payment fee %')}${n('shopFixed', 'Shopify fee per order')}${n('post', 'Postage per order')}</div></section>
<section class="box stack"><h2>Your data</h2><p class="small">Everything you enter stays in this browser. Only feedback you choose to send leaves it, so your numbers won’t show up on your other devices. Make a backup now and then.</p><div class="row"><button class="btn" data-act="backup">Save a backup</button><label class="btn" tabindex="0">Restore a backup<input type="file" accept=".json,application/json" data-ch="restore" hidden></label><button class="link bad" data-act="wipe">Erase everything</button></div></section></div>
<div class="stack"><section class="box stack" id="setup-helper"><div class="row between"><h2>Marketplace helper</h2>${has ? '<span class="tag g">Installed</span>' : ''}</div><p>Shows what each card is worth on Facebook Marketplace as you scroll, and marks the ones in your price range. Works in Chrome, Edge or Brave on a computer.</p>
<a class="btn main" style="justify-self:start" href="card-counter-extension.zip" download>Download the helper</a>
<ol class="steps"><li>Unzip the file and keep the folder somewhere safe.</li><li>Go to <code>chrome://extensions</code> <button class="btn sm" data-act="copy" data-t="chrome://extensions">Copy</button> and turn on <b>Developer mode</b>, top right.</li><li>Press <b>Load unpacked</b> and choose the folder.</li><li>Search Marketplace for “pokemon cards”. Prices appear on the photos.</li></ol>
<details><summary>Get alerts for new listings</summary><div class="stack"><p class="small">The safest way is Facebook’s own: search Marketplace, then turn on the notification bell for that search. When one arrives, open it on your computer or paste it into Deals.</p><p class="small">The helper can also recheck a search for you while your computer is on. Click its icon on a search page and press <b>Keep checking this search</b>. Facebook’s rules don’t allow automated browsing, so it could limit your account. It’s off unless you turn it on.</p></div></details>
<p class="small mute">Card Counter writes the messages and you send them. The helper never contacts a seller or buys anything.</p></section>
<section class="box stack gap8"><h2>Where prices come from</h2><p class="small">Card prices are TCGplayer market prices, collected daily by <a href="https://tcgcsv.com" target="_blank" rel="noopener noreferrer">TCGCSV</a>${meta.updated ? `. Last updated ${new Date(meta.updated).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}, ${((meta.counts?.en || 0) + (meta.counts?.ja || 0)).toLocaleString('en-US')} Pokémon cards and sealed products` : ''}. They’re for Near Mint, ungraded cards sold in the US, so check eBay sold prices before you spend a lot.</p><p class="small mute">Card Counter isn’t connected to Pokémon, TCGplayer, Facebook, eBay, Shopify or SortSwift.</p></section></div></div>`;
}

/* ---------- dialogs ---------- */
let answer = null;
function open(html) { dlg.innerHTML = `<form method="dialog">${html}</form>`; if (!dlg.open) dlg.showModal(); }
const ask = html => new Promise(res => { answer = res; dlg.returnValue = ''; open(html); });
dlg.addEventListener('close', () => { const f = dlg.querySelector('form'), v = dlg.returnValue; const data = f ? Object.fromEntries(new FormData(f)) : {}; dlg.innerHTML = ''; const a = answer; answer = null; a?.(v ? data : null); });
const go = (label = 'Save') => `<div class="row"><button class="btn main" value="ok">${label}</button><button class="btn" value="" formnovalidate>Cancel</button></div>`;
const fld = (name, label, o = {}) => `<label class="f">${label}<input name="${name}" ${o.type ? `type="${o.type}"` : ''} ${o.num ? 'inputmode="decimal" pattern="[0-9.,$£€\\s\\-]*"' : ''} value="${esc(o.v ?? '')}" ${o.req ? 'required' : ''} autocomplete="off" placeholder="${esc(o.ph || '')}">${o.hint ? `<span class="hint">${o.hint}</span>` : ''}</label>`;
const val = s => { const n = Number(String(s ?? '').replace(/[^0-9.\-]/g, '')); return String(s ?? '').trim() === '' || !Number.isFinite(n) ? null : n; };
const stockSel = (id, label = 'From your stock') => { const l = db.stock.filter(s => s.qty > 0); return l.length ? `<label class="f">${label}<select name="stock"><option value="">Not in my list</option>${l.map(s => `<option value="${s.id}" ${s.id === id ? 'selected' : ''}>${esc(s.name)}${s.condition ? ` (${esc(s.condition)})` : ''}: ${s.qty} left${s.cost != null ? `, ${$m(s.cost, { cents: true })} each` : ''}</option>`).join('')}</select></label>` : ''; };

/* ---------- actions ---------- */
const acts = {
  'demo-on'() { mine = db; db = exampleDb(tidy({ settings: mine.settings })); demo = true; render(); scrollTo(0, 0); },
  'demo-off'() { demoOff(); render(); },
  try(b) { const e = EXAMPLES[b.dataset.i]; startDeal(e.text, e.ask == null ? '' : String(Math.round(e.ask * (meta.fx[db.settings.currency] || 1) / 5) * 5)); },
  edit() { ui.edit = true; ui.text = db.draft.text; ui.ask = db.draft.ask ?? ''; render(); }, 'edit-cancel'() { ui.edit = false; ui.text = ui.ask = ''; render(); },
  new() { const d = db.draft; undoable('Started a new deal', () => { db.draft = null; ui.text = ui.ask = ''; }); },
  photos() { open(`<h2>Turn photos into a list</h2><p>Any AI chat that reads photos can do this. Send it the photos with this message, then paste its list back here.</p><pre class="prompt">${esc(PROMPT)}</pre><div class="row"><button class="btn main" type="button" data-act="copy-prompt">Copy the message</button><a class="btn" href="https://chatgpt.com" target="_blank" rel="noopener noreferrer">ChatGPT</a><a class="btn" href="https://claude.ai" target="_blank" rel="noopener noreferrer">Claude</a><a class="btn" href="https://grok.com" target="_blank" rel="noopener noreferrer">Grok</a></div><p class="small mute">AI can misread small numbers. Check the card pictures here match the ones in the photos.</p><div class="row"><button class="btn" value="">Done</button></div>`); },
  'copy-prompt'() { copy(PROMPT); }, copy(b) { copy(b.dataset.t); }, close() { dlg.close(''); },
  search(b) { searchDialog(+b.dataset.i); }, 'add-line'() { searchDialog(-1); },
  pick(b) { const c = index.byId.get(+b.dataset.id), i = +b.dataset.i; if (i === -1) db.draft.lines.push({ text: `${c.name} ${c.number}`.trim(), qty: 1, status: 'exact', options: [], cardId: c.id, finish: pickFinish(c), condition: 'NM', conditionSaid: false }); else { const l = db.draft.lines[i]; Object.assign(l, { cardId: c.id, finish: pickFinish(c, l.flags), status: 'exact', manual: null }); delete l.sales; } if (dlg.open) dlg.close(''); save(); render(); },
  'more-opts'(b) { ui.picking = +b.dataset.i; render(); },
  async paste() { let t = ''; try { t = (await navigator.clipboard.readText()).trim(); } catch { /* not allowed in this browser */ } if (!t) { $('[name=text]')?.focus(); return toast('Paste it into the box, then press Price it.'); } takeShare({ text: t }); },
  async sales(b) {
    const l = db.draft.lines[+b.dataset.i], c = cardOf(l), q = encodeURIComponent(soldSearch(c, l.text));
    const done = ask(`<h2>Use recent sales</h2><p>${esc(l.grade || '')} ${esc(lineName(l).name.replace(l.grade || '\0', ''))}</p><ol class="steps small"><li>Find the card on <a href="https://www.pricecharting.com/search-products?type=prices&q=${q}" target="_blank" rel="noopener noreferrer">PriceCharting</a> and open the sales for its grade.</li><li>Copy the list of sales.</li><li>Paste it here. The last 10 are averaged.</li></ol><label class="f">Recent sales<textarea name="sales" rows="5" placeholder="2026-12-28  Charizard ex #199 PSA 10  $312.50"></textarea></label><label class="f">Prices are in<select name="cur">${['USD', 'AUD', 'NZD', 'CAD', 'GBP', 'EUR'].map(k => `<option>${k}</option>`).join('')}</select></label><p id="sales-sum" role="status"></p>${go('Use this price')}`);
    let r = null; const read = e => { if (e.target.name === 'cur') e.target.dataset.set = 1; showSales(); r = salesSummary(); }; dlg.querySelector('form').addEventListener('input', read);
    if (!await done) return; if (!r) return toast('I can’t see any prices in that.');
    l.manual = Math.round(r.average * 100) / 100; l.sales = { n: r.n, low: r.low, high: r.high }; delete db.draft.pct; save(); render(); toast('Priced from recent sales');
  },
  'sales-off'(b) { const l = db.draft.lines[+b.dataset.i]; l.manual = null; delete l.sales; delete db.draft.pct; save(); render(); },
  'ln-del'(b) { undoable('Card removed', () => db.draft.lines.splice(+b.dataset.i, 1)); },
  async sent(b) { const text = $('#msg').value.trim(), d = db.draft; if (!text) return; const ok = await copy(text, 'Copied. Paste it to the seller.'); if (ok && b.dataset.kind === 'offer' && d.url) { const w = window.open(d.url, '_blank'); if (w) w.opener = null; } delete d.pct; d.turns.push({ who: 'me', text, price: b.dataset.kind === 'walk' ? null : parsePrice(text) }); save(); render(); },
  'ask-photos'() { const text = 'Could you send clear photos of the front and back, close up on the corners and edges? Any creases, dents or scratches I should know about?'; copy(text, 'Copied. Paste it to the seller.'); db.draft.turns.push({ who: 'me', text, price: null }); save(); render(); },
  'turn-undo'() { db.draft.turns.pop(); save(); render(); },
  async bought(b) {
    const d = db.draft, m = mathOf(d), lost = m.vals.filter(v => v == null).length;
    const r = await ask(`<h2>Bought it</h2><p>The cards go into your stock, with the price split by what each one is worth.</p>${lost ? `<p class="note w">${plural(lost, 'line has', 'lines have')} no value yet, so ${lost === 1 ? 'it' : 'they'} will be recorded as costing nothing.</p>` : ''}<div class="grid2">${fld('paid', 'What you paid', { num: true, req: true, v: b.dataset.p ?? d.turns.filter(t => t.price != null).at(-1)?.price ?? '' })}${fld('date', 'Date', { type: 'date', v: today() })}</div>${go('Add to stock')}`);
    const paid = r && val(r.paid); if (!r) return; if (paid == null || paid < 0) return toast('Type what you paid.');
    undoable('Added to your stock', () => { buyDeal(db, d, paid, m.vals, d.lines.map(lineName), r.date || today()); stash('bought', { paid }); });
  },
  'save-deal'() { stash('open'); save(); render(); toast('Saved'); }, pass() { undoable('Marked as passed', () => stash('passed')); },
  'deal-open'(b) { const d = db.deals.find(x => x.id === b.dataset.id); if (db.draft) stash('open'); db.draft = structuredClone(d); ui.edit = false; save(); render(); scrollTo(0, 0); },
  'deal-del'(b) { undoable('Deal removed', () => { db.deals = db.deals.filter(x => x.id !== b.dataset.id); }); },
  period(b) { ui.period = b.dataset.p; render(); }, book(b) { ui.book = b.dataset.b; ui.more = 25; ui.fix = false; render(); }, more() { ui.more += 50; render(); }, 'all-sales'() { ui.allSales = true; render(); },
  'fix-costs'() { ui.book = 'sales'; ui.fix = true; render(); view.querySelector('.tb')?.scrollIntoView({ block: 'center' }); },
  async cost(b) {
    const s = db.sales.find(x => x.id === b.dataset.id), r = await ask(`<h2>What did it cost you?</h2><p>${esc(s.name)}</p>${stockSel(null, 'Take it from your stock')}${fld('cost', `Or type what you paid${s.qty > 1 ? ` for all ${s.qty}` : ''}`, { num: true, v: s.stockId ? '' : s.cost ?? '' })}${go()}`); if (!r) return;
    const it = r.stock && db.stock.find(x => x.id === r.stock);
    if (it) { if (it.cost == null) return toast('That stock item has no cost yet. Add it under Stock first.'); if (it.qty < s.qty) return toast(`Only ${it.qty} of those left in stock.`); if (s.stockId) unlinkSale(s, db.stock); linkSale(s, it); }
    else if (val(r.cost) != null) { if (s.stockId) unlinkSale(s, db.stock); s.cost = val(r.cost); } else return;
    save(); render(); toast('Cost saved');
  },
  async 'add-sale'() {
    const s = db.settings, r = await ask(`<h2>Add a sale</h2>${stockSel()}${fld('name', 'Card', { ph: 'Fills in from stock if you leave it empty' })}<div class="grid2">${fld('price', 'Sold for', { num: true, req: true })}${fld('ship', 'Postage they paid you', { num: true })}${fld('fees', 'Selling fees', { num: true, ph: 'Estimated if empty' })}${fld('post', 'Postage you paid', { num: true })}${fld('qty', 'How many', { type: 'number', v: 1 })}${fld('date', 'Date', { type: 'date', v: today() })}</div><label class="f">Where<select name="source"><option>eBay</option><option>Shopify</option><option>Marketplace</option><option>In person</option><option>Other</option></select></label>${go('Add sale')}`); if (!r) return;
    const it = db.stock.find(x => x.id === r.stock), price = val(r.price); if (price == null) return toast('Type what it sold for.'); if (!it && !r.name.trim()) return toast('Type a card name, or pick one from your stock.');
    const ship = val(r.ship) || 0, free = /Marketplace|person/.test(r.source), shop = r.source === 'Shopify', est = (price + ship) * (shop ? s.shopPct : s.feePct) / 100 + (shop ? s.shopFixed : s.feeFixed);
    const sale = { id: uid(), ref: `hand:${uid()}`, source: r.source, date: r.date || today(), name: r.name.trim() || it.name, qty: Math.max(1, Math.round(val(r.qty) || 1)), price, ship, fees: val(r.fees) ?? (free ? 0 : est), feesEstimated: val(r.fees) == null && !free, post: val(r.post), cost: null };
    if (it && !linkSale(sale, it)) toast(it.cost == null ? 'Sale added. That card has no cost yet.' : `Sale added, but only ${it.qty} in stock, so add the cost by hand.`); else toast('Sale added');
    db.sales.push(sale); ui.book = 'sales'; save(); render();
  },
  async 'add-stock'() { const r = await ask(`<h2>Add cards</h2>${fld('name', 'Card', { req: true, ph: 'Umbreon VMAX 215/203' })}<div class="grid2">${fld('qty', 'How many', { type: 'number', v: 1 })}${fld('cost', 'Paid each', { num: true })}</div><label class="f">Condition<select name="condition">${CONDITIONS.map(c => `<option value="${c}">${COND[c]}</option>`).join('')}</select></label>${go('Add')}`); if (!r?.name.trim()) return; db.stock.push({ id: uid(), name: r.name.trim(), set: '', condition: r.condition, qty: Math.max(1, Math.round(val(r.qty) || 1)), cost: val(r.cost), source: 'Added by hand', bought: today() }); ui.book = 'stock'; save(); render(); toast('Added'); },
  async 'add-exp'() { const r = await ask(`<h2>Add a cost</h2><label class="f">What for<select name="kind"><option value="supplies">Supplies</option><option value="post">Postage</option><option value="fee">Fees</option><option value="other">Other</option></select></label><div class="grid2">${fld('amount', 'Amount', { num: true, req: true })}${fld('date', 'Date', { type: 'date', v: today() })}</div>${fld('note', 'Note')}${go('Add')}`); const a = r && val(r.amount); if (a == null) return; db.expenses.push({ id: uid(), ref: `hand:${uid()}`, kind: r.kind, amount: a, date: r.date || today(), note: r.note }); ui.book = 'costs'; save(); render(); toast('Added'); },
  async 'edit-stock'(b) { const s = db.stock.find(x => x.id === b.dataset.id), r = await ask(`<h2>${esc(s.name)}</h2><div class="grid2">${fld('qty', 'How many', { type: 'number', v: s.qty })}${fld('cost', 'Paid each', { num: true, v: s.cost == null ? '' : +s.cost.toFixed(2) })}</div><p class="small mute">Set it to 0 to take it off the list.</p>${go()}`); if (!r) return; const q = val(r.qty); s.qty = Math.max(0, Math.round(q ?? s.qty)); const c = val(r.cost); if (c == null || s.cost == null || Math.abs(c - s.cost) > 0.005) s.cost = c; save(); render(); toast('Saved'); },
  'del-sale'(b) { undoable('Sale removed', () => { const s = db.sales.find(x => x.id === b.dataset.id); if (s.stockId) unlinkSale(s, db.stock); db.sales = db.sales.filter(x => x !== s); }); },
  'del-exp'(b) { undoable('Cost removed', () => { db.expenses = db.expenses.filter(x => x.id !== b.dataset.id); }); },
  async 'set-start'() { const s = db.settings, r = await ask(`<h2>What you can spend</h2><p>Your starting money, plus profit so far, minus what’s sitting in unsold cards.</p><div class="grid2">${fld('start', 'Money you started with', { num: true, v: s.start ?? '', hint: 'Include cash you’ve added since' })}${fld('reserve', 'Always keep back', { num: true, v: s.reserve || '', hint: 'For bills and tax' })}</div>${go()}`); if (!r) return; s.start = val(r.start); s.reserve = val(r.reserve) || 0; save(); render(); },
  csv() { const R = { sales: () => [['Date', 'Card', 'Where', 'Quantity', 'Sold for', 'Postage charged', 'Card cost', 'Fees', 'Fees estimated', 'Postage paid', 'Order'], ...db.sales.map(s => [s.date, s.name, s.source, s.qty, s.price?.toFixed(2), (s.ship || 0).toFixed(2), s.cost?.toFixed(2), s.fees?.toFixed(2), s.feesEstimated ? 'yes' : 'no', s.post?.toFixed(2), s.order])], stock: () => [['Card', 'Set', 'Condition', 'Quantity', 'Paid each', 'Source'], ...db.stock.filter(s => s.qty > 0).map(s => [s.name, s.set, s.condition, s.qty, s.cost?.toFixed(2), s.source])], costs: () => [['Date', 'Type', 'Amount', 'Note'], ...db.expenses.map(e => [e.date, EXP[e.kind], e.amount.toFixed(2), e.note])] }; download(`card-counter-${ui.book}.csv`, toCSV(R[ui.book]()), 'text/csv'); },
  backup() { download(`card-counter-backup-${today()}.json`, JSON.stringify(mine === db || demo ? mine : db), 'application/json'); toast('Backup saved'); },
  async wipe() { if (await ask('<h2>Erase everything?</h2><p>Your deals, stock, sales and settings in this browser will be gone. Save a backup first if you might want them.</p><div class="row"><button class="btn main" value="ok">Erase everything</button><button class="btn" value="">Keep it</button></div>')) { demo = false; db = mine = blank(); save(); render(); toast('Erased'); } },
};
/* ---------- Feedback: talk or type, sent only from a personal link ---------- */
const FB = 'card-counter:feedback', Speech = window.SpeechRecognition || window.webkitSpeechRecognition; let rec = null, sending = false;
const draftNote = v => { try { if (v === undefined) return localStorage.getItem(FB) || ''; v ? localStorage.setItem(FB, v) : localStorage.removeItem(FB); } catch { /* private mode */ } return ''; };
function hush() { const r = rec; rec = null; if (r) { r.onend = r.onresult = r.onerror = null; try { r.stop(); } catch { /* already stopped */ } } const b = $('#talk'); if (b) { b.setAttribute('aria-pressed', 'false'); b.lastChild.textContent = $('#note').value ? 'Keep talking' : 'Start talking'; $('#heard').textContent = ''; } }
function listen() {
  const box = $('#note'), say = t => { if ($('#heard')) $('#heard').textContent = t; }; let base = box.value.trim(), quick = 0, began = 0;
  const r = rec = new Speech(); r.lang = navigator.language || 'en-US'; r.interimResults = true; r.continuous = !/Android/i.test(navigator.userAgent); // Android repeats itself in continuous mode
  r.onresult = e => { const t = [...e.results].map(x => x[0].transcript.trim()).filter(Boolean).join(' '); box.value = [base, t].filter(Boolean).join(' ').slice(0, MAX_CHARS); box.scrollTop = box.scrollHeight; draftNote(box.value); };
  r.onerror = e => { if (e.error === 'no-speech' || e.error === 'aborted') return; hush(); say(e.error === 'not-allowed' ? 'The microphone is blocked for this site. Type here, or use the microphone on your keyboard.' : 'Voice isn’t working in this browser. Type here, or use the microphone on your keyboard.'); };
  r.onend = () => { if (rec !== r) return; base = box.value.trim(); quick = Date.now() - began < 500 ? quick + 1 : 0; if (quick > 3) { hush(); return say('Voice keeps stopping. Type here, or use the microphone on your keyboard.'); } go2(); };
  const go2 = () => { began = Date.now(); try { r.start(); } catch { hush(); } };
  $('#talk').setAttribute('aria-pressed', 'true'); $('#talk').lastChild.textContent = 'Stop'; say('Listening. Take your time, pauses are fine.'); go2();
}
const HOOK = 'card-counter:hook', LAST = 'card-counter:last-note', SEEN = 'card-counter:seen', keep = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* private mode */ } return null; };
const hook = () => { const c = keep(HOOK); return c && hookFrom(c); }, myLink = () => `${location.origin}${location.pathname}#friend=${codeFrom(hook())}`;
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window, showFeedback = () => { $('.fb').hidden = !hook() && !standalone; };
// Some browsers never answer a subscribe request, so give up after 10 seconds instead of leaving the person stuck.
const pushAddress = () => Promise.race([subscribe(), new Promise((_, no) => setTimeout(no, 10000, new Error('push timed out')))]);
async function subscribe() {
  const reg = await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready;
  const key = Uint8Array.from(atob(PUSH_KEY.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  return (await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })).endpoint;
}
async function deliver(push) {
  const text = draftNote().trim(); if (sending || !text) return; sending = true; dlg.querySelectorAll('button').forEach(b => { b.disabled = true; });
  try {
    // The hook doesn't let a page read its reply, so this only throws when the message couldn't leave. Hence the saved copy.
    await fetch(hook(), { method: 'POST', mode: 'no-cors', referrerPolicy: 'no-referrer', body: JSON.stringify({ app: 'card-counter', id: uid() + uid(), text, page: ui.tab, device: `${navigator.userAgent} ${innerWidth}x${innerHeight} ${db.settings.region}`, ...(push ? { push } : {}) }), signal: AbortSignal.timeout(20000) });
    keep(LAST, text); draftNote(''); sending = false;
    open(`<h2>Sent, thank you!</h2><p>${push ? 'You’ll get one notification when your fixes are live. You can close this page.' : 'Work on it starts now. When something changes, you’ll see a note here the next time you open Card Counter.'}</p><p class="mute">Thought of something else? Send as many as you like.</p><div class="row"><button class="btn main" value="">Done</button></div>`);
  } catch { sending = false; acts.feedback(); $('#heard').textContent = 'That didn’t send. Your notes are saved, so check your connection and try again.'; }
}
Object.assign(acts, {
  feedback() {
    if (!hook()) return open(`<h2>Add your personal link</h2><p>Paste the link you were sent, once, so your feedback reaches the right place.</p><label class="f">Your link<input id="mylink" autocomplete="off" placeholder="https://thombee.github.io/card-counter/#friend=…"></label><p id="heard" class="small warn" role="status"></p><div class="row"><button class="btn main" type="button" data-act="save-link">Continue</button><button class="btn" value="">Not now</button></div>`);
    const last = keep(LAST);
    open(`<h2>Brain dump time</h2><p>Say everything on your mind, in any order. Rambling is good, and small annoyances count. Your notes go straight to being fixed.</p>
<ul class="asks small mute"><li>What were you trying to do?</li><li>What was confusing, slow or wrong?</li><li>Which card or price looked off?</li><li>What would make you use this every day?</li></ul>
${Speech ? '<button class="btn main talk" type="button" id="talk" data-act="talk" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg><span></span>Start talking</button>' : ''}<p id="heard" class="small" role="status">${Speech ? '' : 'Tip: tap the microphone on your keyboard to talk instead of typing.'}</p>
<label class="f">Your notes<textarea id="note" rows="6" maxlength="${MAX_CHARS}" placeholder="${Speech ? 'Your words appear here. You can type too.' : 'Type or dictate anything'}">${esc(draftNote())}</textarea></label>
<div class="row"><button class="btn" type="button" id="send" data-act="send-note">Send it</button><button class="btn" value="">Not now</button>${last && !draftNote() ? '<button class="link small" type="button" data-act="last-note">Bring back my last notes</button>' : ''}</div>
<p class="small mute">Sent with the page you’re on and your browser type. None of your sales or stock is included.${Speech ? ' Your browser turns speech into text, which may use Google or Apple.' : ''}</p>`);
    $('#note').addEventListener('input', e => { if (rec) hush(); draftNote(e.target.value); }); $('#talk')?.focus();
  },
  talk() { rec ? hush() : listen(); }, 'last-note'(b) { $('#note').value = keep(LAST) || ''; draftNote($('#note').value); b.remove(); },
  'save-link'() { const v = $('#mylink').value, c = linkCode(v); if (!c || !hookFrom(c)) { $('#heard').textContent = 'That doesn’t look like your personal link. Copy the whole thing and try again.'; return; } keep(HOOK, c); acts.feedback(); },
  async 'send-note'() {
    hush(); const text = $('#note').value.trim(); if (text.length < 3) { $('#heard').textContent = 'Say or type something first.'; return; } draftNote(text);
    if (canPush && Notification.permission === 'granted') return deliver(await pushAddress().catch(() => null));
    if (canPush && Notification.permission === 'default') return open(`<h2>Want to know when it’s fixed?</h2><p>I can send a notification to this ${/Mobi|Android|iPhone|iPad/.test(navigator.userAgent) ? 'phone' : 'computer'} when the changes from your feedback are live, even if this page is closed.</p>
<ol class="steps"><li>Press the button below.</li><li>Your browser asks if Card Counter can send notifications. Choose <b>Allow</b>.</li></ol><p class="note">You’ll only hear about your fixes. No ads or reminders, and you can turn it off in your browser any time.</p><p id="heard" class="small" role="status"></p>
<div class="stack gap8"><button class="btn main talk" type="button" data-act="notify-yes">Tell me when it’s fixed</button><button class="btn" type="button" data-act="notify-no">No thanks, just send it</button></div>`);
    if (!canPush && isApple && !standalone) return open(`<h2>Want to know when it’s fixed?</h2><p>iPhones and iPads only allow notifications from apps on the Home Screen. It takes a minute:</p>
<ol class="steps"><li>Copy your personal link. <button class="btn sm" type="button" data-act="copy-link">Copy</button></li><li>Tap <b>Share</b>, then <b>Add to Home Screen</b>.</li><li>Open Card Counter from your Home Screen, tap <b>Feedback</b> and paste the link.</li><li>Send your notes there, and choose <b>Allow</b> when asked.</li></ol><p class="note">The Home Screen app starts empty. To bring your deals and sales over, use Save a backup in Setup, then Restore a backup in the app.</p>
<div class="stack gap8"><button class="btn main" type="button" data-act="notify-no">Skip this and send now</button><button class="btn" type="button" data-act="copy-note">Copy my notes to paste there</button></div>`);
    return deliver(null);
  },
  async 'notify-yes'() {
    $('#heard').textContent = 'Choose Allow in the box your browser is showing.'; const p = await Notification.requestPermission();
    if (p === 'granted') { if ($('#heard')) $('#heard').textContent = 'Turning notifications on…'; const to = await pushAddress().catch(() => null); if (to) return deliver(to); if ($('#heard')) { $('#heard').textContent = 'Notifications didn’t turn on in this browser. You can still send your notes, and you’ll see what changed here next time.'; $('[data-act=notify-yes]')?.remove(); } return; }
    if (!$('#heard')) return; $('#heard').textContent = p === 'denied' ? 'Notifications are blocked for this site. To change that, open the icon beside the web address, allow notifications, then try again. Or send without them.' : 'You closed the question. Press the button to see it again, or send without notifications.';
  },
  'notify-no'() { deliver(null); }, 'copy-link'() { copy(myLink()); }, 'copy-note'() { copy(draftNote()); },
  'news-ok'() { keep(SEEN, news[0].id); $('#news').hidden = true; },
});
let news = [];
async function showNews(force) {
  try { news = (await fetch(`updates.json?t=${Date.now()}`, { cache: 'no-store' }).then(r => r.json())).filter(u => u?.id && u.text); } catch { return; }
  const at = keep(SEEN), n = news.findIndex(u => u.id === at); if (!news.length || !hook() && !force) return; const list = news.slice(0, force ? Math.max(n, 1) : n < 0 ? 3 : n); if (!list.length) return;
  $('#news').innerHTML = `<div class="note g"><div><b>New since your last visit</b>${list.map(u => `<div>${esc(u.text)}</div>`).join('')}</div><button class="btn sm" data-act="news-ok">Got it</button></div>`; $('#news').hidden = false;
}
navigator.serviceWorker?.addEventListener('message', e => { if (e.data === 'new') location.reload(); });
dlg.addEventListener('close', () => { if (rec) hush(); });
function demoOff() { db = mine; demo = false; }
const changes = {
  ask(e) { db.draft.ask = parsePrice(e.value) ?? null; }, pct(e) { db.draft.pct = +e.value; }, bulk(e) { db.draft.bulk = Math.max(0, Math.round(+e.value || 0)); },
  qty(e) { db.draft.lines[e.dataset.i].qty = Math.min(999, Math.max(1, Math.round(+e.value || 1))); }, cond(e) { Object.assign(db.draft.lines[e.dataset.i], { condition: e.value, conditionSaid: true }); }, fin(e) { db.draft.lines[e.dataset.i].finish = e.value; }, manual(e) { const l = db.draft.lines[e.dataset.i]; l.manual = parsePrice(e.value); delete l.sales; },
  supreg(e) { db.settings.supRegion = e.value; }, maxpack(e) { db.settings.maxPack = +e.value; }, kit(e) { db.kit[e.dataset.k] = val(e.value) ?? undefined; }, orders(e) { db.settings.orders = Math.max(0, Math.round(val(e.value) ?? 0)); },
  region(e) { db.settings = moveCosts(db.settings, e.value); db.settings.region = e.value; db.settings.currency = REGION_CUR[e.value]; delete db.settings.supRegion; }, currency(e) { db.settings.currency = e.value; },
  set(e) { const k = e.dataset.k, v = val(e.value); if (v == null || v < 0) return toast('Type a number.'); const s = db.settings, n = { ...s, [k]: v }; if (k === 'upTo' && !(v >= s.max && v <= 300)) return toast(`Use a number from ${s.max} to 300.`); if (['open', 'target', 'max'].includes(k) && !(n.open <= n.target && n.target <= n.max && n.max <= 100 && n.open > 0)) return toast('Keep them in order: open, aim, stop, up to 100.'); if (k === 'max' && s.upTo < v) s.upTo = v; s[k] = v; toast('Saved'); },
  'cond-set'(e) { const v = val(e.value); if (v == null || v < 1 || v > 100) return toast('Use a number from 1 to 100.'); db.settings.cond[e.dataset.k] = v / 100; toast('Saved'); },
  file(e) { importFiles([...e.files]); return false; },
  async restore(e) { try { const d = JSON.parse(await e.files[0].text()); if (d.v !== 1 || !d.settings || !Array.isArray(d.sales) || !Array.isArray(d.stock) || !Array.isArray(d.expenses) || !Array.isArray(d.deals)) throw 0; demo = false; const before = JSON.stringify(mine); db = mine = tidy(d); save(); render(); toast('Backup restored', () => { db = mine = JSON.parse(before); save(); render(); }); } catch { toast('That isn’t a Card Counter backup.'); } return false; },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && acts[b.dataset.act]) { if (b.type !== 'submit' || !b.closest('dialog') || b.dataset.act) e.preventDefault(); acts[b.dataset.act](b); } });
document.addEventListener('click', e => { const d = e.target.closest('#guide summary')?.parentElement; if (d) keep('card-counter:guide', d.open ? 'closed' : 'open'); }); // d.open is still the old state here
document.addEventListener('change', e => { const h = changes[e.target.dataset?.ch]; if (!h) return; const r = h(e.target); if (r === false || r instanceof Promise) return; save(); keepFocus(render); });
document.addEventListener('submit', e => { const f = e.target.dataset.form; if (!f) return; e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); if (f === 'price' && d.text.trim()) startDeal(d.text, d.ask); if (f === 'reply' && d.r.trim()) { delete db.draft.pct; db.draft.turns.push(readReply(d.r.trim())); save(); render(); } });
document.addEventListener('error', e => { if (e.target.dataset?.fallback !== undefined) { const p = document.createElement('div'); p.className = 'ph'; p.textContent = '?'; e.target.replaceWith(p); } }, true);
document.addEventListener('input', e => {
  const btn = $('[data-act=sent][data-kind=offer]');
  if (e.target.dataset.ch === 'pct') { db.draft.pct = +e.target.value; const n = nextFor(db.draft); $('#offer-amt').textContent = $m(n.price); $('#offer-pct').textContent = `${n.range.at}% of market`; $('#offer-note').textContent = offerNote(n.range.at, db.settings); $('#msg').value = n.text; btn.textContent = `Offer ${$m(n.price)}`; e.target.setAttribute('aria-valuetext', `${$m(n.price)}, ${n.range.at}% of market`); }
  if (e.target.id === 'msg' && btn) { const p = parsePrice(e.target.value); btn.textContent = p == null ? 'Copy, I’ll send it' : `Offer ${$m(p)}`; }
   if (e.target.name === 'text' && e.target.closest('[data-form=price]')) ui.text = e.target.value; if (e.target.name === 'ask' && e.target.closest('[data-form=price]')) ui.ask = e.target.value; });
for (const t of ['dragover', 'dragleave', 'drop']) document.addEventListener(t, e => { const d = e.target.closest?.('#drop'); if (ui.tab === 'profit') e.preventDefault(); d?.classList.toggle('on', t === 'dragover'); if (t === 'drop' && d) importFiles([...e.dataTransfer.files]); });
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('label.btn')) { e.preventDefault(); e.target.querySelector('input')?.click(); } });
window.addEventListener('storage', e => { if (e.key === KEY && !demo && e.newValue) { db = mine = tidy(JSON.parse(e.newValue)); if (!view.contains(document.activeElement)) render(); } });

/* A re-render replaces the page, so put the cursor back where it was. */
function keepFocus(fn) { requestAnimationFrame(() => { const a = document.activeElement, sel = a && view.contains(a) ? a.dataset.ch ? `[data-ch="${a.dataset.ch}"]${a.dataset.i ? `[data-i="${a.dataset.i}"]` : ''}${a.dataset.k ? `[data-k="${a.dataset.k}"]` : ''}` : a.dataset.act ? `[data-act="${a.dataset.act}"]${a.dataset.i ? `[data-i="${a.dataset.i}"]` : ''}` : a.name ? `[name="${a.name}"]` : a.id ? `#${a.id}` : null : null; fn(); if (sel) view.querySelector(sel)?.focus({ preventScroll: true }); }); }
function render() {
  $('#demo').hidden = !demo; document.querySelectorAll('nav a').forEach(a => a.dataset.tab === ui.tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (ui.tab === 'deals' && (db.draft || db.deals.length) && !index) { view.innerHTML = loadErr ? '<p class="note b">Card prices didn’t load. Check your connection and refresh.</p>' : '<p class="wait">Loading today’s prices…</p>'; if (!loadErr) needCards(wantsJa(JSON.stringify([db.draft, ...db.deals]?.map(d => d?.text)))).then(render, () => { loadErr = true; render(); }); return; }
  view.innerHTML = { deals: dealsView, profit: profitView, supplies: suppliesView, setup: setupView }[ui.tab]();
}
function route() {
  const code = linkCode(location.hash); if (code) { if (hookFrom(code)) { keep(HOOK, code); toast('Your personal link works. Tap Feedback any time.'); } history.replaceState(null, '', '#deals'); } showFeedback();
  if (location.hash === '#new') { history.replaceState(null, '', '#deals'); showNews(true); }
  const got = Object.fromEntries(['title', 'text', 'url'].map(k => [k, new URLSearchParams(location.search).get(k)]).filter(x => x[1])); if (Object.keys(got).length) { history.replaceState(null, '', `${location.pathname}#deals`); return void takeShare(got); }
  let h = ''; try { h = decodeURIComponent(location.hash.slice(1)); } catch { /* a broken link just opens Deals */ }
  if (h.startsWith('share=')) { history.replaceState(null, '', '#deals'); try { return void takeShare(JSON.parse(h.slice(6))); } catch { /* a broken link just opens Deals */ } }
  if (h.startsWith('deal=')) { history.replaceState(null, '', '#deals'); ui.tab = 'deals'; try { const d = JSON.parse(h.slice(5)); if (db.draft) stashQuiet(); ui.edit = false; const url = listingUrl(d.url); if (typeof d.text === 'string') return void startDeal(d.text.slice(0, 5000), d.ask == null ? '' : String(d.ask), url); } catch { /* a broken link just opens Deals */ } }
  const [t, sub] = h.split('-'); ui.tab = ['deals', 'profit', 'supplies', 'setup'].includes(t) ? t : 'deals'; render();
  if (sub) document.getElementById(h)?.scrollIntoView(); else scrollTo(0, 0);
}
function stashQuiet() { const d = db.draft; const i = db.deals.findIndex(x => x.id === d.id), rec = { ...d, status: 'open', title: d.lines[0]?.text || plural(d.bulk, 'bulk card'), market: null }; if (index) { const m = mathOf(d); rec.title = dealName(d); rec.market = m.market; } if (i >= 0) db.deals[i] = { ...rec, market: rec.market ?? db.deals[i].market }; else db.deals.push(rec); db.draft = null; }
window.addEventListener('hashchange', route); route(); if ($('#news').hidden) showNews(false);
needCards(false).then(() => ui.tab === 'setup' && !view.contains(document.activeElement) && render(), () => {});
get('supplies.json').then(s => { supplies = s; }, () => { supErr = true; }).then(() => ui.tab === 'supplies' && render());
new MutationObserver(() => ui.tab === 'setup' && render()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-helper'] });
navigator.serviceWorker?.register('sw.js').catch(() => {}); // keeps a shared listing on the phone instead of sending it to the web server
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
