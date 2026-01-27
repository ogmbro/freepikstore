# AI Bazaar - Digital Products Marketplace

## Original Problem Statement
Build a full-stack e-commerce platform called "AI Bazaar" as a marketplace for digital products including AI tools, streaming accounts, software, gaming, VPNs, etc. The system includes:
1. **Public E-commerce Website** - Customer-facing store with shopping cart and checkout
2. **Admin Panel** - Management dashboard for products, users, and deposits
3. **Telegram Bot** - Automated sales channel with reseller system

## User's Preferred Language
English

## Core Requirements

### Public Website (AI Bazaar)
- **Name:** AI Bazaar
- **Theme:** Light theme by default with user-toggleable dark mode
- **Animations:** Smooth transitions using Framer Motion
- **Responsiveness:** Mobile and desktop friendly
- **Features:**
  - Homepage with hero, categories, and featured products
  - Product catalog with search and category filters
  - User accounts (registration, login, purchase history)
  - Shopping cart with persistent state
  - Checkout with balance payment
  - Instant digital delivery

### Admin Panel
- Full control over bot and website
- User management and balance control
- Mass cookie upload and validation
- Dynamic pricing system
- Manual deposit gateway management
- Support ticket system

### Telegram Bot
- Product sales with cookie delivery
- Reseller and membership systems
- Payment methods: Manual deposit, CryptoPay, ZiniPay (bKash/Nagad/Rocket)
- Admin commands for stock management

## Technical Stack
- **Frontend:** React 19, TailwindCSS, Shadcn/UI, Framer Motion
- **Backend:** FastAPI, Python
- **Database:** MongoDB
- **Bot:** python-telegram-bot

## What's Been Implemented

### ✅ Completed Features (December 2025)

#### AI Bazaar Website
- [x] Homepage with hero section, animated categories, featured products
- [x] Shop page with product grid, category filters, search functionality
- [x] Cart page with item management and order summary
- [x] Checkout page with balance payment option
- [x] Login page with form validation
- [x] Register page with password requirements
- [x] User account dashboard with purchases and wallet
- [x] Light/Dark theme toggle (persists to localStorage)
- [x] Mobile responsive design with hamburger menu
- [x] Framer Motion smooth page transitions

#### Backend APIs
- [x] `POST /api/store/auth/register` - User registration
- [x] `POST /api/store/auth/login` - User authentication
- [x] `GET /api/store/products` - Product listing with filters
- [x] `GET /api/store/products/featured` - Featured products
- [x] `POST /api/store/checkout` - Purchase processing
- [x] `GET /api/store/user/{id}/purchases` - User purchase history
- [x] `GET /api/store/user/{id}/transactions` - Transaction history

#### Telegram Bot
- [x] Cookie validation with account type detection
- [x] Team Owner/Member detection
- [x] Credit formatting (1.5M/1.8M style)
- [x] ZIP/RAR archive processing
- [x] Reseller panel and membership system
- [x] ZiniPay integration for mobile payments

### 🔴 Known Issues

#### P0 - Critical
- **ZiniPay Domain Mismatch:** Payment integration blocked due to redirect URL not matching registered domain in ZiniPay dashboard

#### P1 - High Priority
- **Team Members Count:** Always shows "0 members" - API endpoint not found
- **Reseller Panel:** May have responsiveness issues under load

#### P2 - Medium Priority
- **`/refund` Command:** "Purchase Not Found" error in some cases

## Code Architecture

```
/app/
├── backend/
│   ├── .env                    # Environment variables
│   ├── requirements.txt        # Python dependencies
│   ├── server.py              # Monolithic backend (~11,000 lines)
│   └── tests/
│       └── test_store_api.py  # API tests
├── frontend/
│   ├── src/
│   │   ├── App.js             # Main routing
│   │   ├── context/
│   │   │   ├── AuthContext.jsx    # User auth state
│   │   │   ├── CartContext.jsx    # Shopping cart state
│   │   │   └── ThemeContext.jsx   # Theme toggle state
│   │   ├── components/
│   │   │   └── store/
│   │   │       ├── StoreLayout.jsx
│   │   │       ├── StoreNavbar.jsx
│   │   │       ├── StoreFooter.jsx
│   │   │       └── ProductCard.jsx
│   │   └── pages/
│   │       └── store/
│   │           ├── HomePage.jsx
│   │           ├── ShopPage.jsx
│   │           ├── CategoryPage.jsx
│   │           ├── CartPage.jsx
│   │           ├── CheckoutPage.jsx
│   │           ├── LoginPage.jsx
│   │           ├── RegisterPage.jsx
│   │           └── AccountPage.jsx
│   └── package.json
└── memory/
    └── PRD.md
```

## Routes

### Public Store (AI Bazaar)
- `/store` - Homepage
- `/store/shop` - All products
- `/store/category/:id` - Category page
- `/store/cart` - Shopping cart
- `/store/checkout` - Checkout
- `/store/login` - Login
- `/store/register` - Registration
- `/store/account` - User dashboard

### Admin Panel
- `/admin` - Dashboard
- `/admin/stock` - Stock management
- `/admin/products` - Product configuration
- `/admin/users` - User management
- `/admin/deposits` - Deposit management
- `/admin/support` - Support tickets
- `/admin/settings` - System settings

## Database Collections

### Store Collections
- `store_users` - Website user accounts
- `store_orders` - Order records
- `store_purchases` - Individual purchase records
- `store_transactions` - Balance transactions

### Existing Collections
- `stock` - Cookie/account inventory
- `users` - Telegram bot users
- `purchases` - Bot purchase records
- `settings` - System configuration

## Testing Status
- Backend API tests: **100% passed (14/14)**
- Frontend UI tests: **100% passed**
- Test file: `/app/test_reports/iteration_8.json`

## Upcoming Tasks

### P0 - Critical
1. **Refactor server.py** - Break down monolithic file into modular structure
2. **Fix ZiniPay** - Get correct domain from user's ZiniPay dashboard

### P1 - High Priority
1. **Unified Product System** - Support diverse product types beyond Freepik
2. **Unify Stock Collections** - Merge `stock` and `cloud_stock`
3. **Sales Analytics Dashboard** - Visual reporting in admin panel

### P2 - Medium Priority
1. Promo codes and discounts system
2. User purchase history page
3. Referral system
4. User review system
5. Restock notifications

## Credentials

### Admin Panel
- Username: `admin`
- Password: `admin`

### Telegram Bot Admin
- User ID: `1517013110`

### Payment Integrations
- ZiniPay API Key: Configured in backend/.env
- CryptoPay: Configured in backend/.env
