# AI Bazaar - Digital Products Marketplace

## Original Problem Statement
Build a full-stack e-commerce platform called "AI Bazaar" as a marketplace for digital products including AI tools, streaming accounts, software, gaming, VPNs, etc.

## User's Preferred Language
English

## What's Been Implemented

### ✅ Latest Updates (January 29, 2026)

#### Product Folder System (NEW - Major Feature)
- [x] **Products as Folders** - Products like "Freepik Premium" are now parent items
- [x] Each folder can contain multiple stock items (individual accounts)
- [x] One image per product folder applies to all stock items by default
- [x] Optional custom image per stock item
- [x] Stock items have: email, password, price, credits, expiry date, notes
- [x] Clicking product on store → shows all available stock items to purchase

#### Dynamic Categories System (NEW)
- [x] **Admin Category Management** - Create/Edit/Delete categories
- [x] Categories have: name, slug, description, icon, color
- [x] 8 preset color gradients
- [x] Categories appear dynamically in frontend navbar dropdown
- [x] Filter products by category on shop page

#### Lenis Smooth Scrolling (NEW)
- [x] Installed `@studio-freight/lenis` for buttery smooth scrolling
- [x] Professional scrolling experience throughout the site

#### Scroll-to-Top Fix (NEW)
- [x] Automatically scrolls to top when navigating between pages
- [x] Fixed issue where clicking login from bottom of page didn't show top

#### New Admin Pages
- [x] `/admin/categories` - Category management with CRUD
- [x] `/admin/store-products` - Product folder management with stock items
- [x] Updated sidebar: Categories, Products (folder icon)

#### New APIs
- [x] `GET/POST/PUT/DELETE /api/admin/categories` - Category CRUD
- [x] `GET/POST/PUT/DELETE /api/admin/product-folders` - Product folder CRUD
- [x] `GET/POST/PUT/DELETE /api/admin/product-stock/{folder_id}` - Stock item CRUD
- [x] `POST /api/admin/product-stock/bulk-add` - Bulk CSV import for stock
- [x] `GET /api/store/categories` - Public categories
- [x] `GET /api/store/product-folders` - Public product folders
- [x] `GET /api/store/product-folders/{id}` - Product detail with stock items
- [x] `GET /api/store/featured-products` - Featured products for homepage

### Previous Updates (January 28, 2026)

#### Hero Slider System
- [x] **Auto-sliding hero banner** on homepage with smooth transitions
- [x] Slides auto-change every 5 seconds (pauses on hover)
- [x] Manual navigation with prev/next buttons and dot indicators
- [x] Support for gradient backgrounds or custom images
- [x] Admin panel: Full slider management (CRUD)
- [x] Image upload for slider backgrounds
- [x] Preset gradient color picker with 6 options
- [x] Custom gradient color selection
- [x] Reorder, activate/deactivate sliders

#### Categories Dropdown
- [x] **Prominent Categories button** in navbar (purple styled)
- [x] Dropdown shows dynamic categories with colorful icons
- [x] Mobile accordion-style categories in hamburger menu

#### Homepage Redesign
- [x] Compact slider height (320-380px)
- [x] Clean professional layout
- [x] Trust badges below slider
- [x] Featured products section
- [x] CTA section for resellers
- [x] "Why Choose Us" features

### Previous Updates (January 27, 2026)

#### Custom Logo
- [x] Custom store logo added to navbar and login page
- [x] Logo displayed at `/images/logo.jpg`

#### Social Login System
- [x] **Google OAuth** - Login with Google via Emergent Auth
- [x] **Telegram Login** - Users enter their Telegram ID to login
  - Verifies against bot's user database
  - Syncs balance, purchase history, membership status
  - Shows Telegram username, Premium/Reseller badges
- Creates/updates store_users record
- Syncs Google profile picture

### 3. Telegram Login
- User enters their Telegram User ID
- Must have started the bot first (/start)
- Syncs: name, username, balance, purchase history
- Shows: Premium status, Reseller badge, Membership type

## Code Architecture

```
/app/
├── backend/
│   ├── server.py           # All backend logic
│   └── uploads/products/   # Uploaded product images
├── frontend/
│   ├── public/images/      # Logo and static images
│   └── src/
│       ├── pages/store/    # Store pages
│       └── pages/          # Admin pages (StoreProducts.jsx)
```

## Routes

### Public Store
- `/store` - Homepage
- `/store/shop` - All products
- `/store/login` - Login (Google, Telegram, Email)
- `/store/register` - Registration
- `/store/account` - User dashboard

### Admin Panel
- `/admin/store-products` - Product management with upload & variants

## Database Collections

### Store Collections
- `store_users` - Website users (supports email, google, telegram auth)
- `store_products` - Products with variants
- `store_orders` - Orders
- `store_purchases` - Individual purchases

### Bot Collections
- `users` - Telegram bot users (linked for Telegram login)
- `purchases` - Bot purchase history

## Testing Status
- All core features tested and working
- Telegram login requires bot users in database

## Known Issues
- **ZiniPay Domain Mismatch** - Blocked, needs correct domain from user

## Credentials
- **Admin Panel:** password `admin123`
- **Telegram Bot Admin:** User ID `1517013110`
