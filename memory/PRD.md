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
- React frontend with admin panel
- Telegram bot integration
- Freepik downloader (Pure Python - NO Node.js dependency)
- Temporary file storage with 1-minute expiry for re-downloads
- Admin notifications via Telegram
- CryptoPay and ZiniPay payment integration
- Resend email service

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

## Database Collections
- `store_users` - Web users
- `users` - Telegram users  
- `stock` - Cookie/credential inventory
- `freepik_downloads` - Download logs with temp file info
- `settings` - App configuration

## Current Status (2026-02-27)

### P0 - Critical (Completed)
- [x] Refactor Freepik downloader to Python-only (removes Node.js dependency)

### P1 - High Priority (Pending)
- [ ] Real-time balance updates across UI
- [ ] Verify Telegram bot non-blocking fix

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
- Resend (email)

## Environment Variables Required
- `MONGO_URL` - MongoDB connection
- `DB_NAME` - Database name
- `BOT_TOKEN` - Telegram bot token
- `ADMIN_IDS` / `ADMIN_TELEGRAM_ID` - Admin Telegram IDs
- `FREEPIK_API_KEY` - Optional Freepik API key
