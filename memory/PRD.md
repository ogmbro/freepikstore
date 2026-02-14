# AI Bazaar - E-commerce Website PRD

## Original Problem Statement
Build a professional e-commerce website "AI Bazaar" as a public-facing marketplace for various digital products (AI tools, software, Freepik accounts). Evolution from Telegram-based e-commerce bot with web-based admin panel.

## Core Requirements
- **Public Website**: Clean, professional, responsive marketplace
- **Hero Slider**: Auto-sliding banner with admin management
- **Dynamic Categories**: Dropdown in navbar, admin configurable
- **Product Folder System**: One product card can lead to multiple stock items
- **Freepik Integration**: Auto-sync Freepik accounts from bot database
- **User Accounts**: Login, registration, purchase history
- **Shopping Cart**: Full cart and checkout flow
- **Smooth Scrolling**: Lenis library integration
- **Scroll-to-Top**: Navigation fix on route changes
- **Seller System**: Multi-vendor marketplace with seller applications and mini stores

## Tech Stack
- **Frontend**: React, Framer Motion, Tailwind CSS, Shadcn/UI
- **Backend**: FastAPI, Python
- **Database**: MongoDB
- **Bot**: Telegram Bot (python-telegram-bot)
- **Payments**: CryptoPay, ZiniPay (blocked)

## What's Been Implemented

### Completed Features

1. **Hero Slider System** - Auto-sliding banner, admin CRUD at `/admin/sliders`
2. **Dynamic Category System** - Navbar dropdown, admin CRUD at `/admin/categories`
3. **Product Folder System** - Freepik folder with real-time bot DB sync
4. **UI/UX Improvements** - Lenis smooth scrolling, scroll-to-top, mobile responsiveness
5. **My Purchases Page** - Route at `/store/purchases`
6. **Multi-Delivery Product System** - Instant/Manual delivery, credential types, warranty
7. **Seller System** - Application, approval, dashboard, mini stores, checkout, notifications
8. **Enhanced Report System** - User reports, admin/seller actions, Telegram notifications
9. **Featured Seller Products** - Admin toggle, homepage display
10. **Shop Page Improvements** - Dynamic categories, filtering, URL params
11. **Manual Order Contact Flow** - Buyer contact form, admin notification
12. **Telegram Bot Commands** - `/addcloudc`, `/rmcloud`, `/gethits`, `/setproxy` with live cookie validation

### Bug Fixes (Feb 14, 2025)
- **Bot Startup Robustness**: Added `drop_pending_updates=True` and webhook cleanup before polling to handle conflicts with other instances
- **Security Fix**: Stripped credential fields (email, password, cookie) from public `/api/store/featured-products` endpoint
- **Admin Password**: Set to `@OGM010b` and removed default password hint from login page
- **Product Persistence Verified**: MongoDB data persists across restarts (3 product_folders, 111 cloud_stock)
- **Deployment Fix**: Cleaned requirements.txt (128 → 38 packages), fixed motor/pymongo compatibility, made imports resilient, hardened startup event

## Known Issues
1. **Bot Conflict (Expected)**: When both preview and deployed instances use same token, 409 Conflict errors occur. Only one instance should poll at a time.
2. **Preview Environment Lifecycle**: Preview pod stops when agent session ends - this is by design. Deploy for persistent hosting.
3. **P0**: Membership shows "0 days" but doesn't expire
4. **P0**: ZiniPay Domain mismatch (blocked on user input)
5. **P1**: Freepik team members count always shows "0"

## Upcoming Tasks
1. **P1**: Admin UI for Floating Support Buttons (WhatsApp/Facebook)
2. **P2**: Wildcard Subdomain Support
3. **P0**: Refactor `server.py` into modular structure

## Future Roadmap
- Unify Product/Stock data system
- Sales Analytics Dashboard
- Fix membership expiration system
- Promo Codes & Discounts
- Referral System
- User Review System

## Admin Credentials
- **Web Admin Password**: `@OGM010b`
- **Telegram Admin**: @OGM010 (ID: 1517013110)

## File Architecture
```
/app/
├── backend/
│   ├── server.py         # Main server (API + Bot + DB)
│   ├── .env              # TELEGRAM_BOT_TOKEN, MONGO_URL, etc.
│   ├── tests/
│   └── uploads/
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   │   ├── store/    # Public store pages
│   │   │   ├── Login.jsx # Admin login
│   │   │   └── ...       # Admin pages
│   │   └── components/
│   └── package.json
└── memory/
    └── PRD.md
```

## Key API Endpoints
- `POST /api/admin/login` - Admin authentication (password only)
- `GET /api/store/products` - All store products
- `GET /api/store/featured-products` - Featured products for homepage
- `GET /api/store/featured-seller-products` - Featured seller products
- `GET /api/store/categories` - Dynamic categories
- `POST /api/bot/start` - Start Telegram bot
- `POST /api/bot/restart` - Restart bot via supervisor
