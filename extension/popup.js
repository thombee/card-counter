const $ = id => document.getElementById(id), send = m => chrome.runtime.sendMessage(m);
const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
$('app').onclick = () => chrome.tabs.create({ url: 'https://thombee.github.io/card-counter/' });
async function draw() {
  const r = await send({ type: 'status' }); if (!r?.ok) { $('s').textContent = 'Card prices didn’t load. Check your connection, then try again.'; return; }
  const { watch, settings: s } = r.v, search = /facebook\.com\/marketplace\/(?!item)/.test(tab?.url || '');
  $('s').textContent = `Yellow tags are ${s.max}% of market or less, in ${s.currency}. Click a tag to review an offer.`;
  $('w').hidden = !search && !watch; $('ev').hidden = $('risk').hidden = !!watch;
  $('ws').textContent = watch ? `Checking your search every ${watch.every} minutes.${watch.last ? ` Last checked ${new Date(watch.last).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` : ''}` : `Get an alert when a new listing in this search is ${s.upTo}% of market or less.`;
  $('wb').textContent = watch ? 'Stop checking' : 'Keep checking this search'; $('wb').className = watch ? '' : 'go';
  $('wb').onclick = async () => { await send(watch ? { type: 'stop' } : { type: 'watch', tabId: tab.id, url: tab.url, every: +$('every').value }); draw(); };
}
draw();
