// Background service worker (MV3) — handles cookie injection
// The chrome.cookies API is available here with the "cookies" permission.
const browserAPI = typeof browser !== 'undefined' ? browser : chrome;

browserAPI.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === 'injectCookies') {
    handleInject(msg.cookies).then(sendResponse);
    return true; // async
  }
});

async function handleInject(cookies) {
  let set = 0;
  const errors = [];
  for (const c of cookies) {
    try {
      const domain = c.domain.startsWith('.') ? c.domain.slice(1) : c.domain;
      const url = `${c.secure ? 'https' : 'http'}://${domain}${c.path || '/'}`;
      const details = {
        url,
        name: c.name,
        value: c.value,
        path: c.path || '/',
        secure: !!c.secure,
      };
      // Only set domain if it's a wildcard (starts with dot in original)
      if (c.domain.startsWith('.')) details.domain = c.domain;
      if (c.expirationDate) details.expirationDate = c.expirationDate;

      await new Promise((resolve, reject) => {
        browserAPI.cookies.set(details, (cookie) => {
          const err = browserAPI.runtime.lastError;
          if (err) {
            reject(new Error(err.message));
          } else if (!cookie) {
            reject(new Error('cookie not set'));
          } else {
            resolve(cookie);
          }
        });
      });
      set++;
    } catch (e) {
      errors.push(`${c.name}: ${e.message}`);
    }
  }
  return { ok: set > 0, set, total: cookies.length, errors };
}
