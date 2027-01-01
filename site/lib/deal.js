// Reads a listing or a card list, prices it, and works out what to offer.
import { isLot, pickFinish, readCondition } from './match.js';

export const DEFAULTS = { currency: 'USD', open: 70, target: 70, max: 75, upTo: 120, offerV: 2, bulk: 0.02, feePct: 13.25, feeFixed: 0.4, post: 1.5, cond: { NM: 1, LP: 0.85, MP: 0.7, HP: 0.5, DMG: 0.3 } };
/** Opening offers used to start at 65%. Moves anyone still on those starting numbers to 70%, once, and leaves numbers they chose alone. */
export const moveOffers = s => s.offerV ? s : { ...s, offerV: 2, ...(s.open === 65 && s.target === 70 && s.max === 75 ? { open: 70 } : {}) };
export const CONDITIONS = ['NM', 'LP', 'MP', 'HP', 'DMG'];
const SYMBOL = { AUD: '$', USD: '$', CAD: '$', NZD: '$', GBP: '£', EUR: '€' };
export const money = (n, cur = 'USD', { cents } = {}) => {
  if (n == null || !Number.isFinite(n)) return '–';
  const c = cents ?? (Math.abs(n) < 100 && Math.abs(n % 1) > 0.004);
  return `${n < 0 ? '−' : ''}${SYMBOL[cur] || '$'}${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: c ? 2 : 0, maximumFractionDigits: c ? 2 : 0 })}`;
};
export function parsePrice(s) {
  const m = /(?:AU|US|NZ|CA|A|C)?[$£€]\s*(\d{1,3}(?:[, ]\d{3})+|\d+)(\.\d{1,2})?\s*(k\b)?/i.exec(s) || /^\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?\s*(k\b)?\s*$/i.exec(s);
  return m ? Number(m[1].replace(/[, ]/g, '') + (m[2] || '')) * (m[3] ? 1000 : 1) : null;
}
const SKIP = /^(listed\b|condition\b|details\b|description\b|message\b|send\b|save\b|share\b|seller (information|details)|see (more|less|translation)|marketplace|location is approximate|joined facebook|hello, is this|is this (still )?available|used\b.{0,20}$|new\b$|today'?s picks|sponsored|https?:|\d+ (km|mi|miles) away|pick ?up|cash only|no (holds|swaps|trades)|(more|other) .{0,12}(available|listings)|price\b.{0,20}$|brand\b|category\b|about this|(hi|hey|hello)\b.{0,12}\bis (this|it)\b|free$|in stock$|\d{1,2}:\d{2}$|[45]g$|.{2,40}\b(nsw|vic|qld|tas)$)/i;
// Lines only a whole copied listing has, as opposed to a typed card list.
const PASTED = /^\s*(listed (\d|a|an|over|about|just|in)\b|details|seller (information|details)|send seller a message|joined facebook)/im;

/** One card per line, or a pasted listing. */
export function parseText(text) {
  const lines = text.split(/\r?\n|;|•/).map(s => s.replace(/^[\s\-*·–]+|\s+$/g, '')).filter(Boolean);
  let ask = null, bulk = 0, tail = null; const items = [];
  for (let line of lines) {
    const only = /^(asking|ask|price|total|firm|obo)?[:\s]*(?:AU|US|NZ|CA|A|C)?[$£€]\s*[\d,.]+k?\s*(aud|usd|nzd|cad|gbp|eur|obo|ono|firm|each|total|neg\w*)?\.?$/i.test(line);
    const shown = /^(?:AU|US|NZ|CA|A|C)?[$£€]\s*[\d,.]+\s*(·.*|(?:AU|US|NZ|CA|A|C)?[$£€]\s*[\d,.]+)$/i.test(line); // "AU$480 · In stock", or a new price beside the old one
    if (only || shown) { ask ??= parsePrice(line); continue; }
    if (SKIP.test(line)) continue;
    const said = /\b(?:asking|ask|want|after|for|price)\s*:?\s*((?:AU|US|A|C)?[$£€]\s*[\d,.]+)/i.exec(line);
    if (said && ask == null) ask = parsePrice(said[1]);
    const b = /(\d[\d,]*)\s*\+?\s*(?:x\s*)?(?:pok[eé]mon\s+)?(?:bulk|commons?|uncommons?|bulk cards)\b/i.exec(line) || /\bbulk\b[^\d]{0,20}(\d[\d,]*)/i.exec(line) || /(\d{3,}|\d{1,3},\d{3})\s*\+?\s*(?:pok[eé]mon\s+)?cards\b/i.exec(line);
    if (b) { bulk += Number(b[1].replace(/,/g, '')); continue; }
    let qty = 1;
    const q = /^(\d{1,3})\s*[x×]\s+/i.exec(line) || /^[x×](\d{1,3})\s+/i.exec(line) || /\s[x×]\s?(\d{1,3})(?=\s|$|,|\))/i.exec(line) || /^\(?(\d{1,2})\)\s+/.exec(line) || /^(\d{1,2})\s+(?=[a-z]{3})/i.exec(line);
    if (q) { qty = Number(q[1]) || 1; line = line.replace(q[0], ' ').trim(); }
    const own = /(?:AU|US|A|C)?[$£€]\s*[\d,.]+\s*$/i.exec(line); if (own) tail = parsePrice(own[0]);
    line = line.replace(/[\-–,|]?\s*(?:asking|ask|for)?\s*(?:AU|US|A|C)?[$£€]\s*[\d,.]+\s*$/i, '').trim();
    if (line.length < 3 || !/[a-z]{2}/i.test(line)) continue;
    items.push({ text: line, qty, condition: readCondition(line) });
  }
  if (ask == null && items.length === 1 && items[0].qty === 1 && !bulk) ask = tail; // one card with its price on the same line
  return { ask, bulk, items };
}

/** Turn text into priced lines. Unsure lines carry no price until a person picks. */
export function priceText(text, index) {
  const p = parseText(text);
  const lines = p.items.map(it => {
    const r = index.find(it.text);
    const card = r.status === 'exact' ? r.card : null;
    return { ...it, status: r.status, grade: r.grade, flags: r.finish, options: r.options.map(c => c.id), cardId: card?.id ?? null, finish: card ? pickFinish(card, r.finish) : null, condition: it.condition || 'NM', conditionSaid: !!it.condition };
  });
  // Prose around a card list matches nothing; keep it out of the way unless it's all there is.
  const pasted = PASTED.test(text) && lines.some(l => l.status !== 'none'), real = lines.filter(l => l.status !== 'none' || !pasted && l.text.split(/\s+/).length <= 9);
  return { ask: p.ask, bulk: p.bulk, lines: real.length ? real : lines.slice(0, 1) };
}

export function lineValue(line, index, s, fx) {
  if (line.manual != null) return line.manual * line.qty;
  const card = line.cardId && index.byId.get(line.cardId); if (!card) return null;
  const usd = card.prices[line.finish] ?? card.prices[pickFinish(card, line.flags)];
  return usd * (s.cond[line.condition] ?? 1) * (fx[s.currency] || 1) * line.qty;
}
export const roundOffer = n => n >= 1000 ? Math.floor(n / 25) * 25 : n >= 100 ? Math.floor(n / 5) * 5 : n >= 20 ? Math.floor(n) : Math.floor(n * 2) / 2;

export function dealMath({ lines, bulk = 0, ask }, index, s, fx) {
  const vals = lines.map(l => lineValue(l, index, s, fx));
  const market = vals.reduce((a, v) => a + (v || 0), 0) + bulk * s.bulk;
  const missing = vals.filter(v => v == null).length;
  const pct = ask != null && market ? ask / market * 100 : null;
  const offers = { open: roundOffer(market * s.open / 100), target: roundOffer(market * s.target / 100), max: roundOffer(market * s.max / 100) };
  const sales = lines.reduce((a, l, i) => a + (vals[i] != null ? l.qty : 0), 0);
  const costs = market * s.feePct / 100 + sales * (s.feeFixed + s.post);
  let verdict = 'none';
  if (market) verdict = ask == null ? 'offer' : pct <= s.target ? 'buy' : pct <= s.max ? 'fair' : pct <= 100 ? 'haggle' : 'over';
  return { vals, market, missing, pct, offers, costs, clear: price => market - costs - price, verdict };
}

/** What to type into PriceCharting. It lists cards by name and the first half of the number, and shows every grade on one page. */
export function soldSearch(card, text = '') {
  const t = card ? `${card.name.replace(/\s*[([].*/, '')} ${card.number || ''}${card.lang === 'ja' ? ' Japanese' : ''}` : text.replace(/\b(psa|cgc|bgs|sgc|ace|tag|beckett)\s*(gem mint|gem|mint|graded)?\s*(10|[1-9](\.5)?)\b|\b(near mint|nm|lp|mp|hp|dmg)\b/gi, ' ');
  return t.replace(/([a-z]{0,4}\d+[a-z]?)\s*\/\s*[a-z]{0,4}\d+/gi, '$1').replace(/(^|\s)0+(?=\d)/g, '$1').replace(/\s+/g, ' ').trim();
}

const LISTING = /^https:\/\/(www|web|m)\.facebook\.com\/(marketplace|share)\//;
export const listingUrl = u => typeof u === 'string' && LISTING.test(u) ? u : null;
/** What another app shared or someone copied -> the listing's words and its link. Facebook often shares only the link. */
export function readShare({ title, text, url } = {}) {
  const all = [title, text, url].filter(s => typeof s === 'string' && s).join('\n').slice(0, 5000), links = all.match(/https?:\/\/\S+/g) || [];
  const lines = all.replace(/https?:\/\/\S+/g, ' ').split(/\r?\n/).map(s => s.trim()).filter(s => s && !/\b(on|from) facebook\b|^facebook$|^marketplace\b/i.test(s));
  const words = [...new Set(lines)].join('\n');
  return { text: /[a-z]{3}/i.test(words) ? words : '', url: links.map(listingUrl).find(Boolean) || null };
}

const MONTH = 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec';
const DATED = new RegExp(`\\b(20\\d\\d)-(\\d\\d)-(\\d\\d)\\b|\\b(\\d{1,2})\\s+(${MONTH})[a-z]*\\.?,?\\s+(20\\d\\d)|\\b(${MONTH})[a-z]*\\.?\\s+(\\d{1,2}),?\\s+(20\\d\\d)|(\\+|\\bwas:?)?\\s*((?:AU|US|NZ|CA|A|C)?\\s?[$£€]\\s*\\d[\\d,]*(?:\\.\\d{1,2})?)(\\s*(?:postage|shipping|delivery))?`, 'gi');
/** The last 10 sales in text copied from PriceCharting or eBay sold. With dates, each date takes the one price after it, so page clutter and postage drop out. */
export function readSales(text, last = 10) {
  const all = []; let date = null;
  for (const m of text.slice(0, 200000).matchAll(DATED)) {
    const mon = m[5] || m[7];
    if (m[1]) date = `${m[1]}-${m[2]}-${m[3]}`;
    else if (mon) date = `${m[6] || m[9]}-${String(MONTH.split('|').indexOf(mon.toLowerCase()) + 1).padStart(2, '0')}-${(m[4] || m[8]).padStart(2, '0')}`;
    else if (!m[10] && !m[12]) { const price = parsePrice(m[11].replace(/\s/g, '')); if (price > 0) { all.push({ date, price }); date = null; } }
  }
  const dated = all.filter(x => x.date), use = (dated.length ? dated.sort((a, b) => b.date.localeCompare(a.date)) : all).slice(0, last), p = use.map(x => x.price);
  const mark = /\b(AU|US|NZ|CA|A|C)\s?\$/i.exec(text)?.[1].toUpperCase();
  const currency = mark ? { AU: 'AUD', A: 'AUD', US: 'USD', NZ: 'NZD', CA: 'CAD', C: 'CAD' }[mark] : /£/.test(text) ? 'GBP' : /€/.test(text) ? 'EUR' : 'USD';
  return p.length ? { n: p.length, average: p.reduce((a, b) => a + b, 0) / p.length, low: Math.min(...p), high: Math.max(...p), currency } : null;
}

/** How far the offer slider goes: never under the last offer, over what they want, or over market. */
export function offerRange({ market, ask, turns = [], price }) {
  const last = Math.max(0, ...turns.filter(t => t.who === 'me' && t.price != null).map(t => t.price)), theirs = turns.filter(t => t.who === 'them' && t.price != null).at(-1)?.price ?? ask;
  let min = 30; if (last) for (min = 1; min < 100 && roundOffer(market * min / 100) <= last;) min++;
  const max = Math.min(100, theirs != null ? Math.ceil(theirs / market * 100) : 100);
  return { min, max, at: Math.min(max, Math.max(min, Math.round(price / market * 100))) };
}

/** The next message to send, given everything the seller has said so far. `chosen` is a price the person picked instead of the suggested one. */
export function nextMessage({ ask, offers, name, turns = [], currency, chosen }) {
  const $ = n => money(n, currency);
  const theirs = turns.filter(t => t.who === 'them' && t.price != null).map(t => t.price);
  const mine = turns.filter(t => t.who === 'me' && t.price != null).map(t => t.price);
  const theirPrice = theirs.length ? theirs.at(-1) : ask;
  const lastOffer = mine.length ? Math.max(...mine) : null;
  const last = turns.filter(t => t.who === 'them').at(-1);
  const thing = name || 'the cards', pick = p => chosen == null ? p : Math.min(Math.max(chosen, lastOffer ?? 0), theirPrice ?? Infinity);
  if (last?.kind === 'yes') { const p = last.price ?? mine.at(-1) ?? theirPrice; return { kind: 'agree', price: p, text: `Great, ${$(p)} it is. When and where suits you for pickup? I'll bring cash.` }; }
  if (theirPrice != null && theirPrice <= (lastOffer ?? 0)) return { kind: 'agree', price: theirPrice, text: `Deal, ${$(theirPrice)} works. When and where suits you for pickup?` };
  if (theirPrice != null && theirPrice <= offers.target && (mine.length || theirPrice <= offers.open)) return { kind: 'agree', price: theirPrice, text: `${$(theirPrice)} works for me. When and where suits you for pickup? I'll bring cash.` };
  if (!mine.length) { const p = pick(theirPrice != null ? Math.min(offers.open, theirPrice) : offers.open); return { kind: 'offer', price: p, text: `Hi, is ${thing} still available? Could you do ${$(p)}? I can pay cash and pick up.` }; }
  if (theirPrice != null && theirs.length && theirPrice <= offers.max) return { kind: 'agree', price: theirPrice, text: `${$(theirPrice)} works for me. When and where suits you for pickup? I'll bring cash.` };
  const ladder = [roundOffer((offers.target + offers.max) / 2), offers.max].filter(p => p > lastOffer);
  if (ladder.length) {
    const p = pick(ladder[0]);
    return { kind: 'offer', price: p, text: mine.length === 1 ? `Thanks for getting back to me. How about ${$(p)}, cash today?` : `I can stretch to ${$(p)} cash and pick up today. That's my best.` };
  }
  return { kind: 'walk', price: null, text: `Thanks for your time. ${$(lastOffer)} is as high as I can go. If it's still here later on, please send me a message.` };
}
export function readReply(text) {
  const price = parsePrice(text) ?? (() => { const m = /\b(\d{2,5})\b(?!\s*(cards|pm|am|km|mi|min))/i.exec(text); return m ? Number(m[1]) : null; })();
  const no = /\b(no|nah|can'?t|cannot|won'?t|not|sorry|lowest|firm|too low)\b/i.test(text);
  const yes = !no && /\b(yes|yep|yeah|yea|ok|okay|sure|deal|done|sounds good|works|sold|that'?s fine|no worries)\b/i.test(text) && !/\b(but|how about|could you|meet me)\b/i.test(text);
  return { who: 'them', text, price, kind: yes ? 'yes' : no && price == null ? 'no' : price != null ? 'counter' : 'other' };
}
export { isLot };
