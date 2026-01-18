# AI Cookies Store - Telegram E-commerce Bot

## Problem Statement
Build a Telegram bot e-commerce store for selling premium AI tools cookies (Freepik Premium, ChatGPT, Capcut, Elevenlabs). Features include admin panel, stock management, user management, deposit management with manual approval, support tickets, reseller system, and multi-currency support.

## Architecture
- **Backend**: FastAPI (Python) on port 8001
- **Frontend**: React Admin Panel on port 3000  
- **Database**: MongoDB
- **Telegram Bot**: python-telegram-bot library (polling mode)

## User Personas
1. **Admin/Owner**: Manages stock, approves deposits, responds to support, configures pricing, approves resellers
2. **Regular Users**: Buy accounts, deposit funds, request support
3. **Resellers**: Approved users who can bulk buy at wholesale prices

## Core Requirements
- [x] Telegram bot with keyboard buttons + inline where needed
- [x] Cookie file upload (mass/single) with filename parsing
- [x] Stock management with credit/plan parsing from filename
- [x] Stock list sorted by price (high to low) with BDT/USD columns
- [x] User registration with currency selection (BDT/USD)
- [x] Manual deposit approval system
- [x] Support ticket system
- [x] Multi-currency with manual exchange rate (auto-sync between currencies)
- [x] Payment method configuration
- [x] Product pricing per 100k credits
- [x] Reseller panel with approval system
- [x] Reseller pricing configuration (150tk default per account)

## What's Been Implemented

### Phase 1 (Jan 18, 2026)
- Complete Telegram bot with all handlers
- REST API for admin panel
- Admin panel with all pages

### Phase 2 (Jan 18, 2026)
- Stock list with pricing sorted high-to-low
- BDT and USD price columns with currency auto-sync
- Reseller system with approval toggle in Users page
- Reseller Panel button in Telegram bot (keyboard)
- Bulk buying for resellers (1, 2, 3, 5, 10 quantities)
- Reseller pricing configuration in Settings
- Changed main menu to keyboard buttons, inline where appropriate

### Telegram Bot Features
- **Keyboard Buttons**: Buy Account, Custom AI Credit, Reseller Panel, Deposit, Profile, Stock Status, Support
- **Reseller Panel**: Only approved resellers can access, shows wholesale pricing, quantity selection (1/2/3/5/10), sends files with summary
- **Deposit Flow**: Amount → Method → Proof → Confirm
- **Support**: Issue type selection with ticket creation

### Admin Panel Features
- Dashboard with bot status and stats
- Stock Management with price sorting dropdown (High/Low by Price/Credits)
- Products Management with pricing configuration
- Users Management with reseller approval toggle
- Deposits Management (approve/reject)
- Support Tickets
- Settings (exchange rate, reseller pricing, payment methods, password)

## P0/P1/P2 Features Remaining
- **P0**: None (MVP + Phase 2 complete)
- **P1**: 
  - Admin Telegram notifications for deposits
  - Purchase history page
- **P2**: 
  - Additional products (ChatGPT, Capcut, Elevenlabs)
  - Referral system

## Configuration
- **Bot Token**: 8106008102:AAHVo8N6QcsT96s2_lcnG2UoZYpw2d6p5aQ
- **Default Admin Password**: admin123
- **Default Exchange Rate**: 1 USD = 120 BDT
- **Default Reseller Price**: 150 BDT per account

## Next Tasks
1. Test Telegram bot flow with real users
2. Approve resellers via admin panel
3. Configure payment methods with real numbers
4. Upload initial stock
