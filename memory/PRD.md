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

5. **My Purchases Page**
   - Route added at `/store/purchases`
   - Fetches from both bot and store purchases
   - Empty state and loading states

6. **Multi-Delivery Product System**
   - Instant and Manual delivery types
   - Credential types: Email/Password, Cookie, License Key
   - Warranty period support
   - Manual Orders admin page

7. **Seller System** (Feb 6, 2025) ✅ NEW
   - User seller application with Shop Name, Logo, WhatsApp, Telegram
   - Admin approval/rejection panel at `/admin/sellers`
   - Seller dashboard with stats, products, and orders
   - Mini store pages at `/store/shop/{shop-slug}`
   - Seller product management (add, edit, delete, stock)
   - Direct checkout from seller stores
   - 100% earnings for sellers (no commission)
   - Telegram notifications for sellers on new orders

8. **Enhanced Report System** (Feb 6, 2025) ✅ COMPLETE
   - User "Report a Problem" requires WhatsApp number for contact
   - Reports include purchased credentials for verification
   - Admin Reports tab with status filters: Pending, In Review, Resolved, Replaced, Refunded
   - Report cards display: product details, purchased credentials (collapsible), seller contact, buyer contact
   - **Actions for both Admin & Seller:**
     - Send Note to user (with Telegram notification)
     - Give Replacement (new credentials sent via Telegram)
     - Give Refund (adds to user balance, Telegram notification)
     - Mark Resolved (for no-action-needed cases)
   - Seller Dashboard has Reports tab with same actions
   - All parties (admin, seller, user) receive Telegram notifications on actions
   - WhatsApp numbers are clickable links (wa.me)

9. **Featured Seller Products** (Feb 14, 2025) ✅ COMPLETE
   - Admin can mark approved seller products as "featured"
   - Featured products displayed in dedicated "Seller Products" section on homepage
   - Admin panel "Featured" tab in Seller Management
   - API: `/api/admin/seller-products/{id}/feature` (toggle featured)
   - API: `/api/store/featured-seller-products` (get featured products)

10. **Shop Page Improvements** (Feb 14, 2025) ✅ COMPLETE
    - Dynamic categories fetched from backend (not hardcoded)
    - Category filter shows only products from selected category
    - Active filter badge with "X" to clear
    - URL updates with category parameter

11. **Manual Order Contact Flow** (Feb 14, 2025) ✅ COMPLETE
    - After purchasing manual delivery product, contact form modal appears
    - Collects buyer WhatsApp (required) and Facebook ID (optional)
    - Submits to `/api/store/manual-order/{order_id}/contact`
    - Admin receives Telegram notification with buyer and seller contact info
    - Admin acts as middleman between buyer and seller

### 🔄 In Progress
- Membership expiration bug (0 days shows but not expired)

### ❌ Blocked
- ZiniPay integration (Domain mismatch error - waiting for user domain)

### 📋 Upcoming Tasks
1. **New Telegram Bot Commands** (P1)
   - `/addcloudc` - Add stock to cloud with checking
   - `/rmcloud` - Remove all cloud stock
   - `/gethits` - Get zip file of all available accounts
   - Update `/ahelp` to include new commands

2. **Floating Support Buttons** (P2)
   - WhatsApp and Facebook floating buttons on store pages
   - Admin configurable contact links
   - Already partially implemented: API + component created

3. **Wildcard Subdomain Support** (P2)
   - Server-side logic for `shopname.yourdomain.com`
   - Contingent on user setting up DNS

## Known Issues
1. **P0**: Membership shows "0 days" but doesn't expire (no background scheduler)
2. **P0**: ZiniPay Domain mismatch (blocked on user input)
3. **P1**: Freepik team members count always shows "0"
4. **P2**: `/refund` command "Purchase Not Found" error

## File Architecture
```
/app/
├── backend/
│   ├── server.py         # Main server (includes seller APIs at lines 12631-13300)
│   ├── .env
│   ├── tests/
│   │   └── test_seller_system.py
│   └── uploads/
│       ├── products/
│       ├── sliders/
│       ├── sellers/          # NEW - Seller logos
│       └── seller_products/  # NEW - Seller product images
├── frontend/
│   ├── src/
│   │   ├── App.js           # Routes for seller pages added
│   │   ├── pages/
│   │   │   ├── store/
│   │   │   │   ├── HomePage.jsx
│   │   │   │   ├── AccountPage.jsx
│   │   │   │   ├── PurchasesPage.jsx
│   │   │   │   ├── ProductDetailPage.jsx
│   │   │   │   ├── BecomeSellerPage.jsx    # NEW
│   │   │   │   ├── SellerDashboard.jsx     # NEW
│   │   │   │   ├── AddEditProduct.jsx      # NEW
│   │   │   │   ├── SellerStorePage.jsx     # NEW
│   │   │   │   └── SellerProductPage.jsx   # NEW
│   │   │   ├── SellerManagement.jsx        # NEW - Admin page
│   │   │   ├── SliderManagement.jsx
│   │   │   └── CategoryManagement.jsx
│   │   ├── components/
│   │   │   ├── Layout.jsx   # Updated with Sellers nav item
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

### Store APIs
- `GET /api/store/products` - List all products
- `GET /api/store/user/{id}/purchases` - User store purchases
- `GET /api/store/user/{id}/bot-purchases` - User bot purchases

### Admin APIs
- `GET /api/admin/sliders` - List sliders
- `POST /api/admin/sliders` - Create slider
- `GET /api/admin/categories` - List categories
- `POST /api/admin/categories` - Create category
- `GET /api/admin/seller-applications` - List seller applications
- `GET /api/admin/seller-applications/count` - Pending applications count
- `POST /api/admin/seller-applications/{id}/approve` - Approve seller
- `POST /api/admin/seller-applications/{id}/reject` - Reject seller
- `GET /api/admin/sellers` - List active sellers
- `PUT /api/admin/sellers/{id}/toggle` - Toggle seller status
- `GET /api/admin/seller-reports` - List seller purchase reports
- `GET /api/admin/seller-reports/count` - Pending reports count
- `PUT /api/admin/seller-reports/{id}/status` - Update report status (resolved/refunded)

### Seller APIs
- `POST /api/seller/apply` - Submit seller application
- `GET /api/seller/application-status/{user_id}` - Check application status
- `GET /api/seller/my-store/{user_id}` - Get seller's store info
- `GET /api/seller/products/{seller_id}` - List seller's products
- `POST /api/seller/products` - Create seller product
- `PUT /api/seller/products/{product_id}` - Update seller product
- `DELETE /api/seller/products/{product_id}` - Delete seller product
- `POST /api/seller/products/{product_id}/stock` - Add stock to product
- `GET /api/seller/orders/{seller_id}` - Get seller's orders
- `GET /api/seller/stats/{seller_id}` - Get seller stats

### Public Seller Store APIs
- `GET /api/store/seller/{shop_slug}` - Get public seller store
- `GET /api/store/seller/{shop_slug}/product/{product_id}` - Get seller product
- `POST /api/store/seller/checkout` - Purchase from seller store

### Report Actions APIs
- `POST /api/seller-reports/{id}/note` - Send note to user (admin/seller)
- `POST /api/seller-reports/{id}/replacement` - Give replacement credentials
- `POST /api/seller-reports/{id}/refund` - Process refund to user balance
- `GET /api/seller/{seller_id}/reports` - Get reports for seller's products

### Featured & Manual Order APIs
- `PUT /api/admin/seller-products/{product_id}/feature` - Toggle featured status
- `GET /api/store/featured-seller-products` - Get featured seller products for homepage
- `POST /api/store/manual-order/{order_id}/contact` - Submit buyer contact info for manual order

## Database Collections (Seller System)
- `seller_applications` - Pending, approved, rejected applications
- `sellers` - Approved sellers with shop info
- `seller_products` - Products listed by sellers
- `seller_product_stock` - Stock items for seller products
- `seller_orders` - Orders from seller stores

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
- Flash Sales Timer
- Deposit Bonus
