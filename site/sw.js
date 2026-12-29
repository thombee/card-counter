// Shows "your fixes are live". The push carries no content, so read the latest note from the site.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => e.waitUntil((async () => {
  let text = 'Changes from your feedback are live. Tap to see them.';
  try { const r = await fetch(`updates.json?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) }); const [u] = await r.json(); if (u?.text) text = u.text; } catch { /* the general message still tells them */ }
  await self.registration.showNotification('Your Card Counter fixes are live', { body: text, icon: 'icons/192.png', badge: 'icons/192.png', tag: 'fixes', data: './#new' });
})()));
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil((async () => { const url = new URL('./', self.registration.scope).href, open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(c => c.url.startsWith(url)); if (open) { await open.focus(); open.postMessage('new'); } else await self.clients.openWindow(`${url}#new`); })()); });
