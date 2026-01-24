# AI Cookies Store - Telegram E-commerce Bot

## Problem Statement
Build a Telegram bot e-commerce store for selling premium AI tools cookies (Freepik Premium, Pro, Team, Essential, ChatGPT, Capcut, Elevenlabs). Features include admin panel, stock management, user management, deposit management with manual approval, support system with configurable channels, reseller system, and multi-currency support.

## Architecture
- **Backend**: FastAPI (Python) on port 8001
- **Frontend**: React Admin Panel on port 3000  
- **Database**: MongoDB
- **Telegram Bot**: python-telegram-bot library (polling mode)

## Freepik Plans & Pricing
| Plan | Price per 100k Credits |
|------|----------------------|
| Premium | 300 tk |
| Essential | 300 tk |
| Premium+ | 350 tk |
| Pro | 350 tk |
| Team | 350 tk |

## Product Sections

### 1. Custom AI Credit (Credits >= 15k)
- Shows accounts with 15,000+ AI credits
- Price calculated based on plan and credits
- 24 hours warranty
- Each cookie sold to 1 person only

### 2. Download Cookies (Credits < 15k)
- Fixed price: 599 tk per cookie
- **100 downloads/day limit** (Freepik account feature - daily download limit)
- 30 days replacement warranty
- Each cookie sold to 1 person only

### 3. Reseller Panel (Approved users only)
- Fixed price: 150 tk per account (configurable)
- Bulk buying: 1, 2, 3, 5, 10 accounts
- 18 hours warranty
- Styled buttons with emojis: 1️⃣, 2️⃣, 3️⃣, 5️⃣, 🔟

## Bot Keyboard Menu
- 💎 Custom AI Credit
- 📥 Download Cookies
- 🏪 Reseller Panel
- 💰 Deposit
- 👤 Profile
- 📦 Stock Status
- 🆘 Support

## Terms & Conditions (Per Section)
- **Custom AI Credit**: 24 hours warranty - refund if invalid within 24 hours
- **Download Cookies**: 30 days warranty - refund if damaged within 30 days, 100 downloads/day limit
- **Reseller Panel**: 18 hours warranty - refund if invalid/damaged within 18 hours

## Support System
- Configurable channels: Telegram, WhatsApp, Facebook
- Admin can enable/disable each channel
- Disabled channels show "not available" message with alternatives
- Contact info configurable in admin panel

## Configuration
- **Bot Token**: 8106008102:AAHVo8N6QcsT96s2_lcnG2UoZYpw2d6p5aQ
- **Default Admin Password**: admin123
- **Exchange Rate**: 1 USD = 120 BDT
- **Reseller Price**: 150 BDT per account
- **Download Cookies Price**: 599 BDT per cookie

## Admin Panel Features
- **Settings**: Exchange rate, Reseller pricing, Download cookies pricing, Admin password
- **Support**: Configure Telegram/WhatsApp/Facebook channels (enable/disable + contact info)
- **Messages**: Welcome message, Terms for Reseller/AI Credit/Download
- **Payment**: Add/remove payment methods
- **Stock**: Upload single .txt files OR bulk .zip files

## What's Been Implemented
- [x] All Freepik plans (Premium, Premium+, Pro, Team, Essential)
- [x] Custom AI Credit section (>= 15k credits) with dynamic T&C
- [x] Download Cookies section (< 15k credits, 599tk, 100 DL/day) with dynamic T&C
- [x] Reseller Panel with emoji buttons (1️⃣, 2️⃣, 3️⃣, 5️⃣, 🔟) and dynamic T&C
- [x] Configurable support channels
- [x] Customizable welcome message and terms
- [x] Multi-currency (BDT/USD) with manual exchange rate
- [x] Payment methods configuration
- [x] Deposit management with approval/rejection
- [x] Stock sorted by price (high to low)
- [x] Stock upload: Single .txt AND bulk .zip file support
- [x] Membership system with base distribution
- [x] In-Bot Admin Panel (/admin command)
- [x] **Reseller Application System** - Self-service application flow with admin approval (Jan 2026)
- [x] **Cookie Checker (/ck command)** - Check Freepik cookie validity, premium status, credits, plan details (Jan 2026)

## Cookie Checker (/ck command)
**How to use:**
1. Send/forward a cookie file OR paste cookie text as message
2. Reply to that file/message with `/ck`

**Supported Formats:**
- JSON (EditThisCookie browser extension export)
- Netscape (cookies.txt format)
- Semicolon-separated (e.g., `GR_TOKEN=xxx; _ga=yyy`)
- Key=value pairs (one per line)

**What it checks:**
- Cookie validity (session API)
- Premium status
- Account name, email, plan
- Credits available/total
- Payment status
- Next billing date

## Deposit Flow
1. User clicks "💰 Deposit" button
2. Bot asks for deposit amount
3. User enters amount → Bot shows payment methods
4. User selects method → Bot shows professional invoice with:
   - Payment address/number
   - Instructions to send exact amount
   - Request for Transaction ID or Screenshot
5. User sends TxID or Screenshot
6. Bot shows confirmation with all details
7. User confirms → Request sent to:
   - Admin Telegram (@OGM010, ID: 1517013110)
   - Web Admin Panel
8. Admin approves/rejects from Telegram or Web Panel
9. User gets notification of approval/rejection

## Membership System
**Pricing:**
- 7 Days: $25 USD (configurable)
- 30 Days: $55 USD (configurable)

**How it works:**
1. User buys membership → Auto-assigned to a Base
2. Each Base has max 5 members (configurable)
3. All members in same Base receive SAME accounts
4. Members collect once every 24 hours
5. Daily accounts limit: 5-15 (configurable from admin)

**Base System:**
- Base 1, Base 2, Base 3... auto-created as users join
- All members in Base 1 get identical accounts
- All members in Base 2 get identical accounts (different from Base 1)
- Auto-fills bases before creating new ones

**Admin Panel - Cloud Upload:**
- Upload cookies (.txt or .zip) for membership distribution
- Click "Distribute to Bases" to assign accounts
- Configure daily limits, membership prices, max members per base
- View all bases and their member counts

## Reseller Application System (NEW - Jan 2026)
**Flow:**
1. Non-reseller clicks "🏪 Reseller Panel"
2. Bot shows benefits and "📝 Apply for Reseller" button
3. User clicks Apply → Bot prompts for platform link (Facebook/Telegram/Website)
4. User sends link → Application saved with "pending" status
5. Admin (ID: 1517013110) receives notification with user info + Approve/Reject buttons
6. Admin clicks Approve → User becomes reseller, gets notification
7. Admin clicks Reject → Application rejected, user notified
8. Users with pending application see "⏳ Application Pending" message

**Database Collection:** `reseller_applications`
- Fields: `id`, `user_telegram_id`, `username`, `platform_link`, `status`, `created_at`, `approved_at`/`rejected_at`

## Private VIP Base System (Updated - Jan 2026)
**What is it:**
- A premium VIP membership tier with lifetime access
- All VIP members receive the SAME accounts daily (like regular bases)
- Users can BUY VIP membership for ৳10,000 BDT (configurable)
- Separate from regular time-limited membership

**How VIP Works (Same Accounts for All):**
1. First VIP member collecting that day → system picks X random accounts from Cloud Stock
2. These accounts are saved as "today's VIP distribution"
3. All other VIP members collecting that day get the SAME accounts
4. New distribution happens next day

**VIP Purchase Flow:**
1. User clicks "🎫 Membership" → sees VIP option
2. Clicks "👑 VIP Lifetime - ৳10,000"
3. Balance deducted → Added to VIP Base automatically
4. Receives beautiful invoice message
5. Can collect daily accounts forever

**Admin Features (via /admin → Membership → Private VIP Base):**
- Add/Remove VIP members manually
- Set VIP Daily Limit (accounts per day)
- Set VIP Price (default: ৳10,000 BDT)
- View all VIP members (shows 💰 = purchased, 👤 = admin-added)

**Beautiful Invoice Messages:**
- Purchase confirmation with styled invoice
- Daily collection with detailed account summaries
- Each cookie file has styled capture message

**Key Settings:**
- `vip_daily_limit`: Accounts per day (default: 5)
- `vip_membership_price`: Price in BDT (default: 10,000)

**Database Collections:**
- `private_base`: VIP members (`telegram_id`, `added_by`, `price_paid`)
- `vip_distributions`: Daily distribution records (same accounts for all VIP)
- `private_vip_claims`: Individual claim history

## Refund System (NEW - Jan 2026)
**How it works:**
1. User replies to their purchased cookie file with `/refund`
2. Bot checks warranty period based on purchase type
3. Bot validates the cookie - if invalid within warranty → Auto refund!

**Warranty Periods:**
- Reseller accounts: **18 hours**
- Custom AI Credit: **24 hours**
- Download Cookies: **30 days**

**Refund Flow:**
1. `/refund` → Reply to purchased cookie file
2. Bot finds the purchase record
3. Checks if within warranty period
4. Validates cookie with Freepik API
5. If INVALID within warranty → Refund to balance automatically
6. If VALID → Refund denied (cookie still works)
7. If warranty expired → Refund denied
8. Admin receives notification of all refunds

**Database Collections:**
- `refunds`: Refund history (`user_telegram_id`, `stock_id`, `amount`, `reason`, `created_at`)

## Next Tasks
1. Deploy the app for 24/7 bot uptime
2. Configure real payment method numbers
3. Upload initial cookie stock

## Key Files
- `/app/backend/server.py` - Main backend with API + Telegram bot
- `/app/frontend/src/pages/Settings.jsx` - Admin settings page
- `/app/frontend/src/pages/Stock.jsx` - Stock management with upload
- `/app/frontend/src/pages/Users.jsx` - User management
