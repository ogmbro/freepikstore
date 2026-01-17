# AI Tools Store - Telegram E-Commerce Bot

## Overview
A comprehensive Telegram bot e-commerce platform for selling premium AI tools (Freepik Premium cookies files). Features include:
- Telegram bot for customers to browse, purchase products, manage deposits, and get support
- Web-based admin panel for managing stock, users, pricing, payments, and support tickets
- Multi-currency support (BDT and USD)
- PostgreSQL database storage for persistent data (supports 24/7 deployment)

## Project Architecture

### Frontend (Admin Panel)
- **Framework:** React with TypeScript
- **Routing:** Wouter
- **Styling:** Tailwind CSS with shadcn/ui components
- **State Management:** TanStack Query
- **Location:** `/client/src/`

### Backend
- **Framework:** Express.js with TypeScript
- **Database:** PostgreSQL with Drizzle ORM
- **File Uploads:** Multer for cookie file uploads
- **Location:** `/server/`

### Telegram Bot
- **Library:** node-telegram-bot-api
- **Location:** `/server/bot.ts`

## Key Files

### Schema & Types
- `/shared/schema.ts` - Drizzle table definitions and Zod validation schemas
- `/server/db.ts` - Database connection configuration
- `/server/storage.ts` - DatabaseStorage class implementation

### Frontend Pages
- `/client/src/pages/dashboard.tsx` - Admin dashboard with stats
- `/client/src/pages/stock.tsx` - Product inventory management with pricing display and editing
- `/client/src/pages/upload.tsx` - Single and bulk product upload
- `/client/src/pages/users.tsx` - User management and role assignment
- `/client/src/pages/pricing.tsx` - Pricing configuration
- `/client/src/pages/deposits.tsx` - Deposit approval/rejection
- `/client/src/pages/payment-methods.tsx` - Payment gateway configuration
- `/client/src/pages/tickets.tsx` - Support ticket management
- `/client/src/pages/settings.tsx` - Bot settings

### Backend
- `/server/routes.ts` - All API endpoints
- `/server/storage.ts` - Database storage implementation using Drizzle ORM
- `/server/bot.ts` - Telegram bot logic
- `/server/migrate-data.ts` - One-time data migration script (JSON to PostgreSQL)

## Data Storage
All data is persisted in PostgreSQL database tables:
- `products` - Cookie files inventory
- `telegram_users` - Telegram users
- `orders` - Purchase history
- `deposits` - Deposit requests
- `support_tickets` - Support tickets
- `payment_gateways` - Payment gateways
- `pricing` - Pricing configuration
- `settings` - Bot settings (single row)

### Database Commands
- `npm run db:push` - Push schema changes to database
- `npx tsx server/migrate-data.ts` - Migrate existing JSON data to database (one-time)

## Product File Format
Cookie files should follow this naming pattern:
```
[email@example.com] Credits[123456] Plan[Premium+].txt
```

The bot automatically parses:
- Email from `[email]`
- Credits from `Credits[amount]`
- Plan type from `Plan[Premium, Premium+, Pro Team, or Essential]`
- Category: auto-assigned based on credits (below configurable threshold = "download_cookies", above = "regular")
- Download Limit: defaults to 100 per account
- Download Cookies Threshold: configurable in admin panel (default: 50,000 credits)

## Currency Exchange System
- Admin can set USD to BDT exchange rate in Settings page (default: 130 TK per $1)
- When users switch currency in Profile, their balance is automatically converted using the exchange rate
- All product prices display in the user's selected currency

## API Endpoints

### Dashboard
- `GET /api/dashboard/stats` - Get dashboard statistics

### Products
- `GET /api/products` - List all products
- `POST /api/products/upload` - Bulk upload (multipart/form-data)
- `POST /api/products/single` - Single product upload
- `PATCH /api/products/:id/price` - Update product custom prices
- `DELETE /api/products/:id` - Delete product

### Users
- `GET /api/users` - List all users
- `PATCH /api/users/:id/role` - Update user role
- `PATCH /api/users/:id/balance` - Update user balance
- `PATCH /api/users/:id/reseller` - Toggle reseller status

### Deposits
- `GET /api/deposits` - List all deposits
- `PATCH /api/deposits/:id/approve` - Approve deposit
- `PATCH /api/deposits/:id/reject` - Reject deposit

### Support Tickets
- `GET /api/tickets` - List all tickets
- `PATCH /api/tickets/:id/respond` - Respond to ticket

### Payment Gateways
- `GET /api/payment-gateways` - List all gateways
- `POST /api/payment-gateways` - Create gateway
- `PUT /api/payment-gateways/:id` - Update gateway
- `PATCH /api/payment-gateways/:id/toggle` - Toggle gateway status
- `DELETE /api/payment-gateways/:id` - Delete gateway

### Pricing
- `GET /api/pricing` - Get pricing
- `PUT /api/pricing` - Update pricing

### Settings
- `GET /api/settings` - Get settings
- `PUT /api/settings` - Update settings

## Environment Variables
- `TELEGRAM_BOT_TOKEN` - Telegram bot API token

## Telegram Bot Commands
- `/start` - Start the bot and show main menu

## Bot Features
1. **Currency Selection** - First-time users choose BDT or USD
2. **Products Menu** - View available stock by plan type with "Visit Store" button linking to Buy AI Credits
3. **Download Cookies** - Special category for low-credit accounts (<15k credits) at fixed 599 TK with 30-day warranty
4. **Buy AI Credits** - Browse and purchase specific accounts by credit amount (renamed from Custom AI Credits)
5. **Profile** - View balance, purchases, change currency with automatic balance conversion
6. **Deposits** - Submit payment for balance top-up
7. **Support** - Multi-platform contact system (Telegram, WhatsApp, Facebook) with dynamic availability
8. **Reseller Panel** - Approved resellers can purchase accounts at wholesale fixed price (BDT only)
9. **Purchase Confirmations** - All purchases require confirmation before processing (shows price, balance, and details)
10. **Terms & Conditions** - View store policies and terms via dedicated button
11. **Beautiful Welcome Message** - Enhanced welcome with balance, stock count, and feature highlights

## Pricing Logic
- Price is calculated per 100,000 credits
- Four plan types: Premium, Premium+, Pro Team (uses Premium+ rates), Essential (uses Premium rates)
- Separate rates for BDT and USD currencies
- Download Cookies: Fixed price (default 599 TK) for accounts below threshold (default 50k credits), includes warranty
- Reseller pricing: Fixed per-account price in BDT (configurable in settings, default 150 TK)
- Each account has 100 downloads limit tracked

## Discount Tiers
- 3 configurable discount tiers based on product price (in BDT)
- Each tier has: minimum price threshold, discount percentage, and enabled/disabled toggle
- Discounts apply automatically when product price meets or exceeds the tier threshold
- Higher tiers override lower ones (e.g., if Tier 2 is 1000 TK @ 10% and Tier 3 is 2000 TK @ 15%, a 2500 TK product gets 15% off)
- For USD users: price is converted to BDT to check tier eligibility, then discount is applied to the USD price
- Discounts are shown in purchase confirmations and success messages with original price crossed out
- Configure via admin panel Pricing page under "Discount Tiers" section

## Reseller Panel
- Admin can toggle reseller status for any user via the Users page
- Reseller price per account is configurable in Settings page
- Resellers can purchase 1, 2, 3, 5, or 10 accounts at once
- Reseller purchases use fixed BDT pricing (not credit-based calculation)
- Random accounts are selected and sent directly to the reseller upon purchase

## Support Platform Configuration
- Admin can configure 3 support platforms: Telegram, WhatsApp, Facebook
- Each platform has an enable/disable toggle and contact ID field:
  - Telegram: Username (e.g., yourusername)
  - WhatsApp: Phone number with country code (e.g., +8801712345678)
  - Facebook: Full page/profile URL
- When a user selects a disabled platform, they see a message directing them to enabled platforms
- When enabled, clicking on a platform opens a direct link to contact support

## Terms & Conditions
- Admin can configure terms and conditions text in the Settings page
- Users can view terms by clicking the "Terms" button in the main menu
- Terms are displayed with formatted layout and acceptance notice

## Custom Product Pricing
- Products can have custom BDT and/or USD prices set individually
- Custom prices override the calculated credit-based pricing
- Edit custom prices in the Stock page with inline editing
- When editing one currency, the other auto-syncs using the exchange rate
- Bot uses custom prices when set, otherwise falls back to calculated prices
