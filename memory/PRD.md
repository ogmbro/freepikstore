# AI Bazaar - Product Requirements Document

## Original Problem Statement
A full-featured web application for selling digital products (AI tool accounts, Freepik downloads) with a Telegram bot integration. The platform includes user authentication, admin panel, reseller system, and automated delivery.

## User Personas
1. **End Users** - Purchase digital products, download Freepik assets
2. **Resellers** - Buy in bulk at discounted rates, earn commissions
3. **Admins** - Manage products, users, pricing, and platform settings

## Core Requirements
- Web-based digital product store
- Freepik asset downloader (web + Telegram bot)
- User authentication (email/password + Google OAuth)
- Admin panel for full store management
- Telegram bot for downloads and user management
- Payment integration (balance system)
- Reseller program

---

## What's Been Implemented

### Authentication System ✅
- Email/password registration with email verification (OTP via Resend)
- Password reset functionality
- User session management

### Freepik Downloader ✅
- Web-based downloader with auth protection
- Free download feature (configurable daily limit)
- Paid download with balance deduction
- Admin-configurable pricing and free download settings

### Admin Panel ✅
- Dashboard with stats (users, stock, revenue)
- Product management
- User management
- Settings configuration:
  - General (exchange rate, reseller settings)
  - Freepik (free downloads, pricing)
  - Bot Config (tokens)
  - Support channels (Telegram, WhatsApp, Facebook)
  - Community Groups (Facebook/Telegram group links for homepage)
  - Payment methods

### Shop System ✅
- Product listing with category filtering
- Product filtering (removes invalid/demo products with price < ৳1)
- Featured products section
- Shopping cart functionality
- Seller products marketplace

### Homepage ✅
- Hero slider (admin configurable)
- Featured products
- Trust badges
- "Why Choose Us" section
- Reseller CTA
- Social Community Join buttons (admin configurable)
- Footer with links

### Telegram Bot (Partial)
- Basic commands working
- Download command (`/dl`) - needs image preview fix
- Price command (`/dlprice`) - needs database key fix

---

## Pending Issues

### P0 - Critical
1. ~~**Add Product page form not dynamic**~~ ✅ FIXED (Dec 2025)
2. **Bot preview image not showing** - `/dl` command doesn't display Freepik thumbnail
3. **`/dlprice` command broken** - Uses wrong database key
4. **Core Freepik downloader broken** - Bot and Web downloads failing (requires valid cookies)

### P1 - High Priority
1. **User balance not updating in real-time** - Stale balance across UI components
2. **Direct Google Login** - Replace redirect with popup-based auth
3. **Soft animations** - Add CSS transitions to Freepik downloader page

### P2 - Backlog
1. **Refactor server.py** - Break into modular structure (routes/, bot/, services/)
2. **Wildcard subdomains** - Reseller mini-website feature
3. **Telegram Bot may freeze during downloads** - Needs verification

---

## Technical Architecture

### Backend
- FastAPI (Python)
- MongoDB
- Puppeteer (Node.js) for Freepik downloads
- python-telegram-bot for Telegram integration
- Resend for transactional emails

### Frontend
- React 18
- Tailwind CSS
- Framer Motion
- Shadcn/UI components
- React Router

### Key Collections (MongoDB)
- `users` - Email/password auth users
- `store_users` - Store customers
- `settings` - Global app settings
- `stock` - Freepik cookie stock (includes `downloads_available`, `downloads_limit`, `downloads_used`)
- `freepik_downloads` - Download tracking
- `store_products` - Digital products
- `product_folders` - Product categories/folders
- `reseller_applications` - Reseller applications
- `purchases` - Purchase records (includes `downloads_available` for cookie purchases)

---

## API Endpoints

### Public
- `/api/store/products` - Get products (filtered)
- `/api/store/categories` - Get categories
- `/api/store/social-groups` - Get social group links
- `/api/freepik/price` - Get download price
- `/api/freepik/stats` - Get download statistics

### Auth
- `/api/auth/register` - User registration
- `/api/auth/login` - User login
- `/api/auth/verify-email` - Email verification
- `/api/auth/forgot-password` - Password reset request
- `/api/auth/reset-password` - Password reset

### Protected
- `/api/freepik/download` - Download Freepik asset
- `/api/user-status` - Get user status and free download eligibility

### Admin
- `/api/admin/settings` - Get/Update settings
- `/api/admin/settings/support` - Update support settings

---

## Last Updated
December 2025

### Recent Changes (Dec 2025)
- **Freepik Downloader Balance Bug Fix:** ✅
  - Fixed critical bug where users were charged even when download failed
  - Frontend now properly detects JSON error responses (by checking Content-Type header)
  - Balance is only updated in UI AFTER successful file download
  - Error messages like "User not found" now display properly instead of being downloaded as files

- **Product Delivery Credential Display Fix:** ✅
  - Fixed credential type detection in purchase success modal and purchases page
  - Cookie type now shows "Cookie:" label with scrollable content (not "Email: COOKIE")
  - License Key type shows "License Key:" label
  - Other type shows "Credential:" label
  - Email/Password type continues to show "Email:" and "Password:" labels

- **Add Product Form Dynamic Fields Fix:** ✅
  - Fixed credential type dropdown to dynamically render different input fields
  - Email/Password, Cookie, License Key, and Other credential types now show appropriate input fields
  - Stock list preview now displays type badges with color coding (E/P=blue, Cookie=amber, Key=green, Other=purple)
  - Fixed "Product Created" success state to also render dynamic fields based on selected credential type
  - Delivery type toggle correctly shows/hides credential section
  
- **Deposit System:** Complete deposit flow for web app with admin approval and email notifications

### February 2026
- **Download Cookies - Download Limit Check Feature:**
  - When user buys an account, bot now checks if it has ≥50 available downloads
  - If selected account has <50 downloads, bot automatically finds another account of the same plan type
  - If no valid accounts with ≥50 downloads found → User is refunded (balance not deducted)
  - Admin is notified when stock is running low (≤3 accounts of a plan type)
  - Admin is notified when all accounts of a plan type have insufficient downloads
  - Download limit info (`downloads_available`, `downloads_limit`, `downloads_used`) now stored in stock collection
  - `/add` command now captures and stores download limit info

### December 2025
- Added reseller application login requirement
- Added seller platform link field to reseller form
- Moved social buttons to footer
- Shop shows product folders + featured seller products
- Comprehensive testing: 100% pass rate
