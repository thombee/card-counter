// Receives shared listings, and shows "your fixes are live". The push carries no content, so read the latest note from the site.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
// Android's Share menu opens the page with the listing in its address. Move it behind a # so it never leaves the phone.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.mode !== 'navigate' || u.origin !== location.origin) return;
  const d = Object.fromEntries(['title', 'text', 'url'].map(k => [k, u.searchParams.get(k)]).filter(x => x[1]));
  if (Object.keys(d).length) e.respondWith(Response.redirect(`${self.registration.scope}#share=${encodeURIComponent(JSON.stringify(d))}`));
});
self.addEventListener('push', e => e.waitUntil((async () => {
  let text = 'Changes from your feedback are live. Tap to see them.';
  try { const r = await fetch(`updates.json?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) }); const [u] = await r.json(); if (u?.text) text = u.text; } catch { /* the general message still tells them */ }
  await self.registration.showNotification('Your Card Counter fixes are live', { body: text, icon: 'icons/192.png', badge: 'icons/192.png', tag: 'fixes', data: './#new' });
})()));
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil((async () => { const url = new URL('./', self.registration.scope).href, open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(c => c.url.startsWith(url)); if (open) { await open.focus(); open.postMessage('new'); } else await self.clients.openWindow(`${url}#new`); })()); });
