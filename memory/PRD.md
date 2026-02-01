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

## Tech Stack
- **Frontend**: React, Framer Motion, Tailwind CSS, Shadcn/UI
- **Backend**: FastAPI, Python
- **Database**: MongoDB
- **Bot**: Telegram Bot (python-telegram-bot)
- **Payments**: CryptoPay, ZiniPay (blocked)

## What's Been Implemented

### ✅ Completed Features (Feb 2025)
1. **Hero Slider System**
   - Auto-sliding banner on homepage
   - Admin panel at `/admin/sliders`
   - CRUD for slides (images, text, links, colors)

2. **Dynamic Category System**
   - Navbar dropdown populated from database
   - Admin panel at `/admin/categories`
   - Full CRUD operations

3. **Product Folder System**
   - "Freepik" folder aggregating all Freepik stock
   - Groups by plan (Premium, Essential, etc.)
   - Real-time sync with bot database

4. **UI/UX Improvements**
   - Lenis smooth scrolling
   - Scroll-to-top on navigation
   - Mobile responsiveness fixes
   - Larger product cards

5. **My Purchases Page** (Feb 1, 2025)
   - Route added at `/store/purchases`
   - Fetches from both bot and store purchases
   - Empty state and loading states

### 🔄 In Progress
- Membership expiration bug (0 days shows but not expired)

### ❌ Blocked
- ZiniPay integration (Domain mismatch error - waiting for user domain)

## Known Issues
1. **P0**: Membership shows "0 days" but doesn't expire (no background scheduler)
2. **P0**: ZiniPay Domain mismatch (blocked on user input)
3. **P1**: Freepik team members count always shows "0"
4. **P2**: `/refund` command "Purchase Not Found" error

## File Architecture
```
/app/
├── backend/
│   ├── server.py         # MONOLITH (11,000+ lines) - NEEDS REFACTOR
│   ├── .env
│   └── uploads/
│       ├── products/
│       └── sliders/
├── frontend/
│   ├── src/
│   │   ├── App.js
│   │   ├── pages/
│   │   │   ├── store/
│   │   │   │   ├── HomePage.jsx
│   │   │   │   ├── AccountPage.jsx
│   │   │   │   ├── PurchasesPage.jsx
│   │   │   │   └── ProductDetailPage.jsx
│   │   │   ├── SliderManagement.jsx
│   │   │   └── CategoryManagement.jsx
│   │   ├── components/
│   │   │   ├── ScrollToTop.jsx
│   │   │   └── store/ProductCard.jsx
│   │   └── context/
│   │       ├── AuthContext.jsx
│   │       ├── CartContext.jsx
│   │       └── ThemeContext.jsx
│   └── package.json
└── memory/
    └── PRD.md
```

## API Endpoints
- `GET /api/store/products` - List all products
- `GET /api/store/user/{id}/purchases` - User store purchases
- `GET /api/store/user/{id}/bot-purchases` - User bot purchases
- `GET /api/admin/sliders` - List sliders
- `POST /api/admin/sliders` - Create slider
- `GET /api/admin/categories` - List categories
- `POST /api/admin/categories` - Create category

## Future Roadmap
### P0 (Critical)
- Refactor `server.py` into modular structure

### P1 (High)
- Unify Product/Stock data system
- Sales Analytics Dashboard
- Fix membership expiration system

### P2 (Medium)
- Promo Codes & Discounts
- Referral System
- User Review System
- Restock Notifications
