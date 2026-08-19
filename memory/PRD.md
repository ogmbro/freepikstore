# AI Bazaar - Product Requirements Document

## Original Problem Statement
Build an e-commerce platform named "Ai Bazaar" with:
- FastAPI backend
- React frontend  
- Telegram bot for Freepik downloads
- Premium Freepik cookie management and automated downloads

## User's Language
English

## What Currently Exists
Full-stack e-commerce platform with:
- Monolithic FastAPI backend (`server.py`)
- React frontend with admin panel (renamed to "Ai Bazaar Admin Panel")
- Telegram bot integration
- Freepik downloader (Pure Python - NO Node.js dependency)
- Temporary file storage with 1-minute expiry for re-downloads
- Admin notifications via Telegram
- CryptoPay and ZiniPay payment integration
- Brevo email service (primary) with Resend fallback
- Reseller pricing system for approved resellers

## Key Features Implemented
1. **Freepik Downloader (Refactored 2026-02-27)**
   - Pure Python implementation using `curl_cffi` with browser impersonation
   - Removed Node.js/Puppeteer dependency for deployment compatibility
   - Multi-cookie rotation (tries all available cookies until one works)
   - Auto-deletion of invalid cookies with admin notification

2. **Re-Download Feature**
   - Files stored in `/app/backend/temp_downloads/` for 1 minute
   - Countdown timer on frontend
   - Background cleanup task via AsyncIOScheduler

3. **Admin Notifications**
   - Telegram notifications for successful downloads
   - Notifications + cookie backup for invalid accounts

4. **Credential Management**
   - Cookie-based authentication for premium accounts
   - Product credential display with copy functionality
   - Credential type badges on product cards

5. **Reseller Pricing System (Added 2026-02-28)**
   - Reseller Price field in Admin Product Management
   - Reseller Price field in Seller Add/Edit Product
   - API returns reseller_price only for approved resellers
   - ProductCard displays reseller price with "Reseller Price" label
   - If reseller price not set, resellers pay regular price

6. **Branding Update (2026-02-28)**
   - Admin panel renamed from "AI Cookies" to "Ai Bazaar Admin Panel"

## Architecture
```
/app
├── backend/
│   ├── server.py           # Main application (NEEDS REFACTORING)
│   ├── freepik_downloader.py  # Pure Python downloader
│   └── temp_downloads/     # Temporary file storage
└── frontend/
    └── src/
        ├── contexts/AuthContext.js
        ├── pages/
        │   ├── admin/SettingsPage.jsx
        │   ├── store/
        │   │   ├── FreepikDownloaderPage.jsx
        │   │   └── PurchasesPage.jsx
        │   └── seller/SellerProductPage.jsx
        └── components/ui/  # Shadcn components
```

## Key API Endpoints
- `POST /api/freepik/download` - Main download endpoint
- `GET /api/freepik/redownload/{download_id}` - Re-download from temp storage
- `PUT /api/admin/settings` - Admin settings including Freepik API key
- `GET /api/health` - Health check
- `GET /api/store/products?user_id=xxx` - Returns reseller_price if user is approved reseller
- `POST /api/admin/product-folders` - Create product with reseller_price
- `PUT /api/admin/product-folders/{id}` - Update product with reseller_price
- `POST /api/seller/products` - Seller create product with reseller_price

## Database Collections
- `store_users` - Web users (includes `is_reseller` field)
- `users` - Telegram users  
- `stock` - Cookie/credential inventory
- `freepik_downloads` - Download logs with temp file info
- `settings` - App configuration
- `product_folders` - Admin products (includes `reseller_price` field)
- `seller_products` - Seller products (includes `reseller_price` field)
- `reseller_applications` - Reseller applications

## Current Status (2026-05-22)

### Completed Today
- [x] **Storefront redesign — WooCommerce/Laravel commercial style** — removed "AI-slop" violet/pink gradients, switched to sharp 1px-bordered product cards, blue (#0f4c81) primary + orange (#ea580c) CTA, IBM Plex Sans body + Manrope headings, 4-column trust-strip footer, commercial "IN STOCK"/"FEATURED"/"RESELLER" badges, solid bottom "VIEW DETAILS" / "ADD TO CART" buttons. Design blueprint stored in `/app/design_guidelines.json`.
- [x] **Bot fixes (2026-05-22)**:
  - New bot token `8724185668:...` (@Freepik_ShopBot) + admin ID `8268547077` read from `.env` (was hardcoded to old values in 2 places)
  - Currency switch in bot now properly converts balance using exchange rate (BDT ↔ USD)
  - Hardcoded `ADMIN_TELEGRAM_ID = 1517013110` override inside `confirm_deposit` removed → deposit notifications now route to env-configured admin
- [x] **Freepik → Magnific.com domain migration** — Freepik rebranded to magnific.com with Firebase JWT cookies (`GR_TOKEN`/`GR_REFRESH`). Updated all `https://www.freepik.com/api/*` and `/user/api/*` URLs → `magnific.com`. Switched HTTP calls from `requests` (blocked by Akamai) → `curl_cffi` with `impersonate='chrome120'` via new `magnific_get()` helper. Session endpoint tolerant of bot-challenge HTML; falls back to `/user/api/my-subscriptions`. Verified live: real cookie returns `valid=true, plan=Premium+`.
- [x] **Freepik featured-products endpoint** — `/api/store/featured-products` correctly reports 19 in-stock for Freepik now
- [x] **Real-time balance updates across UI** — AuthContext polls every 20s + window focus/visibility + cross-tab sync

### Completed 2026-03-01
- [x] **Payment gateway migration to NOWPayments (P0)** — Removed all legacy payment methods (CryptoPay, ZiniPay, manual bKash/Nagad/Rocket, agent) from the website and Telegram bot. NOWPayments is the sole payment gateway. Users pick from 361+ crypto currencies (USDT-TRC20/ERC20/BSC, BTC, LTC, TRX, ETH, TON, SOL, DOGE, USDC, BNB, and more) with a live search picker. Backend endpoints: `GET /api/nowpayments/currencies`, `GET /api/nowpayments/min-amount`, `POST /api/store/nowpayments/create`, `GET /api/store/nowpayments/status/{id}`, `POST /api/nowpayments/ipn` (HMAC-SHA512 verified). Balance auto-credits on `finished` status with idempotent guards. Frontend `DepositPage.jsx` rewritten as a 4-step wizard (Amount → Coin → Pay → Done) with live status polling every 15s, copy-to-clipboard for address/amount/memo, and clear deposit instructions. Telegram bot deposit flow shows a 12-coin quick picker (`/deposit → 🪙 Pay with Crypto → coin → address+amount+Check Status button`). Env vars: `NOWPAYMENTS_API_KEY`, `NOWPAYMENTS_IPN_SECRET`, `NOWPAYMENTS_PUBLIC_KEY`, `NOWPAYMENTS_BASE_URL`.

- [x] **Extension `display_name` prefix fix (P0)** — `store_checkout` now persists `folder_id` and `plan` on each `store_purchases` document. `get_user_purchases` builds the folder-name lookup from `folder_id` (with legacy `product_id` fallback), so freshly-purchased Freepik items correctly return `display_name = "Freepik Premium+"` to the browser extension instead of falling back to `"Premium+"`. Also fixed `has_credentials` to always reflect `bool(credentials)` (previously silently absent when credentials was empty string). Backend regression suite (`tests/test_extension_purchases_validate.py`) tightened with strict E2E assertion; all 7 tests pass.

### Completed Earlier (2026-02-28)
- [x] Renamed admin panel to "Ai Bazaar Admin Panel"
- [x] Added Reseller Price field to Admin Product Management
- [x] Added Reseller Price field to Seller Product Management
- [x] API returns reseller_price only for approved resellers
- [x] ProductCard displays reseller price correctly
- [x] **NEW: Reseller Applications Admin Page** - Full management interface with:
  - Stats cards (Total, Pending, Approved, Rejected)
  - Search and filter functionality
  - Approve/Reject actions
  - Badge notification in sidebar

### P0 - Critical (Completed)
- [x] Refactor Freepik downloader to Python-only (removes Node.js dependency)

### P1 - High Priority (Pending)
- [x] **Real-time balance updates across UI (2026-02-28)** — AuthContext now polls `/api/store/user/{id}` every 20s, refreshes on window focus / tab visibility change, and syncs across tabs via `storage` events. Every component consuming `useAuth().user` (StoreNavbar, HomePage, WalletPage, AccountPage, CheckoutPage) automatically reflects new balance without manual refresh.
- [ ] Verify Telegram bot non-blocking fix
- [ ] Verify unpaid accounts rejection fix
- [ ] **Email OTP delivery** - Emails are sent successfully (logs confirm), but may be delayed or going to spam. User advised to check spam folder.

### P2 - Medium Priority (Backlog)
- [ ] Refactor `server.py` into proper structure (routes/, bot/, services/)
- [ ] Implement Direct Google Login
- [ ] Wildcard subdomain for resellers
- [ ] Stylish animations for downloader page
- [ ] Admin UI for floating support buttons

## 3rd Party Integrations
- Telegram Bot API
- Freepik API (optional, for metadata)
- CryptoPay
- ZiniPay  
- Brevo (primary email - credentials hardcoded)
- Resend (fallback email)

## Environment Variables Required
- `MONGO_URL` - MongoDB connection
- `DB_NAME` - Database name
- `BOT_TOKEN` - Telegram bot token
- `ADMIN_IDS` / `ADMIN_TELEGRAM_ID` - Admin Telegram IDs
- `FREEPIK_API_KEY` - Optional Freepik API key
