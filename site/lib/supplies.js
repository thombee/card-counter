// Works out what a supply listing is, how many are in the pack, and whether the price is really low.
import { money } from './deal.js';
export const KINDS = {
  toploader: { name: 'Toploaders', one: 'toploader', search: 'toploader OR title:"top loader"' },
  sleeve: { name: 'Penny sleeves', one: 'sleeve', search: 'title:penny* OR title:soft* OR title:"clear sleeves"' },
  teambag: { name: 'Team bags', one: 'team bag', search: 'team bags' },
  mailer: { name: 'Bubble mailers', one: 'mailer', search: 'bubble mailer' },
  label: { name: 'Shipping labels', one: 'label', search: 'thermal labels' },
};
export function kindOf(title, variant = '') {
  const t = `${title} ${variant}`.toLowerCase();
  if (/display|binder|deck box|\bcase\b|printer|holder for|label holder|stand\b|graded|custom|album|magnetic|sample|for toploaders|booster pack|postcard|ticket|currency|vintage|semi.?rigid/.test(t)) return null;
  if (/top ?load/.test(t)) {
    const pt = [...t.matchAll(/(\d{2,3})\s*pt/g)].map(m => +m[1]);
    if (pt.some(n => n !== 35) || /thick|tobacco|vintage|jumbo|mini|magazine|program|photo|postcard|5"? ?x ?7|8|9"? ?x|11"? ?x|border|gold|coloured|colored/.test(t.replace(/\(?\d+ ?(ct|pack|pc|pcs)\)?/g, '').replace(/2-5\/8|3-3\/4/g, ''))) return null;
    return 'toploader';
  }
  if (/team bag/.test(t)) return 'teambag';
  if (/bubble mailer|padded mailer/.test(t)) return /large|compostable|12\.5|(2[3-9]\d|3\d\d|4\d\d) ?(mm)? ?x|x ?(2[5-9]\d|3\d\d|4\d\d)|(8\.5|9\.5|10\.5|12|14)"? ?x/.test(t) ? null : 'mailer';
  if (/label/.test(t) && /4"? ?x ?6|100 ?(mm)? ?x ?150/.test(t)) return 'label';
  if (/(penny|soft|economical).{0,30}sleeve|sleeve.{0,20}penny/.test(t) && !/11"|8-1|8\.5|5"|thick|tag |jumbo|mini|oversize|perfect|tall|inner|7"|\b[4-9]"? ?x ?\d/.test(t)) return 'sleeve';
  if (/clear sleeves.{0,30}standard size/.test(t)) return 'sleeve';
  return null;
}
// Outside these a "price" is per piece, a deposit, or for something else.
const SANE = { toploader: [0.04, 0.9], sleeve: [0.004, 0.12], teambag: [0.015, 0.25], mailer: [0.08, 1.5], label: [0.012, 0.3] };
export const plausible = (kind, unit) => unit >= SANE[kind][0] && unit <= SANE[kind][1];
export function packCount(...texts) {
  for (const s of texts) { // variant first, then title
    const t = (s || '').toLowerCase().replace(/,(?=\d{3})/g, '');
    const x = /(\d{1,3})\s*x\s*(\d{2,4})\s*(?:ct\b|pcs?\b|pack)/.exec(t);
    if (x) return x[1] * x[2];
    const m = /(\d{2,5})\s*[- ]?(?:ct\b|count|pcs?\b|pieces|pack\b|pk\b|units?\b|labels?\b|sleeves?\b|bags?\b|mailers?\b|stickers\b|\/\s?roll|per (?:pack|roll)|sheets)/.exec(t)
      || /(?:pack of|pk|box of|set of|qty)\s*(\d{2,5})/.exec(t) || /\((\d{2,5})\)/.exec(t);
    if (m) return Number(m[1]);
  }
  return null;
}
/** What one supply costs is typed and shown in the small coin of the store's currency, not the person's own. */
export const smallCoin = cur => cur === 'GBP' ? { name: 'pence', mark: 'p' } : { name: 'cents', mark: 'c' };
export const eachPrice = (n, cur) => n < 1 ? `${+(n * 100).toFixed(n < 0.1 ? 1 : 0)}${smallCoin(cur).mark}` : money(n, cur, { cents: true });
export const DAY = 864e5;
export const dayNumber = (d = Date.now()) => Math.floor(d / DAY);

/** history: [[day, price], …] recorded only when the price changed. */
export function judge(price, was, history = [], today = dayNumber()) {
  const past = history.filter(([d]) => d < today);
  const from = history.length ? history[0][0] : today; const days = today - from;
  const high = past.length ? Math.max(...past.slice(-6).map(x => x[1])) : 0;
  if (days < 7 && high && price <= high * 0.9) return { sale: true, usual: high, off: Math.round((1 - price / high) * 100), why: 'history', days };
  if (days >= 7 && past.length) {
    const daily = []; for (let d = Math.max(from, today - 60); d < today; d++) { let p = past[0][1]; for (const [k, v] of past) if (k <= d) p = v; daily.push(p); }
    const usual = daily.sort((a, b) => a - b)[daily.length >> 1];
    if (price <= usual * 0.9) return { sale: true, usual, off: Math.round((1 - price / usual) * 100), why: 'history', days };
    if (was && was > price * 1.1) return { sale: false, usual, storeWas: was, why: 'always', days };
    return { sale: false, usual, days };
  }
  if (was && price <= was * 0.9 && price >= was * 0.25) return { sale: true, usual: was, off: Math.round((1 - price / was) * 100), why: 'store', days };
  return { sale: false, days };
}
