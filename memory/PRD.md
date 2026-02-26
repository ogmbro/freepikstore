# Freepik Cookie Store Bot - PRD

## Original Problem Statement
Build a Telegram bot-based marketplace for Freepik premium account cookies with:
- Freepik cookie validation and stock management
- User balance system with crypto payments (CryptoPay) and local payments (ZiniPay)
- Membership system for bulk/recurring purchases
- Admin panel for stock and user management
- Seller marketplace feature

## Core Requirements
1. **Telegram Bot** - Central interface for all operations
2. **Cookie Stock Management** - Add, validate, sell Freepik cookies
3. **Payment Integration** - CryptoPay (USDT) and ZiniPay (bKash/Nagad)
4. **Membership System** - Daily cookie delivery for subscribers
5. **Admin Web Panel** - Stock, users, and settings management
6. **Freepik Downloader** - `/dl` command to download premium assets

## Tech Stack
- **Backend**: FastAPI + Python
- **Frontend**: React + TailwindCSS
- **Database**: MongoDB
- **Bot**: python-telegram-bot
- **Payments**: CryptoPay SDK, ZiniPay API

## What's Implemented
### Session: Feb 25, 2026
- Fixed Telegram parsing error (`/ck` command) - MarkdownV2 escaping
- Removed "Made with Emergent" badge
- Added per-item price/warranty editing for Freepik stock
- Mobile responsive Cookie Stock admin page
- Fixed Telegram login UI with correct bot username
- Fixed `/add <limit>` command with duplicate prevention
- Fixed slow scrolling (Lenis settings)
- Fixed balance discrepancy bug (telegram_id string consistency)
- **Enhanced `/dl` command** with improved cookie-based download logic
- Added `/setdownloader` command for external downloader URL

### Session: Feb 26, 2026
- Made "Freepik Downloader" button consistent with other nav items (removed green highlight)
- Configured shop branding: Name="Ai Bazaar", Logo=custom uploaded image
- Shop info now displays correctly on Freepik Downloader web page
- **CRITICAL FIX**: Added authentication & balance check to web Freepik downloader
  - Users must login to download
  - Balance is checked before download
  - Balance is deducted after successful download
  - Downloads are logged to `download_logs` collection
- Added `/api/freepik/price` endpoint to fetch current download price
- **FREE DOWNLOAD FEATURE**: Implemented freemium model
  - Users get free downloads (configurable limit)
  - After free limit, price per file applies
  - Admin can enable/disable free downloads from admin panel
  - Admin can set free daily limit and price per file
- **ADMIN PANEL**: Added "Freepik" tab in Settings with:
  - Enable/Disable Free Downloads toggle
  - Free Downloads Per Day setting
  - Price Per Download (BDT) setting
  - Shop Name & Logo URL configuration
- Simplified frontend messaging (no mention of "per day" limits)

## Current Status
- **Bot**: Running on Telegram (@Freepik11Bot for preview)
- **Frontend**: https://download-studio-2.preview.emergentagent.com
- **Backend**: API healthy
- **Shop Branding**: Ai Bazaar with custom logo configured

### Known Issues
- Preview image not showing in bot's `/dl` response (thumbnail extraction issue)
- `/dlprice` command uses wrong database key (`freepik_download_price` vs `download_price`)
- 409 Conflict errors from Telegram (production bot may be running)

## Backlog (P0-P2)

### P0 - Critical
- Add stock accounts with valid cookie files for `/dl` to work

### P1 - Important
- Admin UI for Floating Support Buttons (WhatsApp/Facebook)
- Deprecate old API key logic if not needed

### P2 - Future
- Wildcard subdomain support for seller stores
- Refactor `server.py` into smaller modules (routes/, bot/handlers/, services/)

## Key API Endpoints
- `POST /api/bot/start` - Start the bot
- `GET /api/admin/stock` - List stock items
- `POST /api/admin/stock/{id}` - Update stock item

## Database Collections
- `users` - User accounts with balance
- `stock` - Freepik cookie inventory (requires `file_content` for downloads)
- `settings` - Bot configuration including `freepik_api_key`, `freepik_downloader_url`
- `download_logs` - Track `/dl` usage

## Admin Credentials
- Username: `admin`
- Password: `@OGM010b`
