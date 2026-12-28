// Stores on Shopify, which offers a public read-only product API. Amazon, Walmart, Staples and Uline block this.
export const STORES = [
  { host: 'www.gameology.com.au', name: 'Gameology', region: 'AU' }, { host: 'www.ozziecollectables.com', name: 'Ozzie Collectables', region: 'AU' },
  { host: 'www.cherrycollectables.com.au', name: 'Cherry Collectables', region: 'AU' }, { host: 'palmsoffgaming.com.au', name: 'Palms Off Gaming', region: 'AU' },
  { host: 'www.pokebox.com.au', name: 'Pokebox', region: 'AU' }, { host: 'www.goodgames.com.au', name: 'Good Games', region: 'AU' },
  { host: 'www.packstore.com.au', name: 'Packstore', region: 'AU' }, { host: 'au.munbyn.com', name: 'Munbyn AU', region: 'AU' },
  { host: 'ultrapro.com', name: 'Ultra PRO', region: 'US' }, { host: 'cardshellz.com', name: 'Card Shellz', region: 'US' },
  { host: 'www.collectorstore.com', name: 'Collector Store', region: 'US' }, { host: 'www.sleevekings.com', name: 'Sleeve Kings', region: 'US' },
  { host: 'arka.com', name: 'Arka', region: 'US' }, { host: 'munbyn.com', name: 'Munbyn', region: 'US' }, { host: 'jadens.com', name: 'Jadens', region: 'US' },
  { host: 'www.boxandwrap.com', name: 'Box and Wrap', region: 'US' },
  { host: 'www.vaultx.com', name: 'Vault X', region: 'UK' }, { host: 'titanshield.com', name: 'Titan Shield', region: 'CA' },
];
export const REGIONS = { AU: { name: 'Australia', cur: 'AUD' }, US: { name: 'United States', cur: 'USD' }, UK: { name: 'United Kingdom', cur: 'GBP' }, CA: { name: 'Canada', cur: 'CAD' } };
export const TOPIC = r => `card-counter-supplies-${r.toLowerCase()}-k7m2q`;
