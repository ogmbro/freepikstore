# AI Bazaar Companion — Browser Extension

Browse AI Bazaar products and inject purchased cookie credentials into your browser with one click.

## Install (2 minutes)

### Chrome / Edge / Brave
1. Download and unzip `ai-bazaar-extension.zip` anywhere on your computer.
2. Open `chrome://extensions` (or `edge://extensions`).
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** → select the unzipped folder.
5. Done! The AI Bazaar icon will appear in your toolbar. Pin it for easy access.

### Firefox
1. Unzip the file.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on...** → select the `manifest.json` inside the folder.
4. Extension is active until Firefox closes. To make it permanent, sign the extension via Mozilla or use Firefox Developer Edition.

## Usage

1. **First run:** click the extension icon → go to the **Account** tab → log in with the same email/password you use on the AI Bazaar store.
2. **Browse products:** the **Shop** tab shows all live products. Click a card to open the product page.
3. **Inject cookies:** the **My Purchases** tab lists everything you've bought. Any cookie-based product (Freepik, Netflix, ChatGPT, etc.) shows a **🍪 Inject Cookies** button. Click it and the extension:
   - Fetches the cookie file from the store.
   - Sets each cookie in your browser at the correct domain.
   - Opens the site in a new tab, already logged in.

## Privacy

- The extension only talks to your configured store URL (default: `https://credential-delivery.emergent.host`).
- Your login token is stored in the extension's own local storage — never sent anywhere else.
- Cookies are set exclusively via the browser's official `chrome.cookies.set` API — no filesystem access, no clipboard hijacking.

## Configure

Open the extension → Account tab → change the "Store URL" field if you're pointing to a different backend.
