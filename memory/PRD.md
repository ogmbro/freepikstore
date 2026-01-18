# AI Cookies Store - Telegram E-commerce Bot

## Problem Statement
Build a Telegram bot e-commerce store for selling premium AI tools cookies (Freepik Premium, ChatGPT, Capcut, Elevenlabs). Features include admin panel, stock management, user management, deposit management with manual approval, support tickets, and multi-currency support.

## Architecture
- **Backend**: FastAPI (Python) on port 8001
- **Frontend**: React Admin Panel on port 3000  
- **Database**: MongoDB
- **Telegram Bot**: python-telegram-bot library (polling mode)

## User Personas
1. **Admin/Owner**: Manages stock, approves deposits, responds to support, configures pricing
2. **Telegram Users**: Buy accounts, deposit funds, request support

## Core Requirements
- [x] Telegram bot with inline keyboards
- [x] Cookie file upload (mass/single) with filename parsing
- [x] Stock management with credit/plan parsing from filename
- [x] User registration with currency selection (BDT/USD)
- [x] Manual deposit approval system
- [x] Support ticket system
- [x] Multi-currency with manual exchange rate
- [x] Payment method configuration
- [x] Product pricing per 100k credits

## What's Been Implemented (Jan 18, 2026)

### Backend (server.py)
- Complete Telegram bot with handlers for /start, buy, custom credit, deposit, profile, support
- REST API for admin panel (stats, stock, products, users, deposits, tickets, settings)
- Filename parsing: `[email@domain.com] Credits[123456] Plan[Premium+].txt`
- Price calculation based on plan type and credits
- Password-based admin authentication

### Frontend Admin Panel
- Login page with glassmorphism design
- Dashboard with bot status, stats, quick actions
- Stock Management (upload/view/delete)
- Products Management (pricing configuration)
- Users Management (view/edit balance)
- Deposits Management (approve/reject with tabs)
- Support Tickets (view/reply)
- Settings (exchange rate, payment methods, password)

### Telegram Bot Features
- Currency selection on first /start
- Main menu with inline keyboards
- Buy Account (random cookie distribution)
- Custom AI Credit ordering (shows available stock)
- Deposit flow (amount → method → proof → confirm)
- Profile with balance and purchase history
- Support system with issue types

## P0/P1/P2 Features Remaining
- **P0**: None (MVP complete)
- **P1**: 
  - Admin notification via Telegram for new deposits
  - Purchase history view in admin panel
- **P2**: 
  - Additional product types (ChatGPT, Capcut, Elevenlabs)
  - Referral system
  - Automated deposit verification

## Next Tasks
1. Add ADMIN_CHAT_ID to .env for Telegram notifications
2. Test Telegram bot flow end-to-end with real users
3. Add more products beyond Freepik
4. Implement purchase history page in admin panel
