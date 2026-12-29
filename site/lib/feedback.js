// Feedback goes to a private hook. Its address is only in the friend's personal link, never in this public code.
export const MAX_CHARS = 20000, HOOK_HOST = 'https://relay.t3.codes/v1/hooks/';
export const PUSH_KEY = 'BHgD_XDJmLbLBAvSJqaYZeL0XbXkg_Z9qp-wfiG3xMgCj5hs765_CK-wf4rmHgxrelGO3TTNb7q2thBPuJLRH-A';
/** The part of a personal link after #friend= -> hook address, or null if it isn't one. */
export function hookFrom(code) {
  try { const p = atob(code.replace(/-/g, '+').replace(/_/g, '/')); return /^[A-Za-z0-9_-]{8,64}\/[A-Za-z0-9%:._-]{8,200}\/[A-Za-z0-9_-]{16,128}$/.test(p) ? HOOK_HOST + p : null; } catch { return null; }
}
export const codeFrom = hook => btoa(hook.slice(HOOK_HOST.length)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const linkCode = text => /#friend=([A-Za-z0-9_-]+)/.exec(text)?.[1] || null;
/** Only the push services browsers use, so a made-up address can't make us call something else. */
export function pushEndpoint(v) {
  try { const u = new URL(v); return u.protocol === 'https:' && !u.port && !u.username && v.length < 1000 && /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/.test(u.hostname) ? u.href : null; } catch { return null; }
}
