const $ = id => document.getElementById(id), send = m => chrome.runtime.sendMessage(m);
const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
$('app').onclick = () => chrome.tabs.create({ url: 'https://thombee.github.io/card-counter/' });
async function draw() {
  const r = await send({ type: 'status' }); if (!r?.ok) { $('s').textContent = 'Card prices didn’t load. Check your connection, then try again.'; return; }
  const { watch, phone, settings: s } = r.v, search = /facebook\.com\/marketplace\/(?!item)/.test(tab?.url || '');
  $('s').textContent = `Yellow tags are ${s.max}% of market or less, in ${s.currency}. Click a tag to work out an offer.`;
  $('w').hidden = !search && !watch; $('ev').hidden = $('risk').hidden = !!watch;
  $('ws').textContent = watch ? `Checking your search every ${watch.every} minutes.${watch.last ? ` Last checked ${new Date(watch.last).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` : ''}` : 'Get an alert when a new listing in this search is in your price range.';
  $('wb').textContent = watch ? 'Stop checking' : 'Keep checking this search'; $('wb').className = watch ? '' : 'go';
  $('wb').onclick = async () => { await send(watch ? { type: 'stop' } : { type: 'watch', tabId: tab.id, url: tab.url, every: +$('every').value }); draw(); };
  $('ph').checked = !!phone?.on; $('pt').hidden = !phone?.on; $('topic').textContent = phone?.topic || '';
}
$('ph').onchange = async () => { const { phone } = await chrome.storage.local.get('phone'); const topic = phone?.topic || `card-deals-${[...crypto.getRandomValues(new Uint8Array(9))].map(b => (b % 36).toString(36)).join('')}`; await chrome.storage.local.set({ phone: { topic, on: $('ph').checked } }); draw(); };
$('cp').onclick = () => navigator.clipboard.writeText($('topic').textContent).then(() => { $('cp').textContent = 'Copied'; });
draw();
