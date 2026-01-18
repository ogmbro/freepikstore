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

### 2. Download Cookies (Credits < 15k)
- Fixed price: 599 tk per cookie
- 100 download limit per cookie
- 30 days replacement warranty

### 3. Reseller Panel (Approved users only)
- Fixed price: 150 tk per account (configurable)
- Bulk buying: 1, 2, 3, 5, 10 accounts
- 18 hours warranty

## Bot Keyboard Menu
- 💎 Custom AI Credit
- 📥 Download Cookies
- 🏪 Reseller Panel
- 💰 Deposit
- 👤 Profile
- 📦 Stock Status
- 🆘 Support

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

## Admin Panel Settings
- General: Exchange rate, Reseller pricing, Download cookies pricing, Admin password
- Support: Configure Telegram/WhatsApp/Facebook channels (enable/disable + contact info)
- Messages: Welcome message, Terms for Reseller/AI Credit/Download
- Payment: Add/remove payment methods

## What's Been Implemented
- [x] All Freepik plans (Premium, Premium+, Pro, Team, Essential)
- [x] Custom AI Credit section (>= 15k credits)
- [x] Download Cookies section (< 15k credits, 599tk, 100 downloads)
- [x] Reseller Panel with approval system
- [x] Configurable support channels
- [x] Customizable welcome message and terms
- [x] Multi-currency (BDT/USD) with manual exchange rate
- [x] Payment methods configuration
- [x] Deposit management with approval/rejection
- [x] Stock sorted by price (high to low)

## Next Tasks
1. Deploy the app for 24/7 bot uptime
2. Configure real payment method numbers
3. Upload initial cookie stock
4. Approve resellers via admin panel
