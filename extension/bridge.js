// On the Card Counter site: tell it the helper is here, and pick up the offer settings saved there.
document.documentElement.dataset.helper = '1';
const sync = () => { try { const s = JSON.parse(localStorage.getItem('card-counter:v1'))?.settings; if (s) chrome.storage.local.set({ settings: s }); } catch { /* nothing saved yet */ } };
sync(); document.addEventListener('visibilitychange', sync); addEventListener('pagehide', sync);
