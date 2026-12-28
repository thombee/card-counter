(() => {
  const PRICE = /^(?:free|(?:[A-Z]{1,3})?\s?[$£€]\s?\d[\d,. ]*)$/i, results = new Map(); let busy = false, timer, panelFor = '';
  const num = t => /^free$/i.test(t) ? 0 : Number(t.replace(/[^\d.]/g, '')) || null;
  const here = () => location.pathname.startsWith('/marketplace');
  function read(a) {
    const id = /\/marketplace\/item\/(\d+)/.exec(a.getAttribute('href') || '')?.[1]; if (!id) return null;
    const lines = a.innerText.split('\n').map(s => s.trim()).filter(s => s && !a.querySelector('.cc-tag')?.innerText.includes(s)), at = lines.findIndex(l => PRICE.test(l)); if (at < 0) return null;
    const rest = lines.slice(at + 1).filter(l => !PRICE.test(l)); if (!rest[0]) return null;
    return { id, title: rest[0], price: num(lines[at]), place: rest[1] || '' };
  }
  const send = m => new Promise((ok, no) => { try { chrome.runtime.sendMessage(m, r => chrome.runtime.lastError ? no(chrome.runtime.lastError) : r?.ok ? ok(r.v) : no(new Error(r?.error))); } catch (e) { no(e); } });
  const openDeal = (text, ask, id) => send({ type: 'open', text, ask, url: `https://www.facebook.com/marketplace/item/${id}/` });
  function tag(a, item, r) {
    if (a.querySelector('.cc-tag') || !r) return;
    if (getComputedStyle(a).position === 'static') a.style.position = 'relative';
    const b = document.createElement('button'); b.type = 'button'; b.className = `cc-tag cc-${r.tone}`; b.textContent = r.label; b.title = 'Open in Card Counter';
    b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); openDeal(item.title, item.price, item.id); }, true); a.append(b);
  }
  function details() { // an open listing
    const id = /\/marketplace\/item\/(\d+)/.exec(location.pathname)?.[1], main = document.querySelector('[role="main"]') || document.body;
    const h = [...main.querySelectorAll('h1')].find(x => x.innerText.trim() && !/^(marketplace|chats|notifications)$/i.test(x.innerText.trim())); if (!id || !h) return null;
    const title = h.innerText.trim(); let box = h, lines = [];
    for (let i = 0; i < 8 && box.parentElement; i++) { box = box.parentElement; lines = box.innerText.split('\n').map(s => s.trim()); if (lines.some(l => PRICE.test(l.split('·')[0].trim()))) break; }
    const p = lines.map(l => l.split('·')[0].trim()).find(l => PRICE.test(l));
    const cards = main.innerText.split('\n').map(s => s.trim()).filter(l => l !== title && l.length < 90 && (/\b\d{1,3}\s*\/\s*\d{2,3}\b/.test(l) || /^\d+\s?x\s/i.test(l)));
    return { id, title, price: p ? num(p) : null, extra: [...new Set(cards)].slice(0, 60) };
  }
  async function panel() {
    const d = details(), old = document.querySelector('.cc-panel'); if (!d) { old?.remove(); panelFor = ''; return; }
    const key = `${d.id}|${d.title}|${d.price}|${d.extra.length}`; if (key === panelFor && old) return; panelFor = key;
    const r = (await send({ type: 'price', items: [d] }))[d.id]; if (panelFor !== key) return; old?.remove(); if (!r && !d.extra.length) return;
    const el = document.createElement('div'); el.className = 'cc-panel'; const t = document.createElement('b'); t.textContent = d.extra.length ? `${d.extra.length} card${d.extra.length > 1 ? 's' : ''} listed` : r.label;
    const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Work out an offer'; b.onclick = () => openDeal([...(d.extra.length && r?.tone === 'plain' ? [] : [d.title]), ...d.extra].join('\n'), d.price, d.id); el.append(t, b); document.body.append(el);
  }
  async function scan() {
    if (busy || !here()) { if (!here()) document.querySelector('.cc-panel')?.remove(); return; } busy = true;
    try {
      const found = [...document.querySelectorAll('a[href*="/marketplace/item/"]')].map(a => [a, read(a)]).filter(x => x[1]);
      const items = [...new Map(found.filter(([, i]) => !results.has(i.id)).map(([, i]) => [i.id, i])).values()];
      if (items.length) { const r = await send({ type: 'price', items, search: !/\/item\//.test(location.pathname) }); for (const i of items) results.set(i.id, r[i.id] ?? null); }
      for (const [a, i] of found) tag(a, i, results.get(i.id));
      await panel();
    } catch (e) { if (/context invalidated/i.test(e.message)) watcher.disconnect(); } finally { busy = false; }
  }
  const soon = () => { clearTimeout(timer); timer = setTimeout(scan, 400); };
  const watcher = new MutationObserver(m => { if (m.some(x => [...x.addedNodes].some(n => n.nodeType === 1 && !/^cc-/.test(n.className)))) soon(); });
  watcher.observe(document.documentElement, { childList: true, subtree: true }); soon();
})();
