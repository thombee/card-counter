// Finds which card a seller's wording means, and says so when it can't tell.
const strip = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’'`]/g, '').replace(/&/g, ' and ');
const ALIASES = [
  [/\belite trainer( box)?\b|\betbs?\b/g, ' elite trainer box '], [/\bupcs?\b/g, ' ultra premium collection '],
  [/\bbooster bundles?\b/g, ' booster bundle '], [/\bbbs?\b/g, ' booster box '],
  [/\bsir\b/g, ' special illustration rare '], [/\bsar\b/g, ' special art rare '],
  [/\balt(ernat(e|ive))?[ -]?arts?\b|\balt\b/g, ' altart '], [/\b1st ed(ition)?\b|\bfirst edition\b/g, ' firstedition '],
  [/\brev(erse)?[ -]?(holo(foil)?s?|foil)?\b/g, ' reverseholo '], [/\bholos?\b|\bholographic\b|\bholofoil\b/g, ' holo '],
  [/\bzard\b/g, ' charizard '], [/\bmoonbreon\b/g, ' umbreon vmax altart evolving skies '], [/\bbubble ?mew\b/g, ' mew ex 232 paldean fates '], [/\bev[ -]?skies\b/g, ' evolving skies '], [/\bcz\b/g, ' crown zenith '],
  [/\bpris(matic)? evo(lution)?s?\b/g, ' prismatic evolutions '], [/\bv[ -]max\b/g, ' vmax '], [/\bv[ -]star\b/g, ' vstar '],
];
const NOISE = new Set(('pokemon pokémon pokmon card cards tcg the a an of for sale selling sell from with my and or in on to is it near mint nm lp mp hp dmg lightly moderately heavily played ' +
  'excellent condition great good perfect rare ultra genuine authentic real pack fresh pulled english new used only each obo ono firm cash pickup pick up post postage available single singles ' +
  'charizards x qty set collection included includes includes damaged damage price asking neg negotiable aud usd nzd cad gbp eur free shipping sleeve sleeved toploader toploaded straight into art full secret edition print').split(' '));
const SEALED = /\b(box|boxes|tin|tins|bundle|blister|sealed|etb|elite trainer|booster|display|case|premium collection|starter deck|battle deck|theme deck|build and battle|packs)\b/;
const TIERS = new Set(['ex', 'gx', 'v', 'vmax', 'vstar', 'lv', 'star', 'break', 'mega', 'm', 'prime', 'legend', 'dark', 'light', 'shining', 'radiant', 'tag', 'team']);
const words = s => strip(s).match(/[a-z0-9]+/g) || [];
const digits = s => s.replace(/^([a-z]*)0+(?=\d)/i, '$1').toLowerCase();

export function normaliseNumber(n) {
  const m = /^\s*([a-z]*\d+[a-z]?)(?:\s*\/\s*([a-z]*\d+))?/i.exec(n || '');
  return m ? { left: digits(m[1]), total: m[2] ? digits(m[2]) : '' } : null;
}

const CONDITIONS = [
  ['DMG', /\b(dmg|damaged?|creased?|water ?damage|bent|ripped|torn)\b/i], ['HP', /(?<!\d\s?)\b(hp(?!\s*\d)|heavily played|heavy play|poor)\b/i],
  ['MP', /\b(mp|moderately played|moderate play)\b/i], ['LP', /\b(lp|lightly played|light(ly)? play(ed)?|excellent|minor wear|slight(ly)? (wear|worn))\b/i],
  ['NM', /\b(nm|near[ -]?mint|mint|pack fresh)\b/i],
];
export function readCondition(text) {
  if (/\b(no|without|not|never|isnt|isn't)\s+(any\s+)?(damaged?|creas\w+|bent|bends|tears?)\b/i.test(text)) text = text.replace(/\b(damaged?|creas\w+|bent|bends|tears?)\b/gi, '');
  for (const [k, re] of CONDITIONS) if (re.test(text)) return k;
  return null;
}
export const readGrade = t => { const m = /\b(psa|cgc|bgs|sgc|ace|tag|beckett)\s*(?:gem mint|gem|mint|graded)?\s*(10|[1-9](?:\.5)?)\b/i.exec(t); return m ? `${m[1].toUpperCase()} ${m[2]}` : null; };

export class CardIndex {
  constructor(...sources) {
    this.cards = []; this.byToken = new Map(); this.sealedByToken = new Map(); this.byNumber = new Map(); this.vocab = new Map();
    for (const { data, lang } of sources) this.add(data, lang);
    for (const c of this.cards) {
      if (c.sealed) { for (const t of c.all) push(this.sealedByToken, t, c); continue; }
      const rare = c.core.reduce((a, b) => (this.vocab.get(a) <= this.vocab.get(b) ? a : b), c.core[0]);
      if (rare) push(this.byToken, rare, c);
      if (c.num?.total) push(this.byNumber, `${c.num.left}/${c.num.total}`, c);
    }
    this.byId = new Map(this.cards.map(c => [c.id, c]));
  }
  add({ subs, rar, sets, cards }, lang) {
    const setTokens = sets.map(([n, ab]) => new Set([...words(n), ...words(ab)]));
    for (const [id, name, number, si, ri, pr] of cards) {
      const prices = {}; for (let i = 0; i < pr.length; i += 2) prices[subs[pr[i]]] = pr[i + 1];
      const coreText = name.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ');
      const extra = new Set(words((name.match(/\([^)]*\)|\[[^\]]*\]/g) || []).join(' ')));
      const core = [...new Set(words(coreText))].filter(t => t !== 'and');
      const rarity = ri >= 0 ? rar[ri] : '';
      const sealed = !number && (!rarity || SEALED.test(strip(name)));
      const c = { id, name, number, set: sets[si][0], released: sets[si][2], lang, rarity, prices, sealed, core, extra, setTokens: setTokens[si], rarTokens: new Set(words(rarity)), num: normaliseNumber(number) };
      c.all = new Set([...core, ...extra, ...(sealed ? setTokens[si] : [])]);
      for (const t of c.all) this.vocab.set(t, (this.vocab.get(t) || 0) + 1);
      this.cards.push(c);
    }
  }
  fix(t) { // one-letter typos in longer words
    if (this.vocab.has(t) || t.length < 5 || /\d/.test(t) || NOISE.has(t)) return t;
    this.fixes ??= new Map(); if (this.fixes.has(t)) return this.fixes.get(t);
    let best = t, count = 0;
    for (const [v, n] of this.vocab) if (n > count && Math.abs(v.length - t.length) < 2 && v.length > 3 && near(v, t)) { best = v; count = n; }
    this.fixes.set(t, best); return best;
  }
  /** -> {status:'exact'|'unsure'|'graded'|'lot'|'none', card, options, finish, condition, grade} */
  find(text, { lang } = {}) {
    const grade = readGrade(text), condition = readCondition(text);
    let q = strip(text).replace(/\$\s*[\d,.]+/g, ' ');
    let number = null;
    const m = /(?:^|[^a-z0-9])#?\s*([a-z]{0,4}\d{1,3}[a-z]?)\s*\/\s*([a-z]{0,4}\d{1,3})(?![0-9])/i.exec(q);
    if (m) { number = normaliseNumber(`${m[1]}/${m[2]}`); q = q.replace(m[0], ' '); }
    else { const h = /#\s*([a-z]{0,4}\d{1,3})\b/i.exec(q); if (h) { number = normaliseNumber(h[1]); q = q.replace(h[0], ' '); } }
    if (grade) q = q.replace(/\b(psa|cgc|bgs|sgc|ace|tag|beckett)\b[^a-z]*(gem mint|gem|mint|graded)?\s*(10|[1-9](\.5)?)\b/g, ' ');
    for (const [re, to] of ALIASES) q = q.replace(re, to);
    const flags = { alt: /\baltart\b/.test(q), full: /\bfull ?art\b/.test(q), first: /\bfirstedition\b/.test(q), reverse: /\breverseholo\b/.test(q), holo: /\bholo\b/.test(q), sir: /special illustration rare/.test(q), ir: /\billustration rare\b|\bir\b/.test(q), shadowless: /\bshadowless\b/.test(q), rainbow: /\brainbow\b/.test(q), gold: /\bgold\b/.test(q), promo: /\bpromo\b/.test(q) };
    const ja = lang === 'ja' || /\b(japanese|japan|jpn?|jap)\b/.test(q);
    q = q.replace(/\b(altart|firstedition|reverseholo|holo|japanese|japan|jpn?|jap|special illustration rare|special art rare|illustration rare|ir)\b/g, ' ');
    const sealedQ = SEALED.test(q) && !number;
    const toks = [...new Set(words(q).map(t => this.fix(t)))];
    const useful = toks.filter(t => !NOISE.has(t) || (sealedQ && /collection|set|pack|premium|ultra/.test(t)));
    const have = new Set(toks);
    const out = (status, options = []) => ({ status, card: status === 'exact' ? options[0] : null, options, condition, grade, finish: flags });
    let pool = new Set();
    const src = sealedQ ? this.sealedByToken : this.byToken;
    for (const t of toks) for (const c of src.get(t) || []) if ((c.lang === 'ja') === ja) pool.add(c);
    const scored = [];
    for (const c of pool) {
      let s = 0, missing = 0;
      for (const t of c.core) if (!have.has(t)) missing++;
      if (!c.sealed && missing) continue;
      if (c.sealed) {
        s -= missing * 0.6;
        const kind = SEALED.exec(q); if (kind && !/sealed|packs/.test(kind[0]) && !words(kind[0]).every(t => c.all.has(t))) continue;
        if (/\bcase\b/i.test(c.name) && !have.has('case')) continue;
        if (/\bdisplay\b/i.test(c.name) && !have.has('display')) continue;
        if (/\bcode card|empty\b/i.test(c.name)) continue;
      }
      for (const t of useful) {
        if (c.core.includes(t)) s += TIERS.has(t) ? 2 : 3;
        else if (c.setTokens.has(t)) s += 1.5;
        else if (c.extra.has(t) || c.rarTokens.has(t)) s += 1;
        else if (!number && c.num && c.num.left === digits(t)) s += 1.5;
        else if (this.vocab.has(t)) s -= TIERS.has(t) ? 2 : 0.7;
      }
      if (number) {
        if (!c.num) s -= 6;
        else if (number.total && c.num.total) s += number.left === c.num.left && number.total === c.num.total ? 10 : -6;
        else s += number.left === c.num.left ? 6 : -6;
      }
      const nm = strip(c.name), r = strip(c.rarity);
      if (flags.alt) s += /alternate|special illustration|illustration rare|special art/.test(nm + r) ? 2.5 : -2;
      if (flags.sir) s += /special illustration rare|special art rare/.test(r) ? 3 : -2;
      else if (flags.ir) s += /^illustration rare|art rare/.test(r) ? 2.5 : -1.5;
      if (flags.full) s += /full art/.test(nm) || /ultra rare/.test(r) ? 1.5 : -1;
      if (flags.rainbow) s += /rainbow|hyper/.test(nm + r) ? 2.5 : -2;
      if (flags.gold) s += /gold|secret|hyper/.test(nm + r) ? 1.5 : -1;
      if (/shadowless/i.test(c.set) !== flags.shadowless) s -= 1.5;
      if (!flags.promo && /promo|deck exclusives|jumbo|world championship|staff|prize pack|battle academy|trick or trade|miscellaneous|pokemon center|stamp|exclusive/i.test(`${c.set} ${c.name}`)) s -= number ? 1.2 : 2;
      scored.push([s, c]);
    }
    scored.sort((a, b) => b[0] - a[0] || top(b[1]) - top(a[1]));
    let opts = scored.filter(([s]) => s > (sealedQ ? 2 : 1.4) && s >= scored[0][0] - 0.6).map(x => x[1]);
    let numberOnly = false;
    if (number?.total && !opts.some(c => c.num && c.num.left === number.left && (!c.num.total || c.num.total === number.total))) {
      const same = (this.byNumber.get(`${number.left}/${number.total}`) || []).filter(c => (c.lang === 'ja') === ja);
      const partial = same.filter(c => c.core.some(t => have.has(t) && t.length > 2));
      opts = partial.length ? partial : same; numberOnly = !partial.length;
    }
    if (grade) return out('graded', opts.slice(0, 12));
    if (!opts.length) return out(isLot(text) ? 'lot' : 'none');
    if (isLot(text) && !number) return out('lot', opts.slice(0, 12));
    return out(opts.length === 1 && !numberOnly ? 'exact' : 'unsure', opts.slice(0, 24));
  }
  search(text, limit = 20) { // for the picker: looser, prefix-friendly
    const r = this.find(text); const seen = new Set(r.options);
    const n = /([a-z]{0,4}\d+)(?:\s*\/\s*([a-z]{0,4}\d+))?\s*$/i.exec(text); const num = n && normaliseNumber(n[0]);
    const toks = words(text); const rest = [];
    if (toks.length) for (const c of this.cards) {
      if (seen.has(c)) continue;
      if (toks.every(t => c.core.some(x => x.startsWith(t)) || [...c.setTokens].some(x => x.startsWith(t)) || [...c.extra].some(x => x.startsWith(t)) || (c.num && num && (digits(t) === c.num.left || digits(t) === c.num.total)))) rest.push(c);
    }
    rest.sort((a, b) => top(b) - top(a));
    return [...r.options, ...rest].slice(0, limit);
  }
}
const push = (m, k, v) => { const a = m.get(k); a ? a.push(v) : m.set(k, [v]); };
const top = c => Math.max(...Object.values(c.prices));
function near(a, b) { // edit distance of 1, or two swapped letters
  if (a === b) return true;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}
export const isLot = t => /\b(bulk|lot|lots|collection|binders?|bundle of|job lot|assorted|mixed|various|random)\b/i.test(t) || /\b\d{2,5}\s*\+?\s*(pok[eé]mon\s+)?cards\b/i.test(t);

/** Which printing's price applies. Falls back to the cheapest so a deal never looks better than it is. */
export function pickFinish(card, flags = {}) {
  const keys = Object.keys(card.prices); if (keys.length === 1) return keys[0];
  const find = re => keys.find(k => re.test(k));
  if (flags.first) { const k = find(/1st edition/i); if (k) return k; }
  if (flags.reverse) { const k = find(/reverse/i); if (k) return k; }
  const plain = keys.filter(k => !/reverse|1st/i.test(k));
  if (flags.holo) { const k = plain.find(k => /holo/i.test(k)); if (k) return k; }
  return (plain.length ? plain : keys).reduce((a, b) => card.prices[a] <= card.prices[b] ? a : b);
}
