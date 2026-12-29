// What selling usually costs where the person lives. Only a starting point: a number they changed is never touched.
const US = { feePct: 13.25, feeFixed: 0.4, shopPct: 2.9, shopFixed: 0.3, post: 1.5 };
// Checked 29 December 2026, GST included where the source says so: eBay Pro Starter, Shopify Basic with an Australian card, and a large letter up to 125 g.
// eBay is free up to $25,000 of sales in 12 months. Setup says so, because starting at 0 would overstate profit for anyone above it.
const AU = { feePct: 13.4, feeFixed: 0.3, shopPct: 1.7, shopFixed: 0.3, post: 3.7 };
export const costsFor = region => region === 'AU' ? AU : US;
/** Moves settings to a region's costs. Data saved before this existed has no costRegion and started from the US numbers. */
export function moveCosts(s, region = s.region) {
  const from = costsFor(s.costRegion), to = costsFor(region), out = { ...s, costRegion: region };
  for (const k of Object.keys(to)) if (s[k] == null || s[k] === from[k]) out[k] = to[k];
  return out;
}
