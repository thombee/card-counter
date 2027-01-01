// One Marketplace listing -> the short label shown on its photo.
import { pickFinish } from './match.js';
import { money, roundOffer } from './deal.js';
export function evaluate({ title, price }, index, s, fx) {
  const r = index.find(title), rate = fx[s.currency] || 1, $ = n => money(n, s.currency);
  if (r.status === 'none') return null;
  if (r.status === 'lot') return { tone: 'plain', label: 'Lot: open to price' };
  if (r.status === 'graded') return { tone: 'plain', label: `${r.grade}: check eBay sold` };
  const worth = c => c.prices[pickFinish(c, r.finish)] * (s.cond[r.condition] ?? 1) * rate;
  if (r.status === 'unsure') { const v = r.options.map(worth), lo = Math.min(...v), hi = Math.max(...v); return hi < 1 ? null : { tone: 'plain', label: lo === hi ? `Could be ${$(lo)}` : `Could be ${$(lo)} to ${$(hi)}` }; }
  const m = worth(r.card), name = [r.card.name, r.card.number].filter(Boolean).join(' '), base = { market: $(m), name, asking: $(price) };
  if (price == null) return { ...base, tone: 'plain', label: `Worth ${$(m)}` };
  const pct = Math.round(price / m * 100);
  // $1 and $1,234 are how sellers say "make an offer".
  if (price <= 5 && m > 20 || pct < 15 || price === 1234 || price === 12345) return { ...base, pct, tone: 'plain', label: `Worth ${$(m)}, price looks like a placeholder` };
  const offer = $(Math.min(price, roundOffer(m * s.open / 100)));
  return { ...base, pct, tone: pct <= s.max ? 'good' : pct <= s.upTo ? 'ok' : 'over', offer, label: `${pct}% of ${$(m)}${pct <= s.upTo ? `, offer ${offer}` : ''}` };
}
