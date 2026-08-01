// Background service worker (MV3) — handles cookie injection
// Available APIs: chrome.cookies (with "cookies" permission + host_permissions)
const browserAPI = typeof browser !== 'undefined' ? browser : chrome;

console.log('[AI Bazaar] service worker booted');

browserAPI.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  console.log('[AI Bazaar] message received:', msg.action);
  if (msg.action === 'injectCookies') {
    handleInject(msg.cookies).then(sendResponse).catch(err => {
      console.error('[AI Bazaar] inject error:', err);
      sendResponse({ ok: false, error: err.message, errors: [err.message] });
    });
    return true; // keep channel open for async response
  }
});

async function handleInject(cookies) {
  console.log(`[AI Bazaar] injecting ${cookies.length} cookies`);
  let set = 0;
  const errors = [];

  for (const c of cookies) {
    try {
      // Handle #HttpOnly_ prefix from some Netscape exports
      let rawDomain = c.domain || '';
      let httpOnly = false;
      if (rawDomain.startsWith('#HttpOnly_')) {
        rawDomain = rawDomain.slice('#HttpOnly_'.length);
        httpOnly = true;
      }

      const cleanDomain = rawDomain.replace(/^\./, '');
      const protocol = c.secure ? 'https' : 'http';
      const url = `${protocol}://${cleanDomain}${c.path || '/'}`;

      const details = {
        url,
        name: c.name,
        value: c.value,
        path: c.path || '/',
        secure: !!c.secure,
        httpOnly,
        // MUST set sameSite when secure=true in modern Chrome — otherwise silently rejected
        sameSite: c.secure ? 'no_restriction' : 'lax',
      };

      // Only pass `domain` for wildcard (dot-prefixed) cookies. Host-only cookies
      // must NOT include domain — the URL determines the host.
      if (rawDomain.startsWith('.')) {
        details.domain = rawDomain;
      }
      if (c.expirationDate) details.expirationDate = c.expirationDate;

      const result = await new Promise((resolve, reject) => {
        browserAPI.cookies.set(details, (cookie) => {
          const err = browserAPI.runtime.lastError;
          if (err) reject(new Error(`${c.name}: ${err.message}`));
          else if (!cookie) reject(new Error(`${c.name}: cookies.set returned null (Chrome silently rejected — likely sameSite or url mismatch)`));
          else resolve(cookie);
        });
      });

      console.log(`[AI Bazaar] ✓ set ${c.name} @ ${result.domain}${result.path}`);
      set++;
    } catch (e) {
      console.warn(`[AI Bazaar] ✗ ${e.message}`);
      errors.push(e.message);
    }
  }

  console.log(`[AI Bazaar] finished: ${set}/${cookies.length} set, ${errors.length} failed`);
  return { ok: set > 0, set, total: cookies.length, errors };
}
