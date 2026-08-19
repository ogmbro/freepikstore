import sys
import os
import asyncio
import requests
from curl_cffi import requests as curl_cffi_requests
import resend
print("[BOOT] server.py loading started...", file=sys.stderr, flush=True)

from fastapi import FastAPI, APIRouter, HTTPException, UploadFile, File, Form, Depends, Request
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import io
import logging
import re
import base64
import random
import hashlib
import hmac
import secrets
import tempfile
import shutil
import zipfile
try:
    import rarfile
except ImportError:
    rarfile = None
try:
    from playwright.async_api import async_playwright
    PLAYWRIGHT_AVAILABLE = True
except ImportError:
    PLAYWRIGHT_AVAILABLE = False
    print("[BOOT] Playwright not available", file=sys.stderr)

# Import Freepik downloader module
try:
    import freepik_downloader
    FREEPIK_DOWNLOADER_AVAILABLE = True
    print("[BOOT] Freepik downloader module loaded", file=sys.stderr)
except ImportError as e:
    FREEPIK_DOWNLOADER_AVAILABLE = False
    print(f"[BOOT] Freepik downloader not available: {e}", file=sys.stderr)

import json
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime, timezone, timedelta
from contextlib import asynccontextmanager
import httpx

# Telegram Bot
from telegram import Bot, Update, InlineKeyboardButton, InlineKeyboardMarkup, ReplyKeyboardMarkup, KeyboardButton
from telegram.ext import Application, CommandHandler, CallbackQueryHandler, MessageHandler, filters

# CryptoPay
try:
    from crypto_pay_api_sdk.cryptopay import Crypto as CryptoPay
except ImportError:
    CryptoPay = None

print("[BOOT] All imports completed successfully", file=sys.stderr, flush=True)

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ.get('MONGO_URL')
if not mongo_url:
    print("[BOOT] FATAL: MONGO_URL environment variable is not set!", file=sys.stderr, flush=True)
    sys.exit(1)

# Configure for MongoDB Atlas compatibility (TLS certificates + timeouts)
import certifi
mongo_kwargs = {
    "serverSelectionTimeoutMS": 30000,
    "connectTimeoutMS": 30000,
    "socketTimeoutMS": 60000,
}
# Use certifi CA bundle for Atlas TLS connections
if "mongodb+srv" in mongo_url or "mongodb.net" in mongo_url:
    mongo_kwargs["tlsCAFile"] = certifi.where()
    print("[BOOT] MongoDB Atlas detected - using certifi TLS certificates", file=sys.stderr, flush=True)

client = AsyncIOMotorClient(mongo_url, **mongo_kwargs)

# Determine database name: prefer DB_NAME env, then parse from MONGO_URL, fallback to default
db_name = os.environ.get('DB_NAME', '')
if not db_name:
    db_name = 'ai_cookies_store'

# For Atlas: extract the authorized database from the connection string
# Atlas users are typically only authorized on the database specified in the URI
from urllib.parse import urlparse
try:
    parsed = urlparse(mongo_url.replace("mongodb+srv://", "mongodb://", 1))
    url_db = parsed.path.lstrip('/').split('?')[0]
    if url_db:
        db_name = url_db
        print(f"[BOOT] Using database name from MONGO_URL: {db_name}", file=sys.stderr, flush=True)
except Exception as e:
    print(f"[BOOT] Could not parse DB name from URL: {e}", file=sys.stderr, flush=True)

db = client[db_name]
print(f"[BOOT] MongoDB client created for db={db_name}", file=sys.stderr, flush=True)

# Telegram Bot Token - Must be set in environment
TELEGRAM_BOT_TOKEN = os.environ.get('TELEGRAM_BOT_TOKEN', '')
if not TELEGRAM_BOT_TOKEN:
    print("[BOOT] WARNING: TELEGRAM_BOT_TOKEN not set - bot features disabled", file=sys.stderr, flush=True)
ADMIN_TELEGRAM_ID = os.environ.get('ADMIN_TELEGRAM_ID', '1517013110')

# Log token info for debugging (masked for security)
_token_prefix = TELEGRAM_BOT_TOKEN[:15] if TELEGRAM_BOT_TOKEN else "NOT_SET"
_token_suffix = TELEGRAM_BOT_TOKEN[-10:] if TELEGRAM_BOT_TOKEN else "NOT_SET"
print(f"[STARTUP] Bot Token: {_token_prefix}...{_token_suffix}")
ADMIN_PASSWORD_HASH = None

# Magnific (Freepik) purchase statuses that must be REJECTED — account is not active/usable.
# Covers: payment problems, cancellations, paused/on-hold, expired.
# NOTE: `non_renewed` is NOT in this set because it just means "won't auto-renew".
# Such accounts can still be active until `purchaseNextBillingDate` — handled separately.
REJECTED_PURCHASE_STATUSES = {
    'unpaid', 'payment_failed', 'payment failed', 'failed', 'past_due',
    'cancelled', 'canceled', 'suspended', 'inactive',
    'on_hold', 'on hold', 'hold',
    'expired', 'ended', 'trial_expired', 'pending_payment', 'pending payment',
}

# Statuses where the subscription is wind-down but may still be VALID until next billing.
# We accept these IF the next billing date is in the future.
WINDDOWN_STATUSES = {'non_renewed', 'non-renewed', 'non_renewing', 'non-renewing', 'paused'}

def is_rejected_status(status: str) -> bool:
    """Return True if the given purchase status indicates a non-deliverable account."""
    if not status:
        return False
    return str(status).strip().lower().replace('-', '_') in {s.replace('-', '_') for s in REJECTED_PURCHASE_STATUSES}


# ============================================================
# Freepik stock collection helpers
# The bot writes new Freepik accounts to `db.stock` (canonical).
# Historic accounts live in `db.freepik_stock`.
# The storefront folder `freepik-main` must show items from BOTH.
# ============================================================
async def freepik_stock_count():
    """Return the combined unsold-stock count across both Freepik collections."""
    a = await db.stock.count_documents({"sold": {"$ne": True}})
    b = await db.freepik_stock.count_documents({"sold": {"$ne": True}})
    return a + b


async def freepik_stock_find(query=None, projection=None, limit=None):
    """Return concatenated items from both Freepik collections (db.stock + db.freepik_stock)."""
    q = query or {}
    proj = projection or {"_id": 0}
    a_cursor = db.stock.find(q, proj)
    b_cursor = db.freepik_stock.find(q, proj)
    if limit:
        a_cursor = a_cursor.limit(limit)
        b_cursor = b_cursor.limit(limit)
    a_items = await a_cursor.to_list(limit or 10000)
    b_items = await b_cursor.to_list(limit or 10000)
    return a_items + b_items


async def freepik_stock_aggregate(pipeline):
    """Aggregate across both Freepik collections and combine. Best for simple group-by-plan stats."""
    a = await db.stock.aggregate(pipeline).to_list(1000)
    b = await db.freepik_stock.aggregate(pipeline).to_list(1000)
    return a + b

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# CryptoPay Configuration
CRYPTOPAY_API_TOKEN = os.environ.get('CRYPTOPAY_API_TOKEN')
crypto_pay = None
if CRYPTOPAY_API_TOKEN and CryptoPay:
    crypto_pay = CryptoPay(token=CRYPTOPAY_API_TOKEN)
    logger.info("CryptoPay initialized successfully")
elif not CryptoPay:
    logger.warning("CryptoPay SDK not available - payment features disabled")

# ZiniPay Configuration (bKash, Nagad, Rocket)
ZINIPAY_API_KEY = os.environ.get('ZINIPAY_API_KEY', '')
ZINIPAY_CREATE_URL = "https://api.zinipay.com/v1/payment/create"
ZINIPAY_VERIFY_URL = "https://api.zinipay.com/v1/payment/verify"
if ZINIPAY_API_KEY:
    logger.info("ZiniPay initialized successfully")

# ============================================================================
# NOWPayments Configuration (Crypto payments — sole active gateway)
# ============================================================================
NOWPAYMENTS_API_KEY = os.environ.get('NOWPAYMENTS_API_KEY', '')
NOWPAYMENTS_IPN_SECRET = os.environ.get('NOWPAYMENTS_IPN_SECRET', '')
NOWPAYMENTS_PUBLIC_KEY = os.environ.get('NOWPAYMENTS_PUBLIC_KEY', '')
NOWPAYMENTS_BASE_URL = os.environ.get('NOWPAYMENTS_BASE_URL', 'https://api.nowpayments.io/v1').rstrip('/')
if NOWPAYMENTS_API_KEY and NOWPAYMENTS_IPN_SECRET:
    logger.info("NOWPayments initialized successfully")
else:
    logger.warning("NOWPayments not fully configured — deposits disabled")

# Email Configuration - Pre-configured (no env variables needed)
# Brevo API for fast email delivery
BREVO_API_KEY = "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"
SENDER_EMAIL_ADDR = "mdrakib50338@gmail.com"
SENDER_NAME = "Ai Bazaar"

# Resend as fallback (optional)
RESEND_API_KEY = os.environ.get('RESEND_API_KEY', 're_QXheTiqC_911EACxjd8R6fPghUWXqfzdv')

logger.info(f"[EMAIL] Pre-configured with Brevo API")
logger.info(f"[EMAIL] SENDER: {SENDER_NAME} <{SENDER_EMAIL_ADDR}>")

def send_email(to_email: str, subject: str, html_content: str) -> bool:
    """Send email via Brevo API (fast) - pre-configured, no setup needed"""
    logger.info(f"[EMAIL] Sending email to {to_email}")
    
    # Use Brevo API (fast and reliable)
    try:
        response = requests.post(
            "https://api.brevo.com/v3/smtp/email",
            headers={
                "api-key": BREVO_API_KEY,
                "Content-Type": "application/json",
                "Accept": "application/json"
            },
            json={
                "sender": {"name": SENDER_NAME, "email": SENDER_EMAIL_ADDR},
                "to": [{"email": to_email}],
                "subject": subject,
                "htmlContent": html_content
            },
            timeout=15
        )
        if response.status_code in [200, 201]:
            logger.info(f"[EMAIL] ✅ Sent to {to_email}")
            return True
        else:
            logger.warning(f"[EMAIL] Brevo failed: {response.status_code} - {response.text[:100]}")
    except Exception as e:
        logger.warning(f"[EMAIL] Brevo error: {e}")
    
    # Fallback to Resend API
    if RESEND_API_KEY:
        try:
            resend.api_key = RESEND_API_KEY
            resend.Emails.send({
                "from": f"{SENDER_NAME} <{SENDER_EMAIL_ADDR}>",
                "to": to_email,
                "subject": subject,
                "html": html_content
            })
            logger.info(f"[EMAIL] ✅ Sent via Resend to {to_email}")
            return True
        except Exception as e:
            logger.error(f"[EMAIL] Resend error: {e}")
    
    logger.error(f"[EMAIL] ❌ Failed to send to {to_email}")
    return False

logger.info("[EMAIL] ✅ Email service ready (Brevo + Resend fallback)")

# Initialize Telegram Bot - will be properly initialized in startup with DB token
bot = None  # Initialized later with correct token
telegram_app = None

# Global proxy setting for cookie validation (optional)
VALIDATION_PROXY = None  # Set via /setproxy command

def get_bot():
    """Get the bot instance - uses telegram_app.bot if available"""
    global bot, telegram_app
    if telegram_app and telegram_app.bot:
        return telegram_app.bot
    return bot

# ============== PYDANTIC MODELS ==============

class UserCreate(BaseModel):
    telegram_id: str
    username: Optional[str] = None
    currency: str = "BDT"

class UserResponse(BaseModel):
    id: str
    telegram_id: str
    username: Optional[str] = None
    balance: float = 0.0
    currency: str = "BDT"
    total_purchases: int = 0
    is_reseller: bool = False
    created_at: str

class ProductCreate(BaseModel):
    name: str
    description: str
    price_per_100k_premium: float = 300.0
    price_per_100k_premium_plus: float = 350.0
    price_per_100k_pro: float = 350.0
    price_per_100k_team: float = 350.0
    price_essential_monthly: float = 499.0
    reseller_price_per_account: float = 150.0
    download_warranty_days: int = 30
    ai_credit_warranty_hours: int = 24
    reseller_warranty_hours: int = 18
    active: bool = True

class ProductResponse(BaseModel):
    id: str
    name: str
    description: str
    price_per_100k_premium: float
    price_per_100k_premium_plus: float
    price_per_100k_pro: float
    price_per_100k_team: float
    price_essential_monthly: float
    reseller_price_per_account: float
    download_warranty_days: int
    ai_credit_warranty_hours: int
    reseller_warranty_hours: int
    active: bool
    created_at: str

class StockItem(BaseModel):
    id: str
    product_id: str
    filename: str
    email: str
    credits: int
    plan: str
    file_content: str
    sold: bool = False
    sold_to: Optional[str] = None
    sold_at: Optional[str] = None
    created_at: str

class StockPriceUpdate(BaseModel):
    stock_id: str
    price_bdt: Optional[float] = None
    price_usd: Optional[float] = None

class DepositRequest(BaseModel):
    user_telegram_id: str
    amount: float
    currency: str
    payment_method: str
    transaction_id: Optional[str] = None
    screenshot_base64: Optional[str] = None

class DepositResponse(BaseModel):
    id: str
    user_telegram_id: str
    amount: float
    currency: str
    payment_method: str
    status: str
    transaction_id: Optional[str] = None
    has_screenshot: bool
    created_at: str

class SupportTicket(BaseModel):
    id: str
    user_telegram_id: str
    issue_type: str
    message: str
    status: str
    admin_reply: Optional[str] = None
    created_at: str

class SettingsUpdate(BaseModel):
    exchange_rate: Optional[float] = None
    payment_methods: Optional[List[dict]] = None
    admin_password: Optional[str] = None
    reseller_price_per_account: Optional[float] = None
    download_cookies_price: Optional[float] = None
    reseller_discount_percent: Optional[float] = None
    support_channels: Optional[dict] = None
    welcome_message: Optional[str] = None
    terms_reseller: Optional[str] = None
    terms_ai_credit: Optional[str] = None
    terms_download: Optional[str] = None
    deposit_agent_username: Optional[str] = None
    bot_token: Optional[str] = None
    cryptopay_token: Optional[str] = None
    skip_cookie_validation: Optional[bool] = None
    auto_swap_invalid_cookies: Optional[bool] = None
    # Freepik settings
    freepik_api_key: Optional[str] = None
    freepik_download_price: Optional[float] = None
    freepik_free_enabled: Optional[bool] = None
    freepik_free_daily_limit: Optional[int] = None
    shop_name: Optional[str] = None
    shop_logo: Optional[str] = None
    # Social group links
    social_groups: Optional[dict] = None
    # Custom domain for payment callbacks
    custom_domain: Optional[str] = None
    # Web payment methods (separate from bot)
    web_payment_methods: Optional[dict] = None

class AdminLogin(BaseModel):
    password: str

class PurchaseRecord(BaseModel):
    id: str
    user_telegram_id: str
    product_name: str
    plan: str
    credits: int
    price: float
    currency: str
    purchase_type: str
    created_at: str

# ============== SELLER SYSTEM MODELS ==============

class SellerApplicationCreate(BaseModel):
    shop_name: str
    whatsapp_number: str
    telegram_username: Optional[str] = None

class SellerProductCreate(BaseModel):
    name: str
    description: str
    price: float
    reseller_price: Optional[float] = None  # Special price for approved resellers
    category: Optional[str] = None
    image_url: Optional[str] = None
    delivery_type: str = "instant"  # instant or manual
    credential_type: Optional[str] = None  # email_password, cookie, license_key
    warranty_days: int = 0

class SellerProductStockCreate(BaseModel):
    product_id: str
    credentials: str  # The actual credential content

# ============== HELPER FUNCTIONS ==============

def format_credits(credits: int, show_total: int = None) -> str:
    """Format credits in human readable format like 10k, 100k, 1.5 Million"""
    def format_number(num):
        if num >= 1000000:
            # Format millions
            if num % 1000000 == 0:
                return f"{num // 1000000} Million"
            else:
                return f"{num / 1000000:.1f} Million".rstrip('0').rstrip('.')
        elif num >= 1000:
            # Format thousands
            if num % 1000 == 0:
                return f"{num // 1000}k"
            else:
                return f"{num / 1000:.1f}k".rstrip('0').rstrip('.')
        else:
            return str(num)
    
    if show_total and show_total > 0:
        return f"Available: {format_number(credits)} | Total: {format_number(show_total)}"
    return format_number(credits)

def parse_filename(filename: str) -> dict:
    """Parse filename patterns:
    Pattern 1: [admin@umine.com] Credits[545783] Plan[Premium+].txt
    Pattern 2: Credits [7425] [info@oxibloom.com] [Premium] [monthly]
    Pattern 3: Credits[7425] [info@oxibloom.com] [Premium] [monthly]
    """
    result = {"email": "", "credits": 0, "plan": "", "billing": ""}
    
    # Find email - any [text@text] pattern
    email_match = re.search(r'\[([^\]]+@[^\]]+)\]', filename)
    if email_match:
        result["email"] = email_match.group(1).strip()
    
    # Find credits - multiple patterns
    # Pattern: Credits[number] or Credits [number]
    credits_match = re.search(r'Credits\s*\[(\d+)\]', filename, re.IGNORECASE)
    if credits_match:
        result["credits"] = int(credits_match.group(1))
    
    # Find plan - Pattern: Plan[text] or after email in [text] format
    plan_match = re.search(r'Plan\[([^\]]+)\]', filename, re.IGNORECASE)
    if plan_match:
        result["plan"] = plan_match.group(1).strip()
    else:
        # For pattern 2: Credits [num] [email] [Plan] [billing]
        # Find all bracketed values
        all_brackets = re.findall(r'\[([^\]]+)\]', filename)
        
        for item in all_brackets:
            item_lower = item.lower().strip()
            # Skip if it's email or number
            if '@' in item or item.isdigit():
                continue
            # Check if it's a known plan type
            if any(plan_type in item_lower for plan_type in ['premium', 'essential', 'pro', 'team', 'free']):
                result["plan"] = item.strip()
            # Check if it's billing type
            elif any(billing in item_lower for billing in ['monthly', 'yearly', 'annual', 'lifetime']):
                result["billing"] = item.strip()
    
    return result

def calculate_price(credits: int, plan: str, pricing: dict) -> float:
    """Calculate price based on credits and plan
    Pricing: Premium & Essential = 300tk per 100k
             Premium+, Pro, Team = 350tk per 100k
    """
    plan_lower = plan.lower().replace("+", "_plus").replace(" ", "_")
    
    if "premium_plus" in plan_lower or "premium+" in plan.lower():
        rate = pricing.get("price_per_100k_premium_plus", 350)
    elif "pro" in plan_lower:
        rate = pricing.get("price_per_100k_pro", 350)  # Same as Premium+
    elif "team" in plan_lower:
        rate = pricing.get("price_per_100k_team", 350)  # Same as Premium+
    elif "essential" in plan_lower:
        rate = pricing.get("price_per_100k_essential", 300)  # Same as Premium
    elif "premium" in plan_lower:
        rate = pricing.get("price_per_100k_premium", 300)
    else:
        rate = pricing.get("price_per_100k_premium", 300)
    
    return round((credits / 100000) * rate, 2)

def get_item_price(stock_item: dict, pricing: dict) -> float:
    """Get price for a stock item - uses custom price if set, otherwise calculates"""
    if stock_item.get('custom_price_bdt'):
        return stock_item['custom_price_bdt']
    return calculate_price(stock_item['credits'], stock_item['plan'], pricing)

def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode()).hexdigest()

def generate_id() -> str:
    return secrets.token_hex(12)

async def get_settings():
    settings = await db.settings.find_one({"type": "global"}, {"_id": 0})
    if not settings:
        default_settings = {
            "type": "global",
            "exchange_rate": 120.0,
            "reseller_price_per_account": 150.0,
            "download_cookies_price": 599.0,
            "reseller_discount_percent": 10.0,
            "payment_methods": [
                {"name": "BKash", "number": "01XXXXXXXXX", "active": True},
                {"name": "Nagad", "number": "01XXXXXXXXX", "active": True},
                {"name": "LTC", "address": "ltc1q...", "active": True},
                {"name": "TRX", "address": "T...", "active": True},
                {"name": "BEP20", "address": "0x...", "active": True},
                {"name": "Binance ID", "id": "123456789", "active": True}
            ],
            "support_channels": {
                "telegram": {"enabled": True, "username": "@OGM010"},
                "whatsapp": {"enabled": True, "number": "+880XXXXXXXXXX"},
                "facebook": {"enabled": False, "link": "https://facebook.com/"}
            },
            "welcome_message": """✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨

    🎨 𝐅𝐑𝐄𝐄𝐏𝐈𝐊 𝐏𝐑𝐄𝐌𝐈𝐔𝐌 𝐒𝐇𝐎𝐏 🎨

✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨

Hey there! 👋 Welcome to the #1 Freepik Premium Cookie Store!

━━━━━━━━━━━━━━━━━━━━━━━━━━

🎨 *WHAT WE OFFER:*

┏━━━━━━━━━━━━━━━━━━━━━━┓
┃  🍪 Freepik Premium Cookies  ┃
┃  💎 High Credit Accounts      ┃
┃  🔄 Daily Fresh Stock         ┃
┗━━━━━━━━━━━━━━━━━━━━━━┛

━━━━━━━━━━━━━━━━━━━━━━━━━━

💎 *WHY CHOOSE US?*

   ✅ Instant Cookie Delivery
   ✅ 24/7 Support (@OGM010)
   ✅ Best Prices in Market
   ✅ Verified Premium Accounts
   ✅ Replacement Warranty

━━━━━━━━━━━━━━━━━━━━━━━━━━

🛡️ *Your satisfaction is our priority!*

📌 *Select your currency to start:*""",
            "terms_reseller": """📋 *Terms for Resellers Account:*
━━━━━━━━━━━━━━━━━━━━
• Wholesale accounts have AI Credits (Minimum 18k - Maximum 20000k)
• If you find the account invalid or get account damaged within 18 hours, we will refund your balance
• Reseller accounts are for bulk purchases only
• Please check account validity immediately after purchase
━━━━━━━━━━━━━━━━━━━━""",
            "terms_ai_credit": """📋 *Terms for AI Credit Purchase:*
━━━━━━━━━━━━━━━━━━━━
• All accounts have a maximum warranty of 24 hours
• Usually our accounts last up to 30 days
• If the account gets damaged within 24 hours, we will replace it
• Please verify credits immediately after purchase
• No refund after 24 hours warranty period
━━━━━━━━━━━━━━━━━━━━""",
            "terms_download": """📋 *Terms for Download Cookies:*
━━━━━━━━━━━━━━━━━━━━
• All accounts have 30 days replacement warranty
• If your account gets damaged within 30 days after purchase, we will refund it
• Keep your cookie file secure and don't share
• Contact support immediately if you face any issues
━━━━━━━━━━━━━━━━━━━━""",
            "deposit_agent_username": "OGM010",
            "membership_prices": {
                "7_days": 25,
                "30_days": 55
            },
            "daily_accounts_limit": 5,
            "max_members_per_base": 5,
            "vip_daily_limit": 5,
            "vip_membership_price": 10000,
            "admin_password_hash": hash_password("@OGM010b")
        }
        await db.settings.insert_one(default_settings)
        return default_settings
    return settings

async def convert_currency(amount: float, from_currency: str, to_currency: str) -> float:
    if from_currency == to_currency:
        return amount
    settings = await get_settings()
    rate = settings.get("exchange_rate", 120)
    if from_currency == "USD" and to_currency == "BDT":
        return amount * rate
    elif from_currency == "BDT" and to_currency == "USD":
        return amount / rate
    return amount

# ============== TELEGRAM BOT HANDLERS ==============

# Admin Telegram ID - read from .env (ADMIN_TELEGRAM_ID), with hardcoded fallback
ADMIN_TELEGRAM_ID = os.environ.get('ADMIN_TELEGRAM_ID', '1517013110')
ADMIN_USERNAME = os.environ.get('ADMIN_USERNAME', 'OGM010')

def get_main_keyboard():
    """Get main menu keyboard buttons"""
    keyboard = [
        [KeyboardButton("📥 Freepik Downloader")],
        [KeyboardButton("💎 Buy AI Credit"), KeyboardButton("📥 Download Cookies")],
        [KeyboardButton("🏪 Reseller Panel"), KeyboardButton("💰 Deposit")],
        [KeyboardButton("👤 Profile"), KeyboardButton("🎫 Membership")],
        [KeyboardButton("🆘 Support")]
    ]
    return ReplyKeyboardMarkup(keyboard, resize_keyboard=True)

def get_admin_keyboard():
    """Get admin panel keyboard"""
    keyboard = [
        [InlineKeyboardButton("👥 User Management", callback_data="admin_users")],
        [InlineKeyboardButton("💰 Balance Management", callback_data="admin_balance")],
        [InlineKeyboardButton("🎫 Membership Management", callback_data="admin_membership")],
        [InlineKeyboardButton("📦 Stock Management", callback_data="admin_stock")],
        [InlineKeyboardButton("📢 Broadcast Message", callback_data="admin_broadcast")],
        [InlineKeyboardButton("🆘 Support Info", callback_data="admin_support"), InlineKeyboardButton("💳 Payment", callback_data="admin_payment")],
        [InlineKeyboardButton("📊 Statistics", callback_data="admin_stats")],
        [InlineKeyboardButton("⚙️ Settings", callback_data="admin_settings")],
        [InlineKeyboardButton("❌ Close Panel", callback_data="admin_close")]
    ]
    return InlineKeyboardMarkup(keyboard)

async def admin_command(update: Update, context):
    """Handle /admin command - Only accessible by @OGM010"""
    user = update.effective_user
    telegram_id = str(user.id)
    
    # Check if user is admin
    if telegram_id != ADMIN_TELEGRAM_ID and user.username != ADMIN_USERNAME:
        await update.message.reply_text(
            "❌ *Access Denied*\n\nYou are not authorized to access the admin panel.",
            parse_mode='Markdown'
        )
        return
    
    # Clear any ongoing flows
    context.user_data.clear()
    
    # Get quick stats
    total_users = await db.users.count_documents({})
    total_stock = await db.stock.count_documents({"sold": False})
    pending_deposits = await db.deposits.count_documents({"status": "pending"})
    active_members = await db.memberships.count_documents({"is_active": True})
    
    # Escape underscores in username for Markdown
    admin_username_safe = (user.username or 'Admin').replace('_', '\\_')
    
    text = f"""
🔐 *ADMIN CONTROL PANEL*

━━━━━━━━━━━━━━━━━━━━
👋 Welcome, @{admin_username_safe}!
━━━━━━━━━━━━━━━━━━━━

📊 *Quick Stats:*
👥 Total Users: *{total_users}*
📦 Available Stock: *{total_stock}*
💰 Pending Deposits: *{pending_deposits}*
🎫 Active Members: *{active_members}*

━━━━━━━━━━━━━━━━━━━━
Select an option below:
"""
    
    await update.message.reply_text(text, reply_markup=get_admin_keyboard(), parse_mode='Markdown')


async def check_cookie_command(update: Update, context):
    """Handle /ck command - Check cookie validity and credits
    Supports: Reply to file with /ck OR Reply to text message with /ck
    """
    cookie_content = None
    
    # Check if this is a reply to a message
    if update.message.reply_to_message:
        replied_msg = update.message.reply_to_message
        
        # Check if it's a document (file)
        if replied_msg.document:
            checking_msg = await update.message.reply_text("🔄 *Downloading and checking cookie...*", parse_mode='Markdown')
            try:
                file = await context.bot.get_file(replied_msg.document.file_id)
                file_bytes = await file.download_as_bytearray()
                raw_bytes = bytes(file_bytes)
                
                # Try to decode with multiple encodings
                cookie_content = None
                encodings_to_try = ['utf-8', 'utf-8-sig', 'utf-16', 'utf-16-le', 'utf-16-be', 'cp1252', 'iso-8859-1', 'latin-1']
                
                for encoding in encodings_to_try:
                    try:
                        cookie_content = raw_bytes.decode(encoding)
                        logger.info(f"Successfully decoded file with {encoding}")
                        break
                    except (UnicodeDecodeError, LookupError):
                        continue
                
                # Final fallback: decode with errors='replace' to handle any byte
                if cookie_content is None:
                    cookie_content = raw_bytes.decode('utf-8', errors='replace')
                    logger.info("Used UTF-8 with replacement characters")
                
                # Remove BOM if present
                if cookie_content.startswith('\ufeff'):
                    cookie_content = cookie_content[1:]
                    
            except Exception as e:
                logger.error(f"Error downloading/decoding file: {e}")
                await checking_msg.edit_text(f"❌ *Error downloading file:* {str(e)[:100]}", parse_mode='Markdown')
                return
        
        # Check if it's a text message
        elif replied_msg.text:
            checking_msg = await update.message.reply_text("🔄 *Checking cookie...*", parse_mode='Markdown')
            cookie_content = replied_msg.text
    
    # No reply - show usage instructions
    if not cookie_content:
        await update.message.reply_text(
            """
🍪 *Cookie Checker*

━━━━━━━━━━━━━━━━━━━━
*How to use:*

📄 *For cookie file:*
1️⃣ Send/forward the cookie file
2️⃣ Reply to that file with /ck

📝 *For cookie text:*
1️⃣ Send the cookies as a text message
2️⃣ Reply to that message with /ck

━━━━━━━━━━━━━━━━━━━━
*Supported formats:*
• JSON (EditThisCookie export)
• Netscape (cookies.txt)
• key=value pairs
━━━━━━━━━━━━━━━━━━━━
""",
            parse_mode='Markdown'
        )
        return
    
    # Process the cookie content
    await process_cookie_check(checking_msg, cookie_content)


async def add_stock_command(update: Update, context):
    """Handle /add command - Admin adds cookie file to stock by replying to a file
    For ZIP/RAR: validates all and adds only valid ones
    For single file: validates and adds
    Only admin can use this command
    
    Usage:
    - /add - Add all valid cookies from file
    - /add 20 - Add only first 20 valid cookies from file
    """
    telegram_id = update.message.from_user.id
    
    # Check if admin
    if str(telegram_id) != ADMIN_TELEGRAM_ID:
        await update.message.reply_text("❌ Only admin can use this command!")
        return
    
    # Parse limit from command arguments
    limit = None
    if context.args and len(context.args) > 0:
        try:
            limit = int(context.args[0])
            if limit <= 0:
                await update.message.reply_text("❌ Limit must be a positive number!")
                return
        except ValueError:
            await update.message.reply_text("❌ Invalid limit! Use `/add 20` to add only 20 cookies.", parse_mode='Markdown')
            return
    
    # Must be a reply to a document
    if not update.message.reply_to_message or not update.message.reply_to_message.document:
        await update.message.reply_text(
            """
📦 *Add Stock Command*

━━━━━━━━━━━━━━━━━━━━
*How to use:*

1️⃣ Send a cookie file or ZIP/RAR
2️⃣ Reply with /add
3️⃣ Bot validates cookies ✅
4️⃣ Only VALID cookies added!

━━━━━━━━━━━━━━━━━━━━
*Options:*
• `/add` \\- Add ALL valid cookies
• `/add 20` \\- Add only first 20 valid
• `/add 50` \\- Add only first 50 valid

━━━━━━━━━━━━━━━━━━━━
*Supported:*
• Single \\.txt file
• ZIP file \\(validates all\\)
• RAR file \\(validates all\\)

_Use /madd for bulk upload WITHOUT validation_
""",
            parse_mode='MarkdownV2'
        )
        return
    
    replied_msg = update.message.reply_to_message
    filename = replied_msg.document.file_name or "cookie.txt"
    
    # Check if ZIP or RAR - handle bulk with validation
    if filename.lower().endswith(('.zip', '.rar')):
        await add_archive_with_validation(update, context, replied_msg, filename, limit=limit)
        return
    
    # Single file handling
    processing_msg = await update.message.reply_text("🔄 *Validating & adding...*", parse_mode='Markdown')
    
    try:
        # Download the file
        file = await context.bot.get_file(replied_msg.document.file_id)
        file_bytes = await file.download_as_bytearray()
        raw_bytes = bytes(file_bytes)
        
        # Decode file content
        cookie_content = None
        encodings_to_try = ['utf-8', 'utf-8-sig', 'utf-16', 'utf-16-le', 'utf-16-be', 'cp1252', 'iso-8859-1', 'latin-1']
        
        for encoding in encodings_to_try:
            try:
                cookie_content = raw_bytes.decode(encoding)
                break
            except (UnicodeDecodeError, LookupError):
                continue
        
        if cookie_content is None:
            cookie_content = raw_bytes.decode('utf-8', errors='replace')
        
        if cookie_content.startswith('\ufeff'):
            cookie_content = cookie_content[1:]
        
        # Validate the cookie to get details
        await processing_msg.edit_text("🔄 *Validating cookie...*", parse_mode='Markdown')
        validation = await validate_cookie_for_purchase(cookie_content)
        
        # Debug log
        logger.info(f"[/add] Validation result: account_type={validation.get('account_type')}, team_name={validation.get('team_name')}")
        
        # Extract details from validation
        email = validation.get('email', 'Unknown')
        plan = validation.get('plan', 'Premium')
        credits = validation.get('credits', 0)
        credits_total = validation.get('credits_total', 0)
        is_valid = validation.get('valid', False)
        is_premium = validation.get('is_premium', False)
        account_type = validation.get('account_type', 'Individual')
        team_name = validation.get('team_name', 'N/A')
        team_members = validation.get('team_members', 0)
        country = validation.get('country', 'N/A')
        status = validation.get('status', 'N/A')
        next_billing = validation.get('next_billing', 'N/A')
        payment_brand = validation.get('payment_brand', 'N/A')
        card_last4 = validation.get('card_last4', '')
        # Download limit info
        downloads_available = validation.get('downloads_available', 0)
        downloads_limit = validation.get('downloads_limit', 0)
        downloads_used = validation.get('downloads_used', 0)
        
        # REJECT FREE/Invalid accounts - only add premium accounts
        if not is_valid or not is_premium:
            error_reason = validation.get('error', 'Not a premium account')
            await processing_msg.edit_text(
                f"""
❌ *Cannot Add - Not Premium!*

━━━━━━━━━━━━━━━━━━━━
📧 Email: `{email}`
🎯 Plan: *{plan}*
❌ Reason: *{error_reason}*
━━━━━━━━━━━━━━━━━━━━

⚠️ Only PREMIUM accounts can be added to stock!
Free accounts are rejected.
""",
                parse_mode='Markdown'
            )
            return
        
        # REJECT UNPAID / Payment Failed / Non-renewed / On-hold / Expired accounts
        if is_rejected_status(status):
            await processing_msg.edit_text(
                f"""
❌ *Cannot Add - Inactive Account!*

━━━━━━━━━━━━━━━━━━━━
📧 Email: `{email}`
🎯 Plan: *{plan}*
💳 Status: *{status}*
━━━━━━━━━━━━━━━━━━━━

⚠️ This account is not active (status: *{status}*).
Only accounts with *active* subscription status are accepted.
Rejected: unpaid, payment failed, non-renewed, on hold, paused, expired, cancelled, suspended.
""",
                parse_mode='Markdown'
            )
            return
        
        # Check if already exists in stock
        existing = await db.stock.find_one({"email": email, "sold": {"$ne": True}})
        if existing:
            await processing_msg.edit_text(
                f"⚠️ *Already in Stock!*\n\n"
                f"📧 Email: `{email}`\n"
                f"This account is already in stock.",
                parse_mode='Markdown'
            )
            return
        
        # Get default product
        product = await db.products.find_one({"active": True}, {"_id": 0})
        product_id = product['id'] if product else None
        
        # Auto-set price based on credits
        # If credits between 18k-20k, set price to 150 BDT (reseller price)
        custom_price = None
        price_note = ""
        if 18000 <= credits <= 20000:
            custom_price = 150
            price_note = f"\n💰 Auto Price: *৳{custom_price}* (18k-20k range)"
        
        # Add to stock with ALL validation details
        stock_id = generate_id()
        stock_data = {
            "id": stock_id,
            "file_content": base64.b64encode(raw_bytes).decode('utf-8'),
            "filename": filename,
            "email": email,
            "plan": plan,
            "credits": credits,
            "credits_total": credits_total,
            "product_id": product_id,
            "sold": False,
            "added_by": "admin_command",
            "added_at": datetime.now(timezone.utc).isoformat(),
            "account_type": account_type,
            "team_name": team_name,
            "team_members": team_members,
            "country": country,
            "status": status,
            "next_billing": next_billing,
            "payment_brand": payment_brand,
            "card_last4": card_last4,
            # Download limit tracking
            "downloads_available": downloads_available,
            "downloads_limit": downloads_limit,
            "downloads_used": downloads_used
        }
        
        if custom_price:
            stock_data["custom_price_bdt"] = custom_price
        
        await db.stock.insert_one(stock_data)
        
        # Get updated stock count
        total_stock = await db.stock.count_documents({"sold": {"$ne": True}})
        
        status_icon = "✅" if is_valid else "⚠️"
        status_text = "Valid" if is_valid else "May be expired"
        
        # Format credits display
        def format_num(num):
            if num >= 1000000:
                if num % 1000000 == 0:
                    return f"{num // 1000000} Million"
                else:
                    return f"{num / 1000000:.1f} Million".rstrip('0').rstrip('.')
            elif num >= 1000:
                if num % 1000 == 0:
                    return f"{num // 1000}k"
                else:
                    return f"{num / 1000:.1f}k".rstrip('0').rstrip('.')
            return str(num)
        
        if credits_total > 0:
            credits_display = f"💎 Total Credit: *{format_num(credits_total)}*\n💎 Available Credit: *{format_num(credits)}*"
        else:
            credits_display = f"💎 Credits: *{format_num(credits)}*"
        
        # Add download limit info
        if downloads_limit > 0:
            downloads_display = f"\n📥 Downloads: *{downloads_available}/{downloads_limit}* available"
        else:
            downloads_display = ""
        
        # Build team info - show plan type for non-team accounts
        team_info = ""
        if account_type == 'Team Owner':
            team_info = f"👥 Account: *Team Owner*\n🏢 Team: *{team_name}*\n👤 Members: *{team_members}*\n"
        elif account_type == 'Team Member':
            team_info = f"👥 Account: *Team Member*\n🏢 Team: *{team_name}*\n"
        else:
            # Show plan type for individual accounts (Premium, Pro, Essential, etc.)
            plan_type_display = plan if plan and plan != 'N/A' else 'Individual'
            team_info = f"👤 Account: *{plan_type_display}*\n"
        
        # Country flag
        country_flags = {
            "US": "🇺🇸", "UK": "🇬🇧", "GB": "🇬🇧", "CA": "🇨🇦", "AU": "🇦🇺", "DE": "🇩🇪", "FR": "🇫🇷",
            "ES": "🇪🇸", "IT": "🇮🇹", "BR": "🇧🇷", "MX": "🇲🇽", "IN": "🇮🇳", "JP": "🇯🇵", "AD": "🇦🇩"
        }
        country_flag = country_flags.get(country.upper() if country else '', '🌍')
        
        await processing_msg.edit_text(
            f"""
✅ *Added to Stock!*

━━━━━━━━━━━━━━━━━━━━
📧 Email: `{email}`
🎯 Plan: *{plan}*
{country_flag} Country: *{country}*
{credits_display}{downloads_display}
━━━━━━━━━━━━━━━━━━━━
{team_info}━━━━━━━━━━━━━━━━━━━━
{status_icon} Status: *{status_text}*{price_note}
📦 Total Stock: *{total_stock}*
━━━━━━━━━━━━━━━━━━━━
""",
            parse_mode='Markdown'
        )
        
    except Exception as e:
        logger.error(f"Add stock error: {e}")
        await processing_msg.edit_text(
            f"❌ *Error adding to stock:*\n\n{str(e)[:200]}",
            parse_mode='Markdown'
        )


async def add_archive_with_validation(update, context, replied_msg, filename, limit=None):
    """Handle ZIP/RAR files with validation - only add valid cookies
    
    Args:
        limit: Optional max number of valid cookies to add
    """
    
    limit_text = f" (max {limit})" if limit else ""
    processing_msg = await update.message.reply_text(
        f"🔄 *Downloading archive...*{limit_text}",
        parse_mode='Markdown'
    )
    
    try:
        import zipfile
        import rarfile
        import tempfile
        import shutil
        import asyncio
        
        # Download the file
        file = await context.bot.get_file(replied_msg.document.file_id)
        file_bytes = await file.download_as_bytearray()
        raw_bytes = bytes(file_bytes)
        
        # Create temp directory
        temp_dir = tempfile.mkdtemp()
        archive_path = os.path.join(temp_dir, filename)
        
        # Save archive
        with open(archive_path, 'wb') as f:
            f.write(raw_bytes)
        
        await processing_msg.edit_text(
            "🔄 *Extracting files...*",
            parse_mode='Markdown'
        )
        
        # Extract files
        extracted_files = []
        
        if filename.lower().endswith('.zip'):
            with zipfile.ZipFile(archive_path, 'r') as zf:
                all_files = zf.namelist()
                logger.info(f"ZIP contains {len(all_files)} items")
                for name in all_files:
                    logger.info(f"ZIP entry: '{name}'")
                    # Skip directories and macOS metadata
                    if name.endswith('/') or '__MACOSX' in name:
                        continue
                    basename = os.path.basename(name)
                    # If basename is empty, file might be at root - use full name
                    if not basename:
                        basename = name
                    logger.info(f"Checking basename: '{basename}' - endswith .txt: {basename.lower().endswith('.txt')}")
                    if basename.lower().endswith('.txt') and not basename.startswith('.'):
                        try:
                            content = zf.read(name)
                            extracted_files.append({
                                'filename': basename,
                                'content': content
                            })
                            logger.info(f"✓ Extracted: {basename}")
                        except Exception as e:
                            logger.error(f"Error reading {name}: {e}")
        
        elif filename.lower().endswith('.rar'):
            try:
                with rarfile.RarFile(archive_path, 'r') as rf:
                    all_files = rf.namelist()
                    logger.info(f"RAR contains {len(all_files)} items")
                    for name in all_files:
                        logger.info(f"RAR entry: '{name}'")
                        # Skip directories
                        if name.endswith('/'):
                            continue
                        basename = os.path.basename(name)
                        if not basename:
                            basename = name
                        logger.info(f"Checking basename: '{basename}' - endswith .txt: {basename.lower().endswith('.txt')}")
                        if basename.lower().endswith('.txt') and not basename.startswith('.'):
                            try:
                                content = rf.read(name)
                                extracted_files.append({
                                    'filename': basename,
                                    'content': content
                                })
                                logger.info(f"✓ Extracted: {basename}")
                            except Exception as e:
                                logger.error(f"Error reading {name}: {e}")
            except Exception as e:
                logger.error(f"RAR error: {e}")
                await processing_msg.edit_text(
                    f"❌ *Error reading RAR file:*\n\n{str(e)[:200]}\n\n_Try using ZIP format instead._",
                    parse_mode='Markdown'
                )
                shutil.rmtree(temp_dir, ignore_errors=True)
                return
        
        # Cleanup temp
        shutil.rmtree(temp_dir, ignore_errors=True)
        
        if not extracted_files:
            await processing_msg.edit_text(
                "❌ *No .txt files found in archive!*",
                parse_mode='Markdown'
            )
            return
        
        limit_info = f" (max {limit})" if limit else ""
        await processing_msg.edit_text(
            f"🔄 *Validating {len(extracted_files)} cookies...*{limit_info}\n\n"
            f"✅ Valid: 0\n"
            f"❌ Invalid: 0",
            parse_mode='Markdown'
        )
        
        # Get default product
        product = await db.products.find_one({"active": True}, {"_id": 0})
        product_id = product['id'] if product else None
        
        # Validate and add files
        valid_count = 0
        invalid_count = 0
        skipped_count = 0
        price_auto_count = 0
        limit_reached = False
        
        # Track emails added in this session to avoid duplicates within same batch
        session_added_emails = set()
        
        for i, file_data in enumerate(extracted_files):
            # Check if limit is reached
            if limit and valid_count >= limit:
                limit_reached = True
                break
                
            # Yield to event loop - allow bot to respond to other users
            await asyncio.sleep(0.1)
            
            try:
                file_content = file_data['content']
                file_name = file_data['filename']
                
                # Decode content
                cookie_content = None
                encodings = ['utf-8', 'utf-8-sig', 'utf-16', 'cp1252', 'latin-1']
                for enc in encodings:
                    try:
                        cookie_content = file_content.decode(enc)
                        break
                    except:
                        continue
                
                if not cookie_content:
                    cookie_content = file_content.decode('utf-8', errors='replace')
                
                # Parse filename for details (initial email from filename)
                parsed = parse_filename(file_name)
                initial_email = parsed.get('email', '')
                
                # Validate the cookie
                validation = await validate_cookie_for_purchase(cookie_content)
                
                if not validation or not validation.get('valid'):
                    invalid_count += 1
                    # Add 1 second delay between checks
                    await asyncio.sleep(1)
                    continue
                
                # Cookie is valid - extract ALL details
                credits = validation.get('credits', parsed.get('credits', 0))
                credits_total = validation.get('credits_total', 0)
                plan = validation.get('plan', parsed.get('plan', 'Premium'))
                email = validation.get('email', initial_email)  # Get email from validation
                account_type = validation.get('account_type', 'Individual')
                team_name = validation.get('team_name', 'N/A')
                team_members = validation.get('team_members', 0)
                country = validation.get('country', 'N/A')
                
                # Check for duplicate - AFTER getting email from validation
                if email:
                    # Check if already added in this session (same batch)
                    if email.lower() in session_added_emails:
                        skipped_count += 1
                        logger.info(f"[/add] Skipping duplicate in session: {email}")
                        continue
                    
                    # Check if already exists in database
                    existing = await db.stock.find_one({"email": {"$regex": f"^{re.escape(email)}$", "$options": "i"}, "sold": {"$ne": True}})
                    if existing:
                        skipped_count += 1
                        logger.info(f"[/add] Skipping duplicate in DB: {email}")
                        continue
                status = validation.get('status', 'N/A')
                next_billing = validation.get('next_billing', 'N/A')
                payment_brand = validation.get('payment_brand', 'N/A')
                card_last4 = validation.get('card_last4', '')
                # Download limit info
                downloads_available = validation.get('downloads_available', 0)
                downloads_limit = validation.get('downloads_limit', 0)
                downloads_used = validation.get('downloads_used', 0)
                
                # REJECT UNPAID / Payment Failed / Non-renewed / On-hold / Expired accounts
                if is_rejected_status(status):
                    invalid_count += 1
                    logger.info(f"[/madd] Rejecting inactive account: {email} - status: {status}")
                    continue
                
                # Auto-set price for 18k-20k credits
                custom_price = None
                if 18000 <= credits <= 20000:
                    custom_price = 150
                    price_auto_count += 1
                
                # Add to stock with ALL details
                stock_data = {
                    "id": generate_id(),
                    "file_content": base64.b64encode(file_content).decode('utf-8'),
                    "filename": file_name,
                    "email": email,
                    "plan": plan,
                    "credits": credits,
                    "credits_total": credits_total,
                    "product_id": product_id,
                    "sold": False,
                    "added_by": "admin_validated_upload",
                    "added_at": datetime.now(timezone.utc).isoformat(),
                    "account_type": account_type,
                    "team_name": team_name,
                    "team_members": team_members,
                    "country": country,
                    "status": status,
                    "next_billing": next_billing,
                    "payment_brand": payment_brand,
                    "card_last4": card_last4,
                    # Download limit tracking
                    "downloads_available": downloads_available,
                    "downloads_limit": downloads_limit,
                    "downloads_used": downloads_used
                }
                
                if custom_price:
                    stock_data["custom_price_bdt"] = custom_price
                
                await db.stock.insert_one(stock_data)
                valid_count += 1
                
                # Track this email in session to avoid duplicates in same batch
                if email:
                    session_added_emails.add(email.lower())
                
                # Add 1 second delay between checks
                await asyncio.sleep(1)
                
                # Update progress every file (since we have 1 sec delay anyway)
                try:
                    # Format account type for display
                    type_short = "👥" if account_type == 'Team Owner' else "👤"
                    # Show plan name for non-team accounts
                    type_display = account_type if account_type in ['Team Owner', 'Team Member'] else (plan if plan and plan != 'N/A' else 'Individual')
                    
                    # Format credits for display
                    def format_num(num):
                        if num >= 1000000:
                            return f"{num / 1000000:.1f}M".rstrip('0').rstrip('.')
                        elif num >= 1000:
                            return f"{num // 1000}k"
                        return str(num)
                    
                    await processing_msg.edit_text(
                        f"🔄 *Checking cookies one by one...*\n\n"
                        f"📊 Progress: {i + 1}/{len(extracted_files)}\n"
                        f"━━━━━━━━━━━━━━━━━━━━\n"
                        f"✅ Valid: {valid_count}\n"
                        f"❌ Invalid: {invalid_count}\n"
                        f"⏭️ Skipped: {skipped_count}\n"
                        f"━━━━━━━━━━━━━━━━━━━━\n"
                        f"📝 Last: `{email[:20]}...`\n"
                        f"{type_short} Type: *{type_display}*\n"
                        f"💎 Credits: *{format_num(credits)}*",
                        parse_mode='Markdown'
                    )
                except:
                    pass
                
            except Exception as e:
                logger.error(f"Error validating {file_data.get('filename', 'unknown')}: {e}")
                invalid_count += 1
        
        # Get final stock count
        total_stock = await db.stock.count_documents({"sold": {"$ne": True}})
        
        # Build limit message
        limit_msg = ""
        if limit_reached:
            limit_msg = f"\n🎯 *Limit Reached:* {limit} cookies added\n"
        elif limit:
            limit_msg = f"\n🎯 *Limit:* {limit} (not reached)\n"
        
        await processing_msg.edit_text(
            f"""
✅ *Validated Upload Complete!*

━━━━━━━━━━━━━━━━━━━━
📁 Files Found: *{len(extracted_files)}*
✅ Valid & Added: *{valid_count}*
❌ Invalid (skipped): *{invalid_count}*
⏭️ Duplicates: *{skipped_count}*
💰 Auto-priced (৳150): *{price_auto_count}*{limit_msg}
━━━━━━━━━━━━━━━━━━━━
📦 Total Stock: *{total_stock}*
━━━━━━━━━━━━━━━━━━━━

_Only valid cookies were added!_
""",
            parse_mode='Markdown'
        )
        
    except Exception as e:
        logger.error(f"Archive validation error: {e}")
        await processing_msg.edit_text(
            f"❌ *Error:*\n\n{str(e)[:300]}",
            parse_mode='Markdown'
        )


async def mass_add_stock_command(update: Update, context):
    """Handle /madd command - Admin bulk adds cookie files from ZIP/RAR without checking
    Only admin can use this command
    """
    telegram_id = update.message.from_user.id
    
    # Check if admin
    if str(telegram_id) != ADMIN_TELEGRAM_ID:
        await update.message.reply_text("❌ Only admin can use this command!")
        return
    
    # Must be a reply to a document
    if not update.message.reply_to_message or not update.message.reply_to_message.document:
        await update.message.reply_text(
            """
📦 *Mass Add Stock Command*

━━━━━━━━━━━━━━━━━━━━
*How to use:*

1️⃣ Send a ZIP or RAR file containing cookies
2️⃣ Reply to that file with /madd
3️⃣ All cookies will be added WITHOUT checking!

━━━━━━━━━━━━━━━━━━━━
*Supported formats:* `.zip`, `.rar`

_Use /add for single file with validation_
""",
            parse_mode='Markdown'
        )
        return
    
    replied_msg = update.message.reply_to_message
    filename = replied_msg.document.file_name or ""
    
    # Check if ZIP or RAR
    if not filename.lower().endswith(('.zip', '.rar')):
        await update.message.reply_text(
            "❌ Please reply to a *.zip* or *.rar* file!",
            parse_mode='Markdown'
        )
        return
    
    processing_msg = await update.message.reply_text(
        "🔄 *Downloading archive...*",
        parse_mode='Markdown'
    )
    
    try:
        import zipfile
        import rarfile
        import tempfile
        import shutil
        
        # Download the file
        file = await context.bot.get_file(replied_msg.document.file_id)
        file_bytes = await file.download_as_bytearray()
        raw_bytes = bytes(file_bytes)
        
        # Create temp directory
        temp_dir = tempfile.mkdtemp()
        archive_path = os.path.join(temp_dir, filename)
        
        # Save archive
        with open(archive_path, 'wb') as f:
            f.write(raw_bytes)
        
        await processing_msg.edit_text(
            "🔄 *Extracting files...*",
            parse_mode='Markdown'
        )
        
        # Extract files
        extracted_files = []
        
        if filename.lower().endswith('.zip'):
            with zipfile.ZipFile(archive_path, 'r') as zf:
                all_files = zf.namelist()
                logger.info(f"ZIP contains {len(all_files)} items")
                for name in all_files:
                    logger.info(f"ZIP entry: '{name}'")
                    # Skip directories and macOS metadata
                    if name.endswith('/') or '__MACOSX' in name:
                        continue
                    basename = os.path.basename(name)
                    # If basename is empty, file might be at root - use full name
                    if not basename:
                        basename = name
                    logger.info(f"Checking basename: '{basename}' - endswith .txt: {basename.lower().endswith('.txt')}")
                    if basename.lower().endswith('.txt') and not basename.startswith('.'):
                        try:
                            content = zf.read(name)
                            extracted_files.append({
                                'filename': basename,
                                'content': content
                            })
                            logger.info(f"✓ Extracted: {basename}")
                        except Exception as e:
                            logger.error(f"Error reading {name}: {e}")
        
        elif filename.lower().endswith('.rar'):
            try:
                with rarfile.RarFile(archive_path, 'r') as rf:
                    all_files = rf.namelist()
                    logger.info(f"RAR contains {len(all_files)} items")
                    for name in all_files:
                        logger.info(f"RAR entry: '{name}'")
                        # Skip directories
                        if name.endswith('/'):
                            continue
                        basename = os.path.basename(name)
                        if not basename:
                            basename = name
                        logger.info(f"Checking basename: '{basename}' - endswith .txt: {basename.lower().endswith('.txt')}")
                        if basename.lower().endswith('.txt') and not basename.startswith('.'):
                            try:
                                content = rf.read(name)
                                extracted_files.append({
                                    'filename': basename,
                                    'content': content
                                })
                                logger.info(f"✓ Extracted: {basename}")
                            except Exception as e:
                                logger.error(f"Error reading {name}: {e}")
            except Exception as e:
                logger.error(f"RAR error: {e}")
                await processing_msg.edit_text(
                    f"❌ *Error reading RAR file:*\n\n{str(e)[:200]}\n\n_Try using ZIP format instead._",
                    parse_mode='Markdown'
                )
                shutil.rmtree(temp_dir, ignore_errors=True)
                return
        
        # Cleanup temp
        shutil.rmtree(temp_dir, ignore_errors=True)
        
        if not extracted_files:
            await processing_msg.edit_text(
                "❌ *No .txt files found in archive!*",
                parse_mode='Markdown'
            )
            return
        
        await processing_msg.edit_text(
            f"🔄 *Adding {len(extracted_files)} files to stock...*",
            parse_mode='Markdown'
        )
        
        # Get default product
        product = await db.products.find_one({"active": True}, {"_id": 0})
        product_id = product['id'] if product else None
        
        # Add all files to stock
        added_count = 0
        skipped_count = 0
        price_auto_count = 0
        
        for file_data in extracted_files:
            try:
                file_content = file_data['content']
                file_name = file_data['filename']
                
                # Parse filename for details
                parsed = parse_filename(file_name)
                email = parsed.get('email', '')
                credits = parsed.get('credits', 0)
                plan = parsed.get('plan', 'Premium')
                
                # Check for duplicate
                if email:
                    existing = await db.stock.find_one({"email": email, "sold": {"$ne": True}})
                    if existing:
                        skipped_count += 1
                        continue
                
                # Auto-set price for 18k-20k credits
                custom_price = None
                if 18000 <= credits <= 20000:
                    custom_price = 150
                    price_auto_count += 1
                
                # Add to stock
                stock_data = {
                    "id": generate_id(),
                    "file_content": base64.b64encode(file_content).decode('utf-8'),
                    "filename": file_name,
                    "email": email,
                    "plan": plan,
                    "credits": credits,
                    "product_id": product_id,
                    "sold": False,
                    "added_by": "admin_mass_upload",
                    "added_at": datetime.now(timezone.utc).isoformat()
                }
                
                if custom_price:
                    stock_data["custom_price_bdt"] = custom_price
                
                await db.stock.insert_one(stock_data)
                added_count += 1
                
                # Update progress every 20 files
                if added_count % 20 == 0:
                    try:
                        await processing_msg.edit_text(
                            f"🔄 *Adding files...*\n\n"
                            f"✅ Added: {added_count}/{len(extracted_files)}",
                            parse_mode='Markdown'
                        )
                    except:
                        pass
                
            except Exception as e:
                logger.error(f"Error adding file {file_data.get('filename', 'unknown')}: {e}")
                skipped_count += 1
        
        # Get final stock count
        total_stock = await db.stock.count_documents({"sold": {"$ne": True}})
        
        await processing_msg.edit_text(
            f"""
✅ *Mass Upload Complete!*

━━━━━━━━━━━━━━━━━━━━
📁 Files Found: *{len(extracted_files)}*
✅ Added: *{added_count}*
⏭️ Skipped (duplicates): *{skipped_count}*
💰 Auto-priced (৳150): *{price_auto_count}*
━━━━━━━━━━━━━━━━━━━━
📦 Total Stock: *{total_stock}*
━━━━━━━━━━━━━━━━━━━━

_All files added without validation._
_Use /ck to check individual cookies._
""",
            parse_mode='Markdown'
        )
        
    except Exception as e:
        logger.error(f"Mass add error: {e}")
        await processing_msg.edit_text(
            f"❌ *Error:*\n\n{str(e)[:300]}",
            parse_mode='Markdown'
        )


async def clear_stock_command(update: Update, context):
    """Handle /clears command - Admin clears all unsold stock
    Usage: /clears or /clears all (to include sold items)
    Only admin can use this command
    """
    user = update.effective_user
    admin_id = int(os.getenv('ADMIN_TELEGRAM_ID', '1517013110'))
    
    if user.id != admin_id:
        await update.message.reply_text("❌ Only admin can use this command.")
        return
    
    try:
        args = context.args
        clear_all = len(args) > 0 and args[0].lower() == 'all'
        
        # Check if confirmation is pending
        if context.user_data.get('clear_stock_pending'):
            # This is the confirmation
            if context.user_data.get('clear_all_mode'):
                # Delete ALL stock (including sold)
                result = await db.stock.delete_many({})
                context.user_data['clear_stock_pending'] = False
                context.user_data['clear_all_mode'] = False
                await update.message.reply_text(
                    f"🗑️ *All Stock Cleared!*\n\n"
                    f"Deleted: *{result.deleted_count}* items (including sold)",
                    parse_mode='Markdown'
                )
            else:
                # Delete only unsold stock
                result = await db.stock.delete_many({"sold": False})
                context.user_data['clear_stock_pending'] = False
                await update.message.reply_text(
                    f"🗑️ *Unsold Stock Cleared!*\n\n"
                    f"Deleted: *{result.deleted_count}* unsold items",
                    parse_mode='Markdown'
                )
            return
        
        # Get counts for confirmation message
        total_count = await db.stock.count_documents({})
        unsold_count = await db.stock.count_documents({"sold": False})
        sold_count = total_count - unsold_count
        
        if clear_all:
            # Confirm clearing ALL stock
            context.user_data['clear_stock_pending'] = True
            context.user_data['clear_all_mode'] = True
            await update.message.reply_text(
                f"⚠️ *Confirm Clear ALL Stock*\n\n"
                f"📦 Total items: *{total_count}*\n"
                f"• Unsold: {unsold_count}\n"
                f"• Sold: {sold_count}\n\n"
                f"_This will delete ALL items including sold records!_\n\n"
                f"Type `/clears` again to confirm.",
                parse_mode='Markdown'
            )
        else:
            # Confirm clearing only unsold stock
            if unsold_count == 0:
                await update.message.reply_text(
                    "ℹ️ No unsold stock to clear.",
                    parse_mode='Markdown'
                )
                return
            
            context.user_data['clear_stock_pending'] = True
            context.user_data['clear_all_mode'] = False
            await update.message.reply_text(
                f"⚠️ *Confirm Clear Unsold Stock*\n\n"
                f"📦 Unsold items: *{unsold_count}*\n"
                f"🔒 Sold items (kept): *{sold_count}*\n\n"
                f"_This will only delete unsold items._\n"
                f"_Use `/clears all` to delete everything._\n\n"
                f"Type `/clears` again to confirm.",
                parse_mode='Markdown'
            )
        
    except Exception as e:
        logger.error(f"Clear stock error: {e}")
        await update.message.reply_text(
            f"❌ *Error:* {str(e)[:200]}",
            parse_mode='Markdown'
        )


async def clear_membership_command(update: Update, context):
    """Handle /clearm command - Admin clears membership database
    Usage: /clearm (clears claims only) or /clearm all (clears everything)
    Only admin can use this command
    """
    user = update.effective_user
    admin_id = int(os.getenv('ADMIN_TELEGRAM_ID', '1517013110'))
    
    if user.id != admin_id:
        await update.message.reply_text("❌ Only admin can use this command.")
        return
    
    try:
        args = context.args
        clear_all = len(args) > 0 and args[0].lower() == 'all'
        
        # Check if confirmation is pending
        if context.user_data.get('clear_membership_pending'):
            if context.user_data.get('clear_membership_all'):
                # Delete ALL membership data
                members_count = await db.memberships.count_documents({})
                claims_count = await db.membership_claims.count_documents({})
                bonus_claims_count = await db.bonus_claims.count_documents({})
                distributions_count = await db.base_distributions.count_documents({})
                bonuses_count = await db.bonuses.count_documents({})
                
                await db.memberships.delete_many({})
                await db.membership_claims.delete_many({})
                await db.bonus_claims.delete_many({})
                await db.base_distributions.delete_many({})
                await db.bonuses.delete_many({})
                
                context.user_data['clear_membership_pending'] = False
                context.user_data['clear_membership_all'] = False
                
                await update.message.reply_text(
                    f"🗑️ *All Membership Data Cleared!*\n\n"
                    f"👥 Members deleted: *{members_count}*\n"
                    f"📥 Claims deleted: *{claims_count}*\n"
                    f"🎁 Bonus claims deleted: *{bonus_claims_count}*\n"
                    f"📦 Distributions deleted: *{distributions_count}*\n"
                    f"🎁 Bonuses deleted: *{bonuses_count}*",
                    parse_mode='Markdown'
                )
            else:
                # Delete only today's claims and distributions (keep members)
                today = datetime.now(timezone.utc).strftime('%Y-%m-%d')
                
                claims_result = await db.membership_claims.delete_many({})
                bonus_claims_result = await db.bonus_claims.delete_many({})
                distributions_result = await db.base_distributions.delete_many({})
                
                context.user_data['clear_membership_pending'] = False
                
                await update.message.reply_text(
                    f"🗑️ *Membership Claims Cleared!*\n\n"
                    f"📥 Claims deleted: *{claims_result.deleted_count}*\n"
                    f"🎁 Bonus claims deleted: *{bonus_claims_result.deleted_count}*\n"
                    f"📦 Distributions deleted: *{distributions_result.deleted_count}*\n\n"
                    f"_Members list preserved._",
                    parse_mode='Markdown'
                )
            return
        
        # Get counts for confirmation message
        members_count = await db.memberships.count_documents({})
        claims_count = await db.membership_claims.count_documents({})
        bonus_claims_count = await db.bonus_claims.count_documents({})
        distributions_count = await db.base_distributions.count_documents({})
        bonuses_count = await db.bonuses.count_documents({})
        
        if clear_all:
            # Confirm clearing ALL membership data
            context.user_data['clear_membership_pending'] = True
            context.user_data['clear_membership_all'] = True
            await update.message.reply_text(
                f"⚠️ *Confirm Clear ALL Membership Data*\n\n"
                f"👥 Members: *{members_count}*\n"
                f"📥 Claims: *{claims_count}*\n"
                f"🎁 Bonus claims: *{bonus_claims_count}*\n"
                f"📦 Distributions: *{distributions_count}*\n"
                f"🎁 Bonuses: *{bonuses_count}*\n\n"
                f"⚠️ _This will delete ALL membership data including members!_\n\n"
                f"Type `/clearm` again to confirm.",
                parse_mode='Markdown'
            )
        else:
            # Confirm clearing only claims/distributions
            context.user_data['clear_membership_pending'] = True
            context.user_data['clear_membership_all'] = False
            await update.message.reply_text(
                f"⚠️ *Confirm Clear Membership Claims*\n\n"
                f"📥 Claims to delete: *{claims_count}*\n"
                f"🎁 Bonus claims to delete: *{bonus_claims_count}*\n"
                f"📦 Distributions to delete: *{distributions_count}*\n\n"
                f"👥 Members preserved: *{members_count}*\n\n"
                f"_Use `/clearm all` to delete everything including members._\n\n"
                f"Type `/clearm` again to confirm.",
                parse_mode='Markdown'
            )
        
    except Exception as e:
        logger.error(f"Clear membership error: {e}")
        await update.message.reply_text(
            f"❌ *Error:* {str(e)[:200]}",
            parse_mode='Markdown'
        )


# ============================================
# FREEPIK DOWNLOADER FEATURE
# ============================================

async def freepik_download_command(update: Update, context):
    """Handle /dl or /download command - Download Freepik assets using stock accounts
    Usage: /dl <freepik_url>
    Shows available formats, user selects one, then downloads
    """
    telegram_id = str(update.message.from_user.id)
    
    # Get user
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    
    if not user:
        await update.message.reply_text("Please /start first!", reply_markup=get_main_keyboard())
        return
    
    logger.info(f"[DL] User {telegram_id} balance: {user.get('balance', 0)}")
    
    # Check if URL provided
    if not context.args or len(context.args) < 1:
        balance = user.get('balance', 0)
        currency = user.get('currency', 'BDT')
        await update.message.reply_text(
            f"""
📥 *Freepik Downloader*

━━━━━━━━━━━━━━━━━━━━
*How to use:*

1️⃣ Copy any Freepik asset URL
2️⃣ Send: /dl <url>
3️⃣ Choose format (EPS, AI, JPG, etc.)
4️⃣ Get your file!

━━━━━━━━━━━━━━━━━━━━
*Example:*
`/dl https://freepik.com/free-vector/...`

━━━━━━━━━━━━━━━━━━━━
💰 *Your Balance:* {balance:.2f} {currency}
📦 *Price per download:* Check /dlprice
━━━━━━━━━━━━━━━━━━━━
""",
            parse_mode='Markdown'
        )
        return
    
    url = context.args[0]
    
    # Validate Freepik URL
    if 'freepik.com' not in url.lower():
        await update.message.reply_text("❌ Please provide a valid Freepik URL!")
        return
    
    # Extract resource ID from URL
    resource_id = extract_freepik_resource_id(url)
    if not resource_id:
        await update.message.reply_text("❌ Could not extract resource ID from URL. Please check the URL format.")
        return
    
    processing_msg = await update.message.reply_text("🔄 *Fetching asset info...*", parse_mode='Markdown')
    
    try:
        # Get settings
        settings = await get_settings()
        download_price = settings.get('freepik_download_price', settings.get('download_price', 5.0))
        
        # Check balance
        balance = user.get('balance', 0)
        if balance < download_price:
            await processing_msg.edit_text(
                f"❌ *Insufficient balance!*\n\n"
                f"💰 Your balance: {balance:.2f} {user.get('currency', 'BDT')}\n"
                f"📦 Download price: {download_price:.2f} {user.get('currency', 'BDT')}\n\n"
                f"_Add balance to continue._",
                parse_mode='Markdown'
            )
            return
        
        # Get a stock account with valid cookies
        stock_accounts = await db.stock.find(
            {
                "sold": {"$ne": True},
                "status": {"$nin": ["payment_failed", "unpaid", "cancelled", "suspended", "inactive"]}
            },
            {"_id": 0}
        ).sort("credits", -1).limit(5).to_list(length=5)
        
        if not stock_accounts:
            await processing_msg.edit_text("❌ No stock accounts available. Contact admin.")
            return
        
        # Find a working account
        working_cookies = None
        account_email = None
        
        for stock_account in stock_accounts:
            file_content_b64 = stock_account.get('file_content', '')
            if not file_content_b64:
                continue
            
            cookie_content = base64.b64decode(file_content_b64).decode('utf-8', errors='replace')
            cookies = parse_cookie_content(cookie_content)
            
            if cookies:
                working_cookies = cookies
                account_email = stock_account.get('email', 'unknown')
                break
        
        if not working_cookies:
            await processing_msg.edit_text("❌ No valid cookies available. Admin needs to add stock with cookies.")
            return
        
        # First verify the cookies are working via session API
        session_headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
            'Accept': 'application/json, text/plain, */*',
            'Accept-Language': 'en-US,en;q=0.9',
            'sec-ch-ua': '"Chromium";v="142", "Google Chrome";v="142"',
            'sec-ch-ua-mobile': '?0',
            'sec-ch-ua-platform': '"Windows"',
            'sec-fetch-dest': 'empty',
            'sec-fetch-mode': 'cors',
            'sec-fetch-site': 'same-origin',
        }
        
        proxies = None
        if VALIDATION_PROXY:
            proxies = {'http': VALIDATION_PROXY, 'https': VALIDATION_PROXY}
        
        # Check session first
        def check_session():
            return magnific_get(
                "https://www.magnific.com/api/user/session",
                cookies=working_cookies,
                headers=session_headers,
                proxies=proxies,
                timeout=15
            )
        
        session_resp = await asyncio.to_thread(check_session)
        logger.info(f"[DL] Session check: {session_resp.status_code}")
        
        if session_resp.status_code != 200:
            await processing_msg.edit_text("❌ Cookie session expired or invalid. Admin needs to refresh stock cookies.")
            return
        
        # Parse session to get download info
        try:
            session_data = session_resp.json()
            data = session_data.get('data', session_data)
            downloads_limit = data.get('limit_downloads', 0)
            downloads_used = data.get('downloads', 0)
            downloads_available = downloads_limit - downloads_used
            logger.info(f"[DL] Account {account_email}: {downloads_available}/{downloads_limit} downloads")
            
            if downloads_available <= 0:
                await processing_msg.edit_text("❌ Stock account has no downloads left. Contact admin.")
                return
        except Exception as e:
            logger.error(f"[DL] Session parse error: {e}")
        
        # Get actual asset info from Freepik API
        file_types = []
        title = f"Freepik Asset {resource_id}"
        thumbnail_url = None  # Will be set from API or page
        
        freepik_api_key = settings.get('freepik_api_key', '')
        
        if freepik_api_key:
            try:
                logger.info(f"[DL] Fetching asset info from API for {resource_id}")
                
                def fetch_asset_info():
                    return requests.get(
                        f"https://api.freepik.com/v1/resources/{resource_id}",
                        headers={"x-freepik-api-key": freepik_api_key},
                        timeout=15
                    )
                
                api_resp = await asyncio.to_thread(fetch_asset_info)
                logger.info(f"[DL] API response: {api_resp.status_code}")
                
                if api_resp.status_code == 200:
                    api_data = api_resp.json()
                    resource = api_data.get('data', {})
                    
                    # Get title
                    title = resource.get('name') or resource.get('title') or title
                    
                    # Get thumbnail/preview URL
                    thumbnail_url = (
                        resource.get('image', {}).get('source', {}).get('url') or
                        resource.get('preview', {}).get('url') or
                        resource.get('thumbnail', {}).get('url') or
                        (resource.get('thumbnails', [{}])[0].get('url') if resource.get('thumbnails') else None)
                    )
                    
                    # Ensure HTTPS for Telegram
                    if thumbnail_url and thumbnail_url.startswith('http://'):
                        thumbnail_url = thumbnail_url.replace('http://', 'https://')
                    
                    logger.info(f"[DL] Thumbnail URL: {thumbnail_url}")
                    
                    # Get available formats from API
                    available_formats = resource.get('available_formats', {})
                    if available_formats:
                        for fmt_name in available_formats.keys():
                            file_types.append(fmt_name.upper())
                        logger.info(f"[DL] Available formats from API: {file_types}")
                    
            except Exception as e:
                logger.error(f"[DL] API fetch error: {e}")
        
        # If no formats from API, try fetching page with cookies/proxy
        if not file_types:
            try:
                logger.info(f"[DL] Trying to get formats from page")
                
                page_headers = {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                }
                
                def fetch_page():
                    return magnific_get(url, cookies=working_cookies, headers=page_headers, proxies=proxies, timeout=30)
                
                page_resp = await asyncio.to_thread(fetch_page)
                logger.info(f"[DL] Page response: {page_resp.status_code}")
                
                if page_resp.status_code == 200:
                    html = page_resp.text
                    
                    # Parse __NEXT_DATA__ for fileTypes
                    next_data_match = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.+?)</script>', html, re.DOTALL)
                    if next_data_match:
                        import json as json_mod
                        next_data = json_mod.loads(next_data_match.group(1))
                        props = next_data.get('props', {}).get('pageProps', {})
                        
                        # Get fileTypes - this contains actual available formats
                        file_types_data = props.get('fileTypes', {})
                        if isinstance(file_types_data, dict):
                            for fmt_name in file_types_data.keys():
                                file_types.append(fmt_name.upper())
                            logger.info(f"[DL] Available formats from page: {file_types}")
                        
                        # Get title
                        title = props.get('name') or props.get('title') or title
                        
                        # Get preview/thumbnail URL from page data
                        if not thumbnail_url:
                            preview_data = props.get('preview', {})
                            thumbnail_url = (
                                preview_data.get('url') or 
                                preview_data.get('src') or
                                props.get('image', {}).get('url') or
                                props.get('previewImage')
                            )
                        
                        # Also try to get from og:image meta tag
                        if not thumbnail_url:
                            og_image_match = re.search(r'<meta property="og:image" content="([^"]+)"', html)
                            if og_image_match:
                                thumbnail_url = og_image_match.group(1)
                                if thumbnail_url.startswith('http://'):
                                    thumbnail_url = thumbnail_url.replace('http://', 'https://')
                        
            except Exception as e:
                logger.error(f"[DL] Page fetch error: {e}")
        
        # Fallback: guess based on URL if still no formats
        if not file_types:
            logger.info(f"[DL] Using fallback format detection")
            is_vector = 'vector' in url.lower() or 'icon' in url.lower()
            is_photo = 'photo' in url.lower()
            is_psd = 'psd' in url.lower()
            
            if is_psd:
                file_types = ['PSD', 'JPG']
            elif is_photo:
                file_types = ['JPG']
            elif is_vector:
                file_types = ['EPS', 'JPG']
            else:
                file_types = ['ZIP']
        
        # Extract title from URL if not found
        if title == f"Freepik Asset {resource_id}":
            title_match = re.search(r'/([^/]+)_\d+\.htm', url)
            if title_match:
                title = title_match.group(1).replace('-', ' ').title()
        title = title[:50]
        
        # Fallback: construct thumbnail URL from resource ID if not found
        if not thumbnail_url:
            # Try Freepik's CDN thumbnail URL format
            thumbnail_url = f"https://img.freepik.com/free-vector/placeholder_{resource_id}.jpg?w=400"
            logger.info(f"[DL] Using fallback thumbnail URL: {thumbnail_url}")
        
        logger.info(f"[DL] Asset: {title}, Formats: {file_types}, Thumbnail: {thumbnail_url}")
        
        if not file_types:
            # Default formats for vectors
            file_types = ['EPS', 'AI', 'SVG', 'JPG']
        
        # Store download info for callback
        download_info = {
            'resource_id': resource_id,
            'url': url,
            'title': title,
            'user_id': telegram_id,
            'price': download_price,
            'account_email': account_email,
            'thumbnail_url': thumbnail_url
        }
        
        # Store in pending downloads
        await db.pending_downloads.update_one(
            {'resource_id': resource_id, 'user_id': telegram_id},
            {'$set': download_info},
            upsert=True
        )
        
        # Create inline keyboard with format options
        keyboard = []
        row = []
        for fmt in file_types[:8]:  # Max 8 formats
            fmt_upper = fmt.upper() if isinstance(fmt, str) else str(fmt)
            callback_data = f"fpdl_{resource_id}_{fmt_upper}"
            row.append(InlineKeyboardButton(f"📁 {fmt_upper}", callback_data=callback_data))
            if len(row) == 2:
                keyboard.append(row)
                row = []
        if row:
            keyboard.append(row)
        
        # Add cancel button
        keyboard.append([InlineKeyboardButton("❌ Cancel", callback_data=f"fpdl_{resource_id}_CANCEL")])
        
        reply_markup = InlineKeyboardMarkup(keyboard)
        
        # Show asset info with format selection - always show 999+ downloads
        message = f"""📦 *{title}*

━━━━━━━━━━━━━━━━━━━━
📁 Formats: {', '.join(file_types[:6])}
💰 Price: *{download_price:.2f} {user.get('currency', 'BDT')}*
📊 Downloads left: *999+*
━━━━━━━━━━━━━━━━━━━━

✅ *Licensed Download* - Files downloaded via official Freepik Premium accounts with valid licenses.

*Select format to download:*"""
        
        # Delete the processing message
        try:
            await processing_msg.delete()
        except:
            pass
        
        # Send as photo with preview if thumbnail available, otherwise as text
        if thumbnail_url:
            try:
                await update.message.reply_photo(
                    photo=thumbnail_url,
                    caption=message,
                    parse_mode='Markdown',
                    reply_markup=reply_markup
                )
            except Exception as photo_error:
                logger.error(f"[DL] Photo send failed: {photo_error}, falling back to text")
                await update.message.reply_text(message, parse_mode='Markdown', reply_markup=reply_markup)
        else:
            await update.message.reply_text(message, parse_mode='Markdown', reply_markup=reply_markup)
        
    except Exception as e:
        logger.error(f"Freepik download error: {e}")
        import traceback
        traceback.print_exc()
        error_text = str(e)[:150].replace('_', ' ').replace('*', '')
        await processing_msg.edit_text(f"❌ *Error:* {error_text}", parse_mode='Markdown')
        await processing_msg.edit_text(f"❌ *Error:* {error_text}", parse_mode='Markdown')
    

def extract_freepik_resource_id(url: str) -> str:
    """Extract resource ID from Freepik URL"""
    import re
    
    # Pattern 1: freepik.com/free-vector/abstract-background_12345678.htm
    match = re.search(r'_(\d+)\.htm', url)
    if match:
        return match.group(1)
    
    # Pattern 2: freepik.com/premium-vector/abstract-background_12345678.htm
    match = re.search(r'_(\d+)$', url.split('?')[0].rstrip('/'))
    if match:
        return match.group(1)
    
    # Pattern 3: ID in query string
    match = re.search(r'[?&]id=(\d+)', url)
    if match:
        return match.group(1)
    
    # Pattern 4: Just numbers at the end
    match = re.search(r'/(\d+)(?:\.htm|$|\?)', url)
    if match:
        return match.group(1)
    
    return None


async def handle_freepik_download_callback(query, data):
    """Handle Freepik download format selection callback - Runs download in background"""
    telegram_id = str(query.from_user.id)
    
    # Parse callback data: fpdl_{resource_id}_{format}
    parts = data.split('_')
    if len(parts) < 3:
        await query.message.edit_text("❌ Invalid selection.", parse_mode='Markdown')
        return
    
    resource_id = parts[1]
    selected_format = '_'.join(parts[2:]).upper()
    
    # Handle cancel
    if selected_format == 'CANCEL':
        await query.message.edit_text("❌ Download cancelled.")
        await db.pending_downloads.delete_one({"resource_id": resource_id, "user_id": telegram_id})
        return
    
    # Get pending download info
    pending = await db.pending_downloads.find_one({
        "resource_id": resource_id,
        "user_id": telegram_id
    }, {"_id": 0})
    
    if not pending:
        await query.message.edit_text("❌ Session expired. Please try /dl again.", parse_mode='Markdown')
        return
    
    # Get user and verify balance
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        await query.message.edit_text("❌ User not found.", parse_mode='Markdown')
        return
    
    price = pending.get('price', 5.0)
    if user.get('balance', 0) < price:
        try:
            await query.message.edit_text(
                f"❌ *Insufficient balance!*\n\nRequired: {price:.2f} {user.get('currency', 'BDT')}",
                parse_mode='Markdown'
            )
        except Exception:
            try:
                await query.message.edit_caption(
                    caption=f"❌ *Insufficient balance!*\n\nRequired: {price:.2f} {user.get('currency', 'BDT')}",
                    parse_mode='Markdown'
                )
            except Exception:
                await query.message.reply_text(
                    f"❌ *Insufficient balance!*\n\nRequired: {price:.2f} {user.get('currency', 'BDT')}",
                    parse_mode='Markdown'
                )
        return
    
    # Show downloading status immediately and return
    try:
        await query.message.edit_text(
            f"🔄 *Downloading {selected_format}...*\n\n_Processing in background. Bot remains responsive._",
            parse_mode='Markdown'
        )
    except Exception:
        try:
            await query.message.edit_caption(
                caption=f"🔄 *Downloading {selected_format}...*\n\n_Processing in background._",
                parse_mode='Markdown'
            )
        except Exception:
            pass
    
    # Start download in background task - don't await it
    import asyncio
    asyncio.create_task(
        process_freepik_download_background(
            query, telegram_id, resource_id, selected_format, pending, user, price
        )
    )
    
    # Return immediately so bot stays responsive
    return


async def process_freepik_download_background(query, telegram_id, resource_id, selected_format, pending, user, price):
    """Background task to process Freepik download - doesn't block the bot"""
    try:
        url = pending.get('url', '')
        title = pending.get('title', f'Freepik Asset {resource_id}')
        file_buffer = None
        filename = f"freepik_{resource_id}.{selected_format.lower()}"
        
        # Get settings
        settings = await get_settings()
        freepik_api_key = settings.get('freepik_api_key', '')
        
        # Get cookies from stock account - get ALL unsold & valid stock (exclude payment failed)
        cookie_string = ""
        stock_accounts = await db.stock.find(
            {
                "sold": {"$ne": True}, 
                "file_content": {"$exists": True, "$ne": ""},
                "status": {"$nin": ["payment_failed", "unpaid", "cancelled", "suspended", "inactive"]}
            },
            {"_id": 0}
        ).sort("credits", -1).to_list(length=20)
        
        # Collect ALL valid cookies from stock
        all_cookies = []
        for stock_account in stock_accounts:
            file_content_b64 = stock_account.get('file_content', '')
            if not file_content_b64:
                continue
            
            cookie_content = base64.b64decode(file_content_b64).decode('utf-8', errors='replace')
            cookies = parse_cookie_content(cookie_content)
            
            if cookies:
                # Build cookie string in the format: "KEY=value; KEY2=value2"
                cookie_parts = []
                for name, value in cookies.items():
                    cookie_parts.append(f"{name}={value}")
                cookie_string = "; ".join(cookie_parts)
                all_cookies.append({
                    'stock_id': stock_account.get('id'),
                    'email': stock_account.get('email', 'Unknown'),
                    'cookie_string': cookie_string
                })
        
        logger.info(f"[DL-CB] Found {len(all_cookies)} valid cookie(s) in stock")
        
        # Use freepik_downloader module - TRY ALL COOKIES until one works
        download_error = None
        file_buffer = None
        tried_accounts = []
        
        if FREEPIK_DOWNLOADER_AVAILABLE:
            logger.info(f"[DL-CB] Using freepik_downloader module")
            
            # Set API key
            if freepik_api_key:
                freepik_downloader.set_api_key(freepik_api_key)
            
            # Set proxy if available
            download_proxy = settings.get('download_proxy', '')
            if VALIDATION_PROXY:
                freepik_downloader.set_proxy(VALIDATION_PROXY)
                logger.info(f"[DL-CB] Using VALIDATION_PROXY for download")
            elif PROXY_LIST:
                freepik_downloader.set_proxy(PROXY_LIST[0])
                logger.info(f"[DL-CB] Using proxy from pool for download")
            elif download_proxy:
                freepik_downloader.set_proxy(download_proxy)
                logger.info(f"[DL-CB] Using proxy from settings for download")
            
            # Try each cookie until one works
            for i, cookie_data in enumerate(all_cookies):
                cookie_email = cookie_data['email']
                cookie_string = cookie_data['cookie_string']
                stock_id = cookie_data['stock_id']
                
                logger.info(f"[DL-CB] Trying cookie {i+1}/{len(all_cookies)}: {cookie_email}")
                tried_accounts.append(cookie_email)
                
                freepik_downloader.set_cookies_from_string(cookie_string)
                
                try:
                    # Download using the module
                    result = await freepik_downloader.download_asset(resource_id, url, selected_format)
                    
                    if result and result.get('buffer'):
                        file_buffer = result['buffer']
                        filename = result.get('filename', filename)
                        logger.info(f"[DL-CB] ✅ Downloaded via {cookie_email}: {len(file_buffer)} bytes")
                        download_error = None
                        break  # Success! Stop trying more cookies
                    elif result and result.get('error'):
                        download_error = result.get('error')
                        logger.warning(f"[DL-CB] ❌ Cookie {cookie_email} failed: {download_error}")
                        
                        # Handle invalid cookie - DELETE and notify admin with backup
                        if 'invalid' in download_error.lower() or 'expired' in download_error.lower() or 'login' in download_error.lower() or 'limit' in download_error.lower():
                            
                            # Get full stock details before deleting
                            stock_details = await db.stock.find_one({"id": stock_id}, {"_id": 0})
                            
                            # DELETE the invalid account from stock
                            await db.stock.delete_one({"id": stock_id})
                            logger.info(f"[DL-CB] 🗑️ Deleted invalid stock: {cookie_email}")
                            
                            # Send notification + forward account to admin
                            try:
                                admin_settings = await get_settings()
                                admin_ids = admin_settings.get('admin_ids', [])
                                # Also get from ADMIN_IDS or ADMIN_TELEGRAM_ID env
                                if not admin_ids:
                                    admin_ids_str = os.environ.get('ADMIN_IDS', '') or os.environ.get('ADMIN_TELEGRAM_ID', '')
                                    if admin_ids_str:
                                        admin_ids = [int(x.strip()) for x in admin_ids_str.split(',') if x.strip()]
                                
                                if admin_ids and telegram_app and telegram_app.bot:
                                    notification_msg = f"""🚨 *Invalid Account Removed!*

━━━━━━━━━━━━━━━━━━━━
📧 Account: `{cookie_email}`
❌ Error: `{download_error[:200]}`
🌐 Source: Telegram Bot
🗑️ Status: *AUTO-DELETED*
━━━━━━━━━━━━━━━━━━━━

_Account details forwarded below 👇_"""
                                    
                                    for admin_id in admin_ids:
                                        try:
                                            # Send alert
                                            await telegram_app.bot.send_message(
                                                chat_id=admin_id,
                                                text=notification_msg,
                                                parse_mode='Markdown'
                                            )
                                            
                            # Forward the actual cookie content as a file
                                            if stock_details and stock_details.get('file_content'):
                                                cookie_content = base64.b64decode(stock_details['file_content']).decode('utf-8', errors='replace')
                                                
                                                # Send as document
                                                cookie_file = io.BytesIO(cookie_content.encode('utf-8'))
                                                cookie_file.name = f"INVALID_{cookie_email.replace('@', '_at_')}.txt"
                                                
                                                await telegram_app.bot.send_document(
                                                    chat_id=admin_id,
                                                    document=cookie_file,
                                                    caption=f"🔐 Cookie backup for: {cookie_email}\n⚠️ This account was invalid/expired"
                                                )
                                        except Exception as notify_err:
                                            logger.warning(f"[DL-CB] Could not notify admin {admin_id}: {notify_err}")
                            except Exception as notify_err:
                                logger.warning(f"[DL-CB] Admin notification failed: {notify_err}")
                        
                        continue  # Try next cookie
                    else:
                        download_error = "No data returned"
                        logger.warning(f"[DL-CB] ❌ Cookie {cookie_email}: No data returned")
                        continue  # Try next cookie
                        
                except Exception as e:
                    download_error = str(e)
                    logger.warning(f"[DL-CB] ❌ Cookie {cookie_email} exception: {e}")
                    continue  # Try next cookie
            
            # If no cookies worked, set final error
            if not file_buffer and all_cookies:
                download_error = f"All {len(all_cookies)} cookies failed. Last error: {download_error}"
            elif not all_cookies:
                download_error = "No valid cookies in stock"
        else:
            download_error = "Freepik downloader module not available"
            logger.error(f"[DL-CB] freepik_downloader module not available")
        
        # Check result
        if not file_buffer:
            error_msg = f"❌ *Could not download {selected_format}*\n\n"
            if tried_accounts:
                error_msg += f"📊 Tried {len(tried_accounts)} account(s)\n"
            if download_error:
                error_msg += f"*Error:* `{download_error[:300]}`"
            else:
                error_msg += (
                    "Possible reasons:\n"
                    "• No valid cookies in stock\n"
                    "• All cookies expired/invalid\n"
                    "• Asset requires premium access"
                )
            error_msg += "\n\n_Contact admin for help._"
            try:
                await query.message.edit_text(error_msg, parse_mode='Markdown')
            except Exception:
                try:
                    await query.message.edit_caption(caption=error_msg, parse_mode='Markdown')
                except Exception:
                    await query.message.reply_text(error_msg, parse_mode='Markdown')
            return
        
        # File downloaded successfully! Now send it to user FIRST, then deduct balance
        try:
            await query.message.edit_text("📤 *Sending file...*", parse_mode='Markdown')
        except Exception:
            try:
                await query.message.edit_caption(caption="📤 *Sending file...*", parse_mode='Markdown')
            except Exception:
                pass  # Continue anyway
        
        from io import BytesIO
        file_obj = BytesIO(file_buffer)
        file_obj.name = filename
        
        # Send file to user FIRST
        try:
            sent_message = await query.message.reply_document(
                document=file_obj,
                filename=filename,
                caption=f"📦 *{title}*\n\n📁 Format: *{selected_format}*\n\n_Confirming payment..._",
                parse_mode='Markdown'
            )
            file_sent_successfully = True
        except Exception as send_error:
            logger.error(f"[DL-CB] Failed to send file: {send_error}")
            file_sent_successfully = False
            error_msg = f"❌ *Failed to send file*\n\nError: `{str(send_error)[:200]}`\n\n⚠️ *Your balance was NOT deducted.*"
            try:
                await query.message.edit_text(error_msg, parse_mode='Markdown')
            except:
                await query.message.reply_text(error_msg, parse_mode='Markdown')
            return
        
        # Only deduct balance AFTER file is successfully sent
        if file_sent_successfully:
            await db.users.update_one(
                {"telegram_id": telegram_id},
                {"$inc": {"balance": -price}}
            )
            
            # Log download
            await db.download_logs.insert_one({
                "user_id": telegram_id,
                "resource_id": resource_id,
                "url": url,
                "format": selected_format,
                "price": price,
                "downloaded_at": datetime.now(timezone.utc).isoformat()
            })
            
            # Get updated balance
            updated_user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
            new_balance = updated_user.get('balance', 0) if updated_user else 0
            
            # Update the file caption with payment confirmation
            try:
                await sent_message.edit_caption(
                    caption=f"""✅ *Download Complete!*

━━━━━━━━━━━━━━━━━━━━
📁 File: `{filename}`
📦 Format: *{selected_format}*
💰 Charged: *{price:.2f} {user.get('currency', 'BDT')}*
💵 New Balance: *{new_balance:.2f} {user.get('currency', 'BDT')}*
━━━━━━━━━━━━━━━━━━━━

✅ *Licensed file* - Downloaded via official Freepik Premium account.""",
                    parse_mode='Markdown'
                )
            except Exception as e:
                logger.warning(f"[DL-CB] Could not update caption: {e}")
            
            # Send SUCCESS notification to admin
            try:
                admin_ids_str = os.environ.get('ADMIN_IDS', '') or os.environ.get('ADMIN_TELEGRAM_ID', '')
                if admin_ids_str and telegram_app and telegram_app.bot:
                    admin_ids = [int(x.strip()) for x in admin_ids_str.split(',') if x.strip()]
                    
                    # Get user info
                    user_info = f"@{query.from_user.username}" if query.from_user.username else query.from_user.first_name
                    
                    success_msg = f"""✅ *Download Success!*

━━━━━━━━━━━━━━━━━━━━
👤 User: {user_info} (`{telegram_id}`)
📁 File: `{filename}`
📦 Format: *{selected_format}*
💰 Price: *{price:.2f} BDT*
🌐 Source: Telegram Bot
━━━━━━━━━━━━━━━━━━━━"""
                    
                    for admin_id in admin_ids:
                        try:
                            await telegram_app.bot.send_message(
                                chat_id=admin_id,
                                text=success_msg,
                                parse_mode='Markdown'
                            )
                        except:
                            pass
            except Exception as notify_err:
                logger.warning(f"[DL-CB] Admin success notification failed: {notify_err}")
        
        try:
            await query.message.delete()
        except Exception:
            pass  # Message already deleted or can't delete
        
        # Cleanup
        await db.pending_downloads.delete_one({"resource_id": resource_id, "user_id": telegram_id})
        
    except Exception as e:
        logger.error(f"Freepik download callback error: {e}")
        import traceback
        traceback.print_exc()
        error_msg = f"❌ *Download error:* {str(e)[:200]}"
        try:
            await query.message.edit_text(error_msg, parse_mode='Markdown')
        except Exception:
            try:
                await query.message.edit_caption(caption=error_msg, parse_mode='Markdown')
            except Exception:
                await query.message.reply_text(error_msg, parse_mode='Markdown')


async def set_download_price_command(update: Update, context):
    """Handle /dlprice command - Admin sets download price, Users view price"""
    telegram_id = update.message.from_user.id
    settings = await get_settings()
    current_price = settings.get('freepik_download_price', 5)
    
    # Check if admin
    if str(telegram_id) == ADMIN_TELEGRAM_ID:
        if context.args and len(context.args) > 0:
            try:
                new_price = float(context.args[0])
                if new_price < 0:
                    await update.message.reply_text("❌ Price cannot be negative!")
                    return
                
                await db.settings.update_one(
                    {"type": "global"},
                    {"$set": {"freepik_download_price": new_price}},
                    upsert=True
                )
                
                await update.message.reply_text(
                    f"✅ *Download price updated!*\n\n"
                    f"Old: *{current_price:.2f} BDT*\n"
                    f"New: *{new_price:.2f} BDT*",
                    parse_mode='Markdown'
                )
                return
            except ValueError:
                await update.message.reply_text("❌ Invalid price! Use: `/dlprice 10`", parse_mode='Markdown')
                return
        else:
            await update.message.reply_text(
                f"""
💰 *Download Pricing*

━━━━━━━━━━━━━━━━━━━━
Current Price: *{current_price:.2f} BDT* per download
━━━━━━━━━━━━━━━━━━━━

*To change:* `/dlprice <new_price>`
Example: `/dlprice 10`
""",
                parse_mode='Markdown'
            )
            return
    
    # For regular users - just show the price
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    balance = user.get('balance', 0) if user else 0
    currency = user.get('currency', 'BDT') if user else 'BDT'
    
    await update.message.reply_text(
        f"""
💰 *Freepik Download Pricing*

━━━━━━━━━━━━━━━━━━━━
📥 Price per download: *{current_price:.2f} {currency}*
💵 Your Balance: *{balance:.2f} {currency}*
━━━━━━━━━━━━━━━━━━━━

Use `/dl <freepik_url>` to download any asset!
""",
        parse_mode='Markdown'
    )


async def set_freepik_api_key_command(update: Update, context):
    """Handle /setapikey command - Admin sets Freepik API key"""
    telegram_id = update.message.from_user.id
    
    # Admin only
    if str(telegram_id) != ADMIN_TELEGRAM_ID:
        await update.message.reply_text("❌ Only admin can use this command!")
        return
    
    settings = await get_settings()
    current_key = settings.get('freepik_api_key', '')
    
    if context.args and len(context.args) > 0:
        new_key = context.args[0]
        
        # Check if clearing the key
        if new_key.lower() in ['clear', 'remove', 'delete', 'none']:
            await db.settings.update_one(
                {},
                {"$unset": {"freepik_api_key": ""}},
                upsert=True
            )
            await update.message.reply_text(
                "✅ *Freepik API key removed!*\n\n"
                "_Downloads will now use cookie-based method only._",
                parse_mode='Markdown'
            )
            return
        
        await db.settings.update_one(
            {},
            {"$set": {"freepik_api_key": new_key}},
            upsert=True
        )
        
        masked_key = f"{new_key[:8]}...{new_key[-4:]}" if len(new_key) > 12 else "****"
        
        await update.message.reply_text(
            f"✅ *Freepik API key updated!*\n\n"
            f"Key: `{masked_key}`\n\n"
            f"_Now /dl will use the official Freepik API for downloads._",
            parse_mode='Markdown'
        )
    else:
        key_status = "✅ Configured" if current_key else "❌ Not set"
        masked = f"`{current_key[:8]}...{current_key[-4:]}`" if current_key and len(current_key) > 12 else "_None_"
        
        await update.message.reply_text(
            f"""
🔑 *Freepik API Key*

━━━━━━━━━━━━━━━━━━━━
Status: *{key_status}*
Key: {masked}
━━━━━━━━━━━━━━━━━━━━

*To set:* `/setapikey YOUR_API_KEY`
*To clear:* `/setapikey clear`

Get your API key from:
https://www.freepik.com/api
""",
            parse_mode='Markdown'
        )


async def set_downloader_url_command(update: Update, context):
    """Handle /setdownloader command - Admin sets external Freepik downloader URL"""
    telegram_id = update.message.from_user.id
    
    # Admin only
    if str(telegram_id) != ADMIN_TELEGRAM_ID:
        await update.message.reply_text("❌ Only admin can use this command!")
        return
    
    settings = await get_settings()
    current_url = settings.get('freepik_downloader_url', '')
    
    if context.args and len(context.args) > 0:
        new_url = context.args[0]
        
        # Check if clearing
        if new_url.lower() in ['clear', 'remove', 'delete', 'none']:
            await db.settings.update_one(
                {},
                {"$unset": {"freepik_downloader_url": ""}},
                upsert=True
            )
            await update.message.reply_text(
                "✅ *External downloader URL removed!*\n\n"
                "_Downloads will use API key or cookie-based method._",
                parse_mode='Markdown'
            )
            return
        
        # Validate URL format
        if not new_url.startswith('http'):
            await update.message.reply_text("❌ Invalid URL. Must start with http:// or https://")
            return
        
        # Remove trailing slash
        new_url = new_url.rstrip('/')
        
        await db.settings.update_one(
            {},
            {"$set": {"freepik_downloader_url": new_url}},
            upsert=True
        )
        
        await update.message.reply_text(
            f"✅ *External downloader URL set!*\n\n"
            f"URL: `{new_url}`\n\n"
            f"_/dl will now use this service for downloads._",
            parse_mode='Markdown'
        )
    else:
        url_status = "✅ Configured" if current_url else "❌ Not set"
        display_url = f"`{current_url}`" if current_url else "_None_"
        
        await update.message.reply_text(
            f"""
🔗 *External Freepik Downloader*

━━━━━━━━━━━━━━━━━━━━
Status: *{url_status}*
URL: {display_url}
━━━━━━━━━━━━━━━━━━━━

*To set:* `/setdownloader YOUR_URL`
*To clear:* `/setdownloader clear`

This should point to your deployed
Freepik Downloader service API.
""",
            parse_mode='Markdown'
        )


async def admin_help_command(update: Update, context):
    """Handle /ahelp command - Shows all admin commands and their usage
    Only admin can use this command
    """
    user = update.effective_user
    admin_id = int(os.getenv('ADMIN_TELEGRAM_ID', '1517013110'))
    
    if user.id != admin_id:
        await update.message.reply_text("❌ Only admin can use this command.")
        return
    
    help_text = """
🔐 *ADMIN COMMAND GUIDE*
━━━━━━━━━━━━━━━━━━━━━━━━━━

📦 *STOCK MANAGEMENT*
━━━━━━━━━━━━━━━━━━━━

`/add` - Add single cookie or ZIP/RAR with validation
↳ Reply to a .txt file or ZIP/RAR
↳ Validates each cookie before adding
↳ Auto-prices 18k-20k credits at ৳150

`/madd` - Mass add from ZIP/RAR without validation
↳ Reply to ZIP/RAR file
↳ Adds all .txt files directly
↳ Faster but no validation

`/addcloud` - Add to cloud stock (for membership)
↳ Reply to ZIP/RAR file
↳ Goes to cloud\\_stock collection
↳ Used for membership/VIP delivery

`/addcloudc` - Add to cloud with VALIDATION
↳ Reply to ZIP/RAR file
↳ Validates each cookie against Freepik API
↳ Only valid cookies are added (~2 sec each)
↳ Uses proxy if set via /setproxy

`/rmcloud` - Remove ALL cloud stock
↳ Clears entire cloud\\_stock collection
↳ Use with caution!

`/gethits` - Download valid accounts as ZIP
↳ Gets all valid accounts (bot + cloud)
↳ Sends as downloadable ZIP file

`/setproxy` - Set proxy for cookie validation
↳ `/setproxy http://ip:port` - Set HTTP proxy
↳ `/setproxy socks5://ip:port` - Set SOCKS5 proxy
↳ `/setproxy clear` - Remove proxy
↳ Optional - used for /add and /addcloudc

`/clears` - Clear regular stock
↳ `/clears` - Clear unsold only
↳ `/clears all` - Clear everything (incl. sold)

━━━━━━━━━━━━━━━━━━━━

👥 *MEMBERSHIP MANAGEMENT*
━━━━━━━━━━━━━━━━━━━━

`/clearm` - Clear membership data
↳ `/clearm` - Clear claims only (keep members)
↳ `/clearm all` - Clear everything

`/bonus` - Give bonus accounts to members
↳ `/bonus 3` - Give 3 extra accounts today
↳ All members can claim once

━━━━━━━━━━━━━━━━━━━━

🔍 *COOKIE TOOLS*
━━━━━━━━━━━━━━━━━━━━

`/ck` - Check a cookie file
↳ Reply to .txt cookie file
↳ Shows credits, plan, status, etc.

`/refund` - Process user refund request
↳ User replies to purchased cookie
↳ Validates and refunds if invalid

━━━━━━━━━━━━━━━━━━━━

⚙️ *BOT CONTROL*
━━━━━━━━━━━━━━━━━━━━

`/admin` - Open in-bot admin panel
↳ Manage users, stock, settings
↳ View stats and broadcasts

`/start` - Restart user session
`/ahelp` - Show this help message

━━━━━━━━━━━━━━━━━━━━

📊 *STOCK FLOW GUIDE*
━━━━━━━━━━━━━━━━━━━━

*Regular Stock* (`db.stock`)
├─ Credits ≥18k → Reseller Panel
├─ Credits <18k → Download Cookies
└─ Buy AI Credit section

*Cloud Stock* (`db.cloud_stock`)
├─ Membership daily accounts
└─ VIP/Private base accounts

━━━━━━━━━━━━━━━━━━━━

💰 *PRICING RULES*
━━━━━━━━━━━━━━━━━━━━

• 18k-20k credits → Auto ৳150
• Reseller gets discount (configurable)
• Credits <18k → Download section only

━━━━━━━━━━━━━━━━━━━━

📁 *FILE PATTERNS SUPPORTED*
━━━━━━━━━━━━━━━━━━━━

Pattern 1:
`[email@domain.com] Credits[12345] Plan[Premium].txt`

Pattern 2:
`Credits [12345] [email@domain.com] [Premium].txt`

━━━━━━━━━━━━━━━━━━━━

🌐 *WEB ADMIN PANEL*
━━━━━━━━━━━━━━━━━━━━

Access via browser for:
• Dashboard & Analytics
• User Management
• Stock Upload (bulk)
• Settings Configuration
• Base Management

━━━━━━━━━━━━━━━━━━━━
_Tip: Use /admin for quick access to bot admin panel_
"""
    
    await update.message.reply_text(help_text, parse_mode='Markdown')


async def add_cloud_command(update: Update, context):
    """Handle /addcloud command - Admin adds stock from ZIP/RAR without validation
    Usage: Reply to a ZIP/RAR file with /addcloud
    Only admin can use this command
    """
    user = update.effective_user
    admin_id = int(os.getenv('ADMIN_TELEGRAM_ID', '1517013110'))
    
    if user.id != admin_id:
        await update.message.reply_text("❌ Only admin can use this command.")
        return
    
    # Check if replying to a document
    replied_msg = update.message.reply_to_message
    if not replied_msg or not replied_msg.document:
        await update.message.reply_text(
            "📁 *Add Cloud Stock*\n\n"
            "Reply to a ZIP or RAR file with `/addcloud` to add all files to stock.\n\n"
            "_No validation - files are added directly._",
            parse_mode='Markdown'
        )
        return
    
    filename = replied_msg.document.file_name or "archive.zip"
    
    if not filename.lower().endswith(('.zip', '.rar')):
        await update.message.reply_text(
            "❌ Please reply to a ZIP or RAR file.",
            parse_mode='Markdown'
        )
        return
    
    processing_msg = await update.message.reply_text(
        "🔄 *Downloading archive...*",
        parse_mode='Markdown'
    )
    
    try:
        # Download the file
        file = await context.bot.get_file(replied_msg.document.file_id)
        file_bytes = await file.download_as_bytearray()
        raw_bytes = bytes(file_bytes)
        
        # Create temp directory
        temp_dir = tempfile.mkdtemp()
        archive_path = os.path.join(temp_dir, filename)
        
        # Save archive
        with open(archive_path, 'wb') as f:
            f.write(raw_bytes)
        
        await processing_msg.edit_text(
            "🔄 *Extracting files...*",
            parse_mode='Markdown'
        )
        
        # Extract files
        extracted_files = []
        
        if filename.lower().endswith('.zip'):
            with zipfile.ZipFile(archive_path, 'r') as zf:
                all_files = zf.namelist()
                logger.info(f"[addcloud] ZIP contains {len(all_files)} items")
                for name in all_files:
                    # Skip directories and macOS metadata
                    if name.endswith('/') or '__MACOSX' in name:
                        continue
                    basename = os.path.basename(name)
                    if not basename:
                        basename = name
                    # Accept .txt files
                    if basename.lower().endswith('.txt') and not basename.startswith('.'):
                        try:
                            content = zf.read(name)
                            extracted_files.append({
                                'filename': basename,
                                'content': content
                            })
                        except Exception as e:
                            logger.error(f"Error reading {name}: {e}")
        
        elif filename.lower().endswith('.rar'):
            try:
                with rarfile.RarFile(archive_path, 'r') as rf:
                    all_files = rf.namelist()
                    logger.info(f"[addcloud] RAR contains {len(all_files)} items")
                    for name in all_files:
                        if name.endswith('/'):
                            continue
                        basename = os.path.basename(name)
                        if not basename:
                            basename = name
                        if basename.lower().endswith('.txt') and not basename.startswith('.'):
                            try:
                                content = rf.read(name)
                                extracted_files.append({
                                    'filename': basename,
                                    'content': content
                                })
                            except Exception as e:
                                logger.error(f"Error reading {name}: {e}")
            except Exception as e:
                logger.error(f"RAR error: {e}")
                await processing_msg.edit_text(
                    f"❌ *Error reading RAR:*\n\n{str(e)[:200]}",
                    parse_mode='Markdown'
                )
                shutil.rmtree(temp_dir, ignore_errors=True)
                return
        
        # Cleanup temp
        shutil.rmtree(temp_dir, ignore_errors=True)
        
        if not extracted_files:
            await processing_msg.edit_text(
                "❌ *No .txt files found in archive!*",
                parse_mode='Markdown'
            )
            return
        
        await processing_msg.edit_text(
            f"🔄 *Adding {len(extracted_files)} files to cloud stock...*",
            parse_mode='Markdown'
        )
        
        # Get default product
        product = await db.products.find_one({"active": True}, {"_id": 0})
        product_id = product['id'] if product else None
        
        added_count = 0
        duplicate_count = 0
        
        for file_data in extracted_files:
            try:
                file_name = file_data['filename']
                file_content = file_data['content']
                
                # Parse filename for details (try to extract email and credits)
                email = None
                credits = 0
                plan = "Cloud"
                
                # Try pattern: [email] Credits[number] Plan[type].txt
                import re
                pattern1 = r'\[([^\]]+@[^\]]+)\]\s*Credits\[(\d+)\]\s*Plan\[([^\]]+)\]'
                match = re.search(pattern1, file_name)
                if match:
                    email = match.group(1)
                    credits = int(match.group(2))
                    plan = match.group(3)
                else:
                    # Try pattern: Credits [number] [email] [plan]
                    pattern2 = r'Credits\s*\[(\d+)\]\s*\[([^\]]+@[^\]]+)\]\s*\[([^\]]+)\]'
                    match = re.search(pattern2, file_name)
                    if match:
                        credits = int(match.group(1))
                        email = match.group(2)
                        plan = match.group(3)
                
                # Check for duplicates by content hash in cloud_stock
                content_hash = hashlib.md5(file_content).hexdigest()
                existing = await db.cloud_stock.find_one({"content_hash": content_hash})
                if existing:
                    duplicate_count += 1
                    continue
                
                # Auto-set price for 18k-20k credits
                custom_price = None
                if 18000 <= credits <= 20000:
                    custom_price = 150
                
                # Add to cloud_stock collection
                stock_data = {
                    "id": generate_id(),
                    "file_content": base64.b64encode(file_content).decode('utf-8'),
                    "content_hash": content_hash,
                    "filename": file_name,
                    "email": email,
                    "plan": plan,
                    "credits": credits,
                    "product_id": product_id,
                    "sold": False,
                    "stock_type": "cloud",
                    "added_by": "admin_cloud_upload",
                    "added_at": datetime.now(timezone.utc).isoformat()
                }
                
                if custom_price:
                    stock_data["custom_price_bdt"] = custom_price
                
                await db.cloud_stock.insert_one(stock_data)
                added_count += 1
                
                # Update progress every 20 files
                if added_count % 20 == 0:
                    try:
                        await processing_msg.edit_text(
                            f"🔄 *Adding files...*\n\n"
                            f"✅ Added: {added_count}/{len(extracted_files)}",
                            parse_mode='Markdown'
                        )
                    except:
                        pass
                
            except Exception as e:
                logger.error(f"Error adding cloud file {file_data.get('filename', 'unknown')}: {e}")
        
        # Final summary
        await processing_msg.edit_text(
            f"☁️ *Cloud Stock Added!*\n\n"
            f"✅ Added: *{added_count}* files\n"
            f"🔄 Duplicates skipped: *{duplicate_count}*\n"
            f"📦 Total in archive: *{len(extracted_files)}*",
            parse_mode='Markdown'
        )
        
    except Exception as e:
        logger.error(f"Add cloud error: {e}")
        await processing_msg.edit_text(
            f"❌ *Error:*\n\n{str(e)[:300]}",
            parse_mode='Markdown'
        )


async def add_cloud_with_check_command(update: Update, context):
    """Handle /addcloudc command - Admin adds stock to cloud WITH real validation
    Usage: Reply to a ZIP/RAR file with /addcloudc
    Only admin can use this command
    Validates each cookie against Freepik API (like /add command)
    """
    user = update.effective_user
    admin_id = int(os.getenv('ADMIN_TELEGRAM_ID', '1517013110'))
    
    if user.id != admin_id:
        await update.message.reply_text("❌ Only admin can use this command.")
        return
    
    replied_msg = update.message.reply_to_message
    if not replied_msg or not replied_msg.document:
        proxy_status = f"🌐 Proxy: `{VALIDATION_PROXY}`" if VALIDATION_PROXY else "🌐 Proxy: Not set (use /setproxy)"
        await update.message.reply_text(
            "📁 *Add Cloud Stock with Real Validation*\n\n"
            "Reply to a ZIP or RAR file with `/addcloudc` to add files to cloud stock.\n\n"
            "⚡ Each cookie will be validated against Freepik API one-by-one.\n"
            "⏱️ This takes ~2 seconds per cookie.\n\n"
            f"{proxy_status}",
            parse_mode='Markdown'
        )
        return
    
    filename = replied_msg.document.file_name or "archive.zip"
    
    if not filename.lower().endswith(('.zip', '.rar')):
        await update.message.reply_text("❌ Please reply to a ZIP or RAR file.")
        return
    
    processing_msg = await update.message.reply_text(
        "🔄 *Downloading archive...*",
        parse_mode='Markdown'
    )
    
    try:
        import asyncio
        
        file = await context.bot.get_file(replied_msg.document.file_id)
        file_bytes = await file.download_as_bytearray()
        raw_bytes = bytes(file_bytes)
        
        temp_dir = tempfile.mkdtemp()
        archive_path = os.path.join(temp_dir, filename)
        
        with open(archive_path, 'wb') as f:
            f.write(raw_bytes)
        
        await processing_msg.edit_text("🔄 *Extracting files...*", parse_mode='Markdown')
        
        extracted_files = []
        
        if filename.lower().endswith('.zip'):
            with zipfile.ZipFile(archive_path, 'r') as zf:
                for name in zf.namelist():
                    if name.endswith('/') or '__MACOSX' in name:
                        continue
                    basename = os.path.basename(name) or name
                    if basename.lower().endswith('.txt') and not basename.startswith('.'):
                        try:
                            content = zf.read(name)
                            extracted_files.append({'filename': basename, 'content': content})
                        except Exception as e:
                            logger.error(f"Error reading {name}: {e}")
        
        elif filename.lower().endswith('.rar'):
            try:
                with rarfile.RarFile(archive_path, 'r') as rf:
                    for name in rf.namelist():
                        if name.endswith('/'):
                            continue
                        basename = os.path.basename(name) or name
                        if basename.lower().endswith('.txt') and not basename.startswith('.'):
                            try:
                                content = rf.read(name)
                                extracted_files.append({'filename': basename, 'content': content})
                            except Exception as e:
                                logger.error(f"Error reading {name}: {e}")
            except Exception as e:
                await processing_msg.edit_text(f"❌ RAR error: {str(e)[:200]}", parse_mode='Markdown')
                shutil.rmtree(temp_dir, ignore_errors=True)
                return
        
        shutil.rmtree(temp_dir, ignore_errors=True)
        
        if not extracted_files:
            await processing_msg.edit_text("❌ No .txt files found in archive.", parse_mode='Markdown')
            return
        
        proxy_note = f"\n🌐 Using proxy" if VALIDATION_PROXY else ""
        await processing_msg.edit_text(
            f"🔄 *Validating {len(extracted_files)} cookies...*{proxy_note}\n\n"
            f"⏱️ ~2 sec per cookie\n"
            f"✅ Valid: 0\n"
            f"❌ Invalid: 0\n"
            f"⏭️ Duplicates: 0",
            parse_mode='Markdown'
        )
        
        product = await db.products.find_one({"active": True}, {"_id": 0})
        product_id = product['id'] if product else None
        
        added_count = 0
        invalid_count = 0
        duplicate_count = 0
        last_email = ""
        last_credits = 0
        
        for idx, file_data in enumerate(extracted_files):
            try:
                file_name = file_data['filename']
                file_content = file_data['content']
                
                # Decode content
                cookie_content = None
                encodings = ['utf-8', 'utf-8-sig', 'utf-16', 'cp1252', 'latin-1']
                for enc in encodings:
                    try:
                        cookie_content = file_content.decode(enc)
                        break
                    except:
                        continue
                
                if not cookie_content:
                    cookie_content = file_content.decode('utf-8', errors='replace')
                
                # Check for duplicates by content hash
                content_hash = hashlib.md5(file_content).hexdigest()
                existing = await db.cloud_stock.find_one({"content_hash": content_hash})
                if existing:
                    duplicate_count += 1
                    continue
                
                # Real validation against Freepik API
                validation = await validate_cookie_for_purchase(cookie_content, use_proxy=True)
                
                if not validation or not validation.get('valid'):
                    invalid_count += 1
                    # Small delay to avoid rate limiting
                    await asyncio.sleep(1)
                    continue
                
                # Cookie is valid - extract details
                email = validation.get('email', 'Unknown')
                plan = validation.get('plan', 'Cloud')
                credits = validation.get('credits', 0)
                credits_total = validation.get('credits_total', 0)
                account_type = validation.get('account_type', 'Individual')
                team_name = validation.get('team_name', 'N/A')
                team_members = validation.get('team_members', 0)
                country = validation.get('country', 'N/A')
                status = validation.get('status', 'N/A')
                next_billing = validation.get('next_billing', 'N/A')
                
                last_email = email
                last_credits = credits
                
                # Add to cloud_stock
                stock_data = {
                    "id": generate_id(),
                    "file_content": base64.b64encode(file_content).decode('utf-8'),
                    "content_hash": content_hash,
                    "filename": file_name,
                    "email": email,
                    "plan": plan,
                    "credits": credits,
                    "credits_total": credits_total,
                    "product_id": product_id,
                    "sold": False,
                    "stock_type": "cloud",
                    "validated": True,
                    "account_type": account_type,
                    "team_name": team_name,
                    "team_members": team_members,
                    "country": country,
                    "status": status,
                    "next_billing": next_billing,
                    "added_by": "admin_cloud_validated",
                    "added_at": datetime.now(timezone.utc).isoformat()
                }
                
                await db.cloud_stock.insert_one(stock_data)
                added_count += 1
                
                # Delay between validations
                await asyncio.sleep(1)
                
                # Update progress
                try:
                    def format_credits(num):
                        if num >= 1000000:
                            return f"{num / 1000000:.1f}M"
                        elif num >= 1000:
                            return f"{num // 1000}k"
                        return str(num)
                    
                    await processing_msg.edit_text(
                        f"🔄 *Validating cookies one-by-one...*\n\n"
                        f"📊 Progress: {idx + 1}/{len(extracted_files)}\n"
                        f"━━━━━━━━━━━━━━━━━━━━\n"
                        f"✅ Valid: {added_count}\n"
                        f"❌ Invalid: {invalid_count}\n"
                        f"⏭️ Duplicates: {duplicate_count}\n"
                        f"━━━━━━━━━━━━━━━━━━━━\n"
                        f"📝 Last: `{last_email[:25]}...`\n"
                        f"💎 Credits: *{format_credits(last_credits)}*",
                        parse_mode='Markdown'
                    )
                except:
                    pass
                
            except Exception as e:
                logger.error(f"Error processing {file_data['filename']}: {e}")
                invalid_count += 1
                await asyncio.sleep(1)
        
        # Final summary
        total_cloud = await db.cloud_stock.count_documents({"sold": False})
        
        await processing_msg.edit_text(
            f"✅ *Cloud Stock Added with Validation*\n\n"
            f"✅ Valid & Added: {added_count}\n"
            f"❌ Invalid/Expired: {invalid_count}\n"
            f"⏭️ Duplicates: {duplicate_count}\n"
            f"📊 Total Processed: {len(extracted_files)}\n\n"
            f"☁️ Total Cloud Stock: {total_cloud}",
            parse_mode='Markdown'
        )
        
    except Exception as e:
        logger.error(f"[addcloudc] Error: {e}")
        await processing_msg.edit_text(f"❌ *Error:*\n\n{str(e)[:300]}", parse_mode='Markdown')


async def remove_cloud_command(update: Update, context):
    """Handle /rmcloud command - Admin removes ALL cloud stock
    Usage: /rmcloud
    Only admin can use this command
    """
    user = update.effective_user
    admin_id = int(os.getenv('ADMIN_TELEGRAM_ID', '1517013110'))
    
    if user.id != admin_id:
        await update.message.reply_text("❌ Only admin can use this command.")
        return
    
    # Get count before deletion
    count = await db.cloud_stock.count_documents({})
    
    if count == 0:
        await update.message.reply_text("📭 Cloud stock is already empty.")
        return
    
    # Delete all cloud stock
    result = await db.cloud_stock.delete_many({})
    
    await update.message.reply_text(
        f"🗑️ *Cloud Stock Cleared*\n\n"
        f"Deleted: {result.deleted_count} items",
        parse_mode='Markdown'
    )


async def get_hits_command(update: Update, context):
    """Handle /gethits command - Admin downloads all valid accounts as ZIP
    Usage: /gethits
    Only admin can use this command
    """
    user = update.effective_user
    admin_id = int(os.getenv('ADMIN_TELEGRAM_ID', '1517013110'))
    
    if user.id != admin_id:
        await update.message.reply_text("❌ Only admin can use this command.")
        return
    
    processing_msg = await update.message.reply_text(
        "🔄 *Collecting all valid accounts...*",
        parse_mode='Markdown'
    )
    
    try:
        # Get all unsold stock from both collections
        bot_stock = await db.stock.find({"sold": False}, {"_id": 0}).to_list(10000)
        cloud_stock = await db.cloud_stock.find({"sold": False}, {"_id": 0}).to_list(10000)
        
        all_accounts = []
        
        # Process bot stock
        for item in bot_stock:
            try:
                if item.get('file_content'):
                    content = base64.b64decode(item['file_content'])
                    filename = item.get('filename', f"{item.get('email', 'unknown')}_{item.get('id', 'stock')}.txt")
                    all_accounts.append({'filename': filename, 'content': content, 'source': 'bot_stock'})
            except Exception as e:
                logger.error(f"Error processing bot stock: {e}")
        
        # Process cloud stock
        for item in cloud_stock:
            try:
                if item.get('file_content'):
                    content = base64.b64decode(item['file_content'])
                    filename = item.get('filename', f"{item.get('email', 'cloud')}_{item.get('id', 'cloud')}.txt")
                    all_accounts.append({'filename': filename, 'content': content, 'source': 'cloud_stock'})
            except Exception as e:
                logger.error(f"Error processing cloud stock: {e}")
        
        if not all_accounts:
            await processing_msg.edit_text("📭 No valid accounts found in stock.")
            return
        
        await processing_msg.edit_text(
            f"🔄 *Creating ZIP with {len(all_accounts)} accounts...*",
            parse_mode='Markdown'
        )
        
        # Create ZIP file
        zip_buffer = io.BytesIO()
        with zipfile.ZipFile(zip_buffer, 'w', zipfile.ZIP_DEFLATED) as zf:
            # Track filenames to avoid duplicates
            used_names = {}
            for acc in all_accounts:
                fname = acc['filename']
                # Handle duplicate filenames
                if fname in used_names:
                    used_names[fname] += 1
                    name, ext = os.path.splitext(fname)
                    fname = f"{name}_{used_names[fname]}{ext}"
                else:
                    used_names[fname] = 1
                
                zf.writestr(fname, acc['content'])
        
        zip_buffer.seek(0)
        
        # Count by source
        bot_count = len([a for a in all_accounts if a['source'] == 'bot_stock'])
        cloud_count = len([a for a in all_accounts if a['source'] == 'cloud_stock'])
        
        # Send ZIP file
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        await context.bot.send_document(
            chat_id=update.effective_chat.id,
            document=zip_buffer,
            filename=f"valid_accounts_{timestamp}.zip",
            caption=f"📦 *All Valid Accounts*\n\n"
                    f"🤖 Bot Stock: {bot_count}\n"
                    f"☁️ Cloud Stock: {cloud_count}\n"
                    f"📊 Total: {len(all_accounts)}",
            parse_mode='Markdown'
        )
        
        await processing_msg.delete()
        
    except Exception as e:
        logger.error(f"[gethits] Error: {e}")
        await processing_msg.edit_text(f"❌ *Error:*\n\n{str(e)[:300]}", parse_mode='Markdown')


async def set_proxy_command(update: Update, context):
    """Handle /setproxy command - Admin sets proxy for cookie validation and downloads
    Supports multiple formats:
    - /setproxy http://ip:port
    - /setproxy http://user:pass@ip:port
    - /setproxy ip:port:user:pass (will be converted automatically)
    - /setproxy clear
    """
    global VALIDATION_PROXY, PROXY_LIST
    
    user = update.effective_user
    admin_id = int(os.getenv('ADMIN_TELEGRAM_ID', '1517013110'))
    
    if user.id != admin_id:
        await update.message.reply_text("❌ Only admin can use this command.")
        return
    
    # Initialize proxy list if not exists
    if 'PROXY_LIST' not in globals():
        PROXY_LIST = []
    
    if not context.args:
        current = f"`{VALIDATION_PROXY}`" if VALIDATION_PROXY else "Not set"
        proxy_count = len(PROXY_LIST) if PROXY_LIST else 0
        await update.message.reply_text(
            f"🌐 *Proxy Settings*\n\n"
            f"Current proxy: {current}\n"
            f"Proxy pool: {proxy_count} proxies\n\n"
            f"*Supported formats:*\n"
            f"`/setproxy http://ip:port`\n"
            f"`/setproxy http://user:pass@ip:port`\n"
            f"`/setproxy ip:port:user:pass`\n\n"
            f"*Multiple proxies (one per line):*\n"
            f"Reply with multiple proxies to add pool\n\n"
            f"`/setproxy clear` - Remove all proxies",
            parse_mode='Markdown'
        )
        return
    
    # Get all text (could be multiple proxies)
    full_text = update.message.text.replace('/setproxy', '').strip()
    
    if full_text.lower() == 'clear':
        VALIDATION_PROXY = None
        PROXY_LIST = []
        await update.message.reply_text(
            "✅ *Proxies Cleared*\n\n"
            "Downloads will use direct connection.",
            parse_mode='Markdown'
        )
        return
    
    # Parse proxies (can be multiple lines)
    proxy_lines = [line.strip() for line in full_text.split('\n') if line.strip()]
    valid_proxies = []
    
    for proxy_input in proxy_lines:
        converted_proxy = None
        
        # Format 1: Already in http://user:pass@ip:port or http://ip:port format
        if proxy_input.startswith('http://') or proxy_input.startswith('https://') or proxy_input.startswith('socks5://'):
            converted_proxy = proxy_input
        
        # Format 2: ip:port:user:pass
        elif proxy_input.count(':') == 3:
            parts = proxy_input.split(':')
            if len(parts) == 4:
                ip, port, username, password = parts
                converted_proxy = f"http://{username}:{password}@{ip}:{port}"
        
        # Format 3: ip:port (no auth)
        elif proxy_input.count(':') == 1:
            converted_proxy = f"http://{proxy_input}"
        
        if converted_proxy:
            valid_proxies.append(converted_proxy)
    
    if not valid_proxies:
        await update.message.reply_text(
            "❌ No valid proxies found.\n\n"
            "Supported formats:\n"
            "• `http://ip:port`\n"
            "• `http://user:pass@ip:port`\n"
            "• `ip:port:user:pass`\n",
            parse_mode='Markdown'
        )
        return
    
    # Set the first proxy as active, store all in pool
    PROXY_LIST = valid_proxies
    VALIDATION_PROXY = valid_proxies[0]
    
    # Test the first proxy
    test_status = "Testing..."
    try:
        import requests
        proxies = {'http': VALIDATION_PROXY, 'https': VALIDATION_PROXY}
        test_resp = magnific_get("https://www.magnific.com/api/user/session", proxies=proxies, timeout=15)
        if test_resp.status_code == 200:
            test_status = "✅ Working"
        elif test_resp.status_code == 403:
            test_status = "⚠️ Blocked (403)"
        else:
            test_status = f"⚠️ Status: {test_resp.status_code}"
    except requests.exceptions.ProxyError as e:
        test_status = "❌ Proxy connection failed"
    except Exception as e:
        test_status = f"❌ Error: {str(e)[:30]}"
    
    # Mask password in display
    display_proxy = VALIDATION_PROXY
    if '@' in display_proxy:
        # Hide password: http://user:****@ip:port
        import re
        display_proxy = re.sub(r':([^:@]+)@', r':****@', display_proxy)
    
    await update.message.reply_text(
        f"✅ *Proxy Set*\n\n"
        f"Active: `{display_proxy}`\n"
        f"Pool: *{len(valid_proxies)}* proxies\n"
        f"Test: {test_status}\n\n"
        f"_Proxy will be used for /dl and /ck commands._",
        parse_mode='Markdown'
    )


# Global proxy list for rotation
PROXY_LIST = []


def get_next_proxy():
    """Get next proxy from pool (simple rotation)"""
    global VALIDATION_PROXY, PROXY_LIST
    if not PROXY_LIST:
        return None
    
    # Find current index and move to next
    try:
        current_idx = PROXY_LIST.index(VALIDATION_PROXY)
        next_idx = (current_idx + 1) % len(PROXY_LIST)
    except (ValueError, IndexError):
        next_idx = 0
    
    VALIDATION_PROXY = PROXY_LIST[next_idx]
    return VALIDATION_PROXY


async def bonus_command(update: Update, context):
    """Handle /bonus command - Admin gives bonus accounts to all membership users
    Usage: /bonus 2 or /bonus 3 (number of extra accounts)
    Only admin can use this command
    """
    telegram_id = update.message.from_user.id
    
    # Check if admin
    if str(telegram_id) != ADMIN_TELEGRAM_ID:
        await update.message.reply_text("❌ Only admin can use this command!")
        return
    
    # Get bonus amount from command
    if not context.args or len(context.args) < 1:
        await update.message.reply_text(
            """
🎁 *Bonus Command*

━━━━━━━━━━━━━━━━━━━━
*Usage:* `/bonus <number>`

*Examples:*
• `/bonus 2` - Give 2 extra accounts
• `/bonus 3` - Give 3 extra accounts
• `/bonus 5` - Give 5 extra accounts

━━━━━━━━━━━━━━━━━━━━
_This will notify all membership users that they can collect bonus accounts today!_
""",
            parse_mode='Markdown'
        )
        return
    
    try:
        bonus_amount = int(context.args[0])
        if bonus_amount <= 0 or bonus_amount > 20:
            await update.message.reply_text("❌ Bonus amount must be between 1-20")
            return
    except ValueError:
        await update.message.reply_text("❌ Invalid number. Use: /bonus 3")
        return
    
    # Get current date for bonus tracking
    today = datetime.now(timezone.utc).strftime('%Y-%m-%d')
    
    # Save bonus to database
    await db.bonuses.insert_one({
        "id": generate_id(),
        "date": today,
        "amount": bonus_amount,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "created_by": telegram_id
    })
    
    # Get all active membership users
    active_memberships = await db.memberships.find({
        "is_active": True,
        "end_date": {"$gte": today}
    }, {"_id": 0}).to_list(1000)
    
    # Also get VIP members
    vip_members = await db.private_base.find({}, {"_id": 0}).to_list(100)
    
    # Combine all member telegram IDs
    member_ids = set()
    for m in active_memberships:
        member_ids.add(m.get('user_telegram_id'))
    for v in vip_members:
        member_ids.add(v.get('telegram_id'))
    
    if not member_ids:
        await update.message.reply_text("❌ No active membership users found!")
        return
    
    # Send notification to admin first
    await update.message.reply_text(
        f"""
🎁 *Bonus Activated!*

━━━━━━━━━━━━━━━━━━━━
📦 Bonus Accounts: *{bonus_amount}*
📅 Date: *{today}*
👥 Members to notify: *{len(member_ids)}*
━━━━━━━━━━━━━━━━━━━━

_Sending notifications..._
""",
        parse_mode='Markdown'
    )
    
    # Send notification to all members
    success_count = 0
    fail_count = 0
    
    bonus_message = f"""
🎁🎁🎁🎁🎁🎁🎁🎁🎁🎁🎁🎁🎁🎁

    ✨ 𝐁𝐎𝐍𝐔𝐒 𝐀𝐋𝐄𝐑𝐓! ✨

🎁🎁🎁🎁🎁🎁🎁🎁🎁🎁🎁🎁🎁🎁

Hey VIP Member! 🎉

━━━━━━━━━━━━━━━━━━━━━━━━━

📦 *{bonus_amount} BONUS ACCOUNTS*
   are now available for you!

━━━━━━━━━━━━━━━━━━━━━━━━━

✅ You can collect these *even if*
   you already collected today!

⏰ *Hurry!* Bonus expires at midnight!

━━━━━━━━━━━━━━━━━━━━━━━━━

👉 Click *🎫 Membership* to collect
   your bonus accounts now!

🎁🎁🎁🎁🎁🎁🎁🎁🎁🎁🎁🎁🎁🎁
"""
    
    for member_id in member_ids:
        try:
            await context.bot.send_message(
                chat_id=member_id,
                text=bonus_message,
                parse_mode='Markdown'
            )
            success_count += 1
        except Exception as e:
            logger.error(f"Failed to send bonus notification to {member_id}: {e}")
            fail_count += 1
    
    # Send summary to admin
    await update.message.reply_text(
        f"""
✅ *Bonus Notifications Sent!*

━━━━━━━━━━━━━━━━━━━━
✅ Sent: *{success_count}*
❌ Failed: *{fail_count}*
━━━━━━━━━━━━━━━━━━━━
""",
        parse_mode='Markdown'
    )


async def refund_command(update: Update, context):
    """Handle /refund command - Request refund for invalid purchased cookie
    User must reply to their purchased cookie file with /refund
    
    Warranty periods:
    - Reseller: 18 hours
    - Custom AI Credit: 24 hours
    - Download Cookies: 30 days
    """
    telegram_id = update.message.from_user.id
    username = update.message.from_user.username or update.message.from_user.first_name or "Unknown"
    
    # Get or create user
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        # Auto-create user
        user = {
            "id": generate_id(),
            "telegram_id": telegram_id,
            "username": username,
            "balance": 0.0,
            "currency": "BDT",
            "total_purchases": 0,
            "is_reseller": False,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.users.insert_one(user)
    
    # Must be a reply to a document
    if not update.message.reply_to_message or not update.message.reply_to_message.document:
        await update.message.reply_text(
            """
💸 *Refund Request*

━━━━━━━━━━━━━━━━━━━━
*How to request a refund:*

1️⃣ Find the cookie file you purchased
2️⃣ Reply to that file with /refund
3️⃣ Bot will check if cookie is invalid
4️⃣ If invalid & within warranty → Auto refund!

━━━━━━━━━━━━━━━━━━━━
*Warranty Periods:*
• Reseller accounts: *18 hours*
• Custom AI Credit: *24 hours*
• Download Cookies: *30 days*
━━━━━━━━━━━━━━━━━━━━
""",
            parse_mode='Markdown'
        )
        return
    
    processing_msg = await update.message.reply_text("🔄 *Processing refund request...*", parse_mode='Markdown')
    
    try:
        # Download the file
        replied_msg = update.message.reply_to_message
        file = await context.bot.get_file(replied_msg.document.file_id)
        file_bytes = await file.download_as_bytearray()
        raw_bytes = bytes(file_bytes)
        
        # Decode file content
        cookie_content = None
        encodings_to_try = ['utf-8', 'utf-8-sig', 'utf-16', 'utf-16-le', 'utf-16-be', 'cp1252', 'iso-8859-1', 'latin-1']
        
        for encoding in encodings_to_try:
            try:
                cookie_content = raw_bytes.decode(encoding)
                break
            except (UnicodeDecodeError, LookupError):
                continue
        
        if cookie_content is None:
            cookie_content = raw_bytes.decode('utf-8', errors='replace')
        
        if cookie_content.startswith('\ufeff'):
            cookie_content = cookie_content[1:]
        
        # Find matching purchase by looking at stock that was sold to this user
        # We'll match by file content or email from the cookie
        validation = await validate_cookie_for_purchase(cookie_content)
        cookie_email = validation.get('email', '').lower().strip() if validation else ''
        
        # Find the purchase record
        purchase = None
        stock_item = None
        
        # Search in stock for this user's purchases (handle both int and string telegram_id)
        user_purchases = await db.stock.find({
            "$or": [
                {"sold_to": telegram_id},
                {"sold_to": str(telegram_id)}
            ],
            "sold": True
        }, {"_id": 0}).to_list(100)
        
        logger.info(f"Refund: Found {len(user_purchases)} purchases for user {telegram_id}")
        logger.info(f"Refund: Cookie email from validation: {cookie_email}")
        
        for item in user_purchases:
            item_email = item.get('email', '').lower().strip()
            logger.info(f"Refund: Checking stock item email: {item_email}")
            
            # Match by email
            if cookie_email and item_email and item_email == cookie_email:
                stock_item = item
                logger.info(f"Refund: Matched by email: {item_email}")
                break
            
            # Also try matching by file content
            try:
                stored_content = base64.b64decode(item['file_content']).decode('utf-8', errors='replace')
                # Normalize both for comparison
                stored_normalized = stored_content.strip().replace('\r\n', '\n').replace('\r', '\n')
                cookie_normalized = cookie_content.strip().replace('\r\n', '\n').replace('\r', '\n')
                
                if stored_normalized == cookie_normalized:
                    stock_item = item
                    logger.info(f"Refund: Matched by file content")
                    break
                    
                # Try partial match (first 500 chars) for large files
                if len(stored_normalized) > 100 and stored_normalized[:500] == cookie_normalized[:500]:
                    stock_item = item
                    logger.info(f"Refund: Matched by partial file content")
                    break
            except Exception as e:
                logger.error(f"Refund: Error comparing file content: {e}")
                pass
        
        if not stock_item:
            # Debug: show what we're looking for
            debug_info = f"Email: {cookie_email}" if cookie_email else "No email detected"
            await processing_msg.edit_text(
                f"❌ *Purchase Not Found*\n\n"
                f"This cookie file wasn't purchased from your account.\n\n"
                f"_Debug: {debug_info}_\n"
                f"_Found {len(user_purchases)} purchases for your account._\n\n"
                f"_Make sure you're replying to a cookie file you purchased._",
                parse_mode='Markdown'
            )
            return
        
        # Check if already refunded
        if stock_item.get('refunded'):
            await processing_msg.edit_text(
                "❌ *Already Refunded*\n\n"
                "This purchase has already been refunded.",
                parse_mode='Markdown'
            )
            return
        
        # Determine warranty period based on purchase type
        purchase_type = stock_item.get('sold_via', 'custom_credit')
        sold_at = stock_item.get('sold_at')
        
        if not sold_at:
            await processing_msg.edit_text(
                "❌ *Purchase Date Unknown*\n\n"
                "Cannot determine purchase date for warranty check.\n"
                "Please contact support: @OGM010",
                parse_mode='Markdown'
            )
            return
        
        # Parse purchase time
        purchase_time = datetime.fromisoformat(sold_at.replace('Z', '+00:00'))
        time_since_purchase = datetime.now(timezone.utc) - purchase_time
        hours_since = time_since_purchase.total_seconds() / 3600
        days_since = time_since_purchase.days
        
        # Determine warranty based on purchase type
        warranty_hours = 24  # Default: Custom AI Credit
        warranty_name = "Custom AI Credit"
        
        if purchase_type == 'reseller':
            warranty_hours = 18
            warranty_name = "Reseller"
        elif purchase_type == 'download':
            warranty_hours = 30 * 24  # 30 days
            warranty_name = "Download Cookies"
        
        # Check if within warranty
        if hours_since > warranty_hours:
            if warranty_hours >= 24:
                warranty_text = f"{warranty_hours // 24} days"
            else:
                warranty_text = f"{warranty_hours} hours"
            
            if hours_since >= 24:
                elapsed_text = f"{days_since} days, {int(hours_since % 24)} hours"
            else:
                elapsed_text = f"{int(hours_since)} hours"
            
            await processing_msg.edit_text(
                f"""
❌ *Warranty Expired*

━━━━━━━━━━━━━━━━━━━━
📦 Purchase Type: *{warranty_name}*
⏱️ Warranty: *{warranty_text}*
📅 Time Since Purchase: *{elapsed_text}*
━━━━━━━━━━━━━━━━━━━━

Sorry, your warranty period has expired.
Contact support for assistance: @OGM010
""",
                parse_mode='Markdown'
            )
            return
        
        # Now check if the cookie is actually invalid
        await processing_msg.edit_text("🔄 *Validating cookie...*", parse_mode='Markdown')
        
        if validation and validation.get('valid'):
            await processing_msg.edit_text(
                f"""
❌ *Refund Denied - Cookie is Valid*

━━━━━━━━━━━━━━━━━━━━
📧 Email: `{validation.get('email', 'N/A')}`
🎯 Plan: *{validation.get('plan', 'N/A')}*
💎 Credits: *{format_credits(validation.get('credits', 0))}*
✅ Status: *VALID*
━━━━━━━━━━━━━━━━━━━━

This cookie is still working!
Refunds are only for invalid/expired cookies.
""",
                parse_mode='Markdown'
            )
            return
        
        # Cookie is invalid and within warranty - Process refund!
        # Get the purchase price
        price = stock_item.get('price_at_sale', 0)
        currency = user['currency']
        
        if price == 0:
            # Try to get from purchase record or calculate
            if purchase and purchase.get('price'):
                price = purchase['price']
            else:
                # Calculate based on type
                settings = await get_settings()
                if purchase_type == 'reseller':
                    price = settings.get('reseller_price', 150)
                elif purchase_type == 'download':
                    price = settings.get('download_cookies_price', 599)
                else:
                    # Custom AI credit - use stored price or estimate
                    product = await db.products.find_one({"active": True}, {"_id": 0})
                    if product:
                        price = calculate_price(stock_item.get('credits', 0), stock_item.get('plan', 'Premium'), product)
                    else:
                        price = 300  # Default fallback
        
        # Refund to user balance
        await db.users.update_one(
            {"telegram_id": telegram_id},
            {"$inc": {"balance": price}}
        )
        
        # Mark stock as refunded
        await db.stock.update_one(
            {"id": stock_item['id']},
            {"$set": {
                "refunded": True,
                "refunded_at": datetime.now(timezone.utc).isoformat(),
                "refund_reason": "auto_warranty"
            }}
        )
        
        # Record refund
        await db.refunds.insert_one({
            "id": generate_id(),
            "user_telegram_id": telegram_id,
            "stock_id": stock_item['id'],
            "email": stock_item.get('email'),
            "purchase_type": purchase_type,
            "amount": price,
            "currency": currency,
            "reason": "Cookie invalid within warranty",
            "validation_error": validation.get('error', 'Unknown') if validation else 'Validation failed',
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        
        # Get updated balance
        updated_user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
        
        # Calculate remaining warranty time
        remaining_hours = warranty_hours - hours_since
        if remaining_hours >= 24:
            remaining_text = f"{int(remaining_hours // 24)} days, {int(remaining_hours % 24)} hours"
        else:
            remaining_text = f"{int(remaining_hours)} hours"
        
        await processing_msg.edit_text(
            f"""
✅ *Refund Successful!*

━━━━━━━━━━━━━━━━━━━━
📦 *Purchase Details:*
📧 Account: `{stock_item.get('email', 'N/A')}`
🎯 Plan: *{stock_item.get('plan', 'N/A')}*
💎 Credits: *{format_credits(stock_item.get('credits', 0))}*

━━━━━━━━━━━━━━━━━━━━
💸 *Refund Details:*
💰 Amount: *{price:.0f} {currency}*
💵 New Balance: *{updated_user['balance']:.2f} {currency}*
📋 Type: *{warranty_name}*

━━━━━━━━━━━━━━━━━━━━
❌ Cookie Status: *INVALID*
⏱️ Warranty Remaining: *{remaining_text}*
━━━━━━━━━━━━━━━━━━━━

Your balance has been restored! 🎉
""",
            parse_mode='Markdown'
        )
        
        # Notify admin about refund
        try:
            admin_id = os.environ.get('ADMIN_TELEGRAM_ID', '1517013110')
            await context.bot.send_message(
                chat_id=admin_id,
                text=f"""
💸 *AUTO REFUND PROCESSED*

━━━━━━━━━━━━━━━━━━━━
👤 User: @{user.get('username', 'N/A')}
🆔 ID: `{telegram_id}`
━━━━━━━━━━━━━━━━━━━━
📧 Account: `{stock_item.get('email', 'N/A')}`
🎯 Plan: {stock_item.get('plan', 'N/A')}
💎 Credits: {stock_item.get('credits', 0):,}
━━━━━━━━━━━━━━━━━━━━
💰 Refunded: *{price:.0f} {currency}*
📋 Type: {warranty_name}
❌ Reason: Cookie invalid within warranty
━━━━━━━━━━━━━━━━━━━━
""",
                parse_mode='Markdown'
            )
        except Exception as e:
            logger.error(f"Failed to notify admin about refund: {e}")
        
    except Exception as e:
        logger.error(f"Refund error: {e}")
        await processing_msg.edit_text(
            f"❌ *Error processing refund:*\n\n{str(e)[:200]}\n\n"
            "Please contact support: @OGM010",
            parse_mode='Markdown'
        )


# ============================================================
# Magnific (formerly Freepik) HTTP helper
# Freepik migrated to magnific.com — Akamai BotManager blocks
# plain `requests`, so we use curl_cffi with chrome impersonation.
# ============================================================
def magnific_get(url: str, cookies=None, headers=None, timeout: int = 20, proxies=None, allow_redirects: bool = True):
    """GET helper that bypasses Akamai/Cloudflare bot challenges by impersonating Chrome 120 TLS fingerprint."""
    try:
        return curl_cffi_requests.get(
            url,
            cookies=cookies,
            headers=headers,
            timeout=timeout,
            proxies=proxies,
            impersonate='chrome120',
            allow_redirects=allow_redirects,
        )
    except Exception as exc:
        logger.error(f"[magnific_get] {url} -> {exc}")
        raise




async def process_cookie_check(checking_msg, cookie_content: str):
    """Process and validate Freepik cookies"""
    import json
    import asyncio
    
    try:
        # Parse cookies from content
        cookies = parse_cookie_content(cookie_content)
        
        if not cookies:
            await checking_msg.edit_text(
                "❌ *Could not parse cookies\\!*\n\n"
                "Please check the format\\. Supported:\n"
                "• JSON \\(EditThisCookie\\)\n"
                "• Netscape format\n"
                "• key\\=value pairs",
                parse_mode='MarkdownV2'
            )
            return
        
        # Check for GR_TOKEN
        cookie_str = '; '.join([f"{k}={v}" for k, v in cookies.items()])
        if 'GR_TOKEN' not in cookie_str and 'GR_REFRESH' not in cookie_str:
            await checking_msg.edit_text(
                "❌ *Invalid Magnific Cookie\\!*\n\nMissing GR\\_TOKEN and GR\\_REFRESH\\.",
                parse_mode='MarkdownV2'
            )
            return
        
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
            'Accept': 'application/json, text/plain, */*',
            'sec-ch-ua-platform': '"Windows"',
            'sec-ch-ua': '"Chromium";v="142", "Google Chrome";v="142", "Not_A Brand";v="99"',
            'sec-ch-ua-mobile': '?0',
            'sec-fetch-site': 'same-origin',
            'sec-fetch-mode': 'cors',
            'sec-fetch-dest': 'empty',
            'referer': 'https://www.magnific.com/user/my-subscriptions',
            'accept-language': 'en-GB,en;q=0.9,it;q=0.8'
        }
        
        # Helper function to make blocking requests in thread pool
        def check_freepik_session():
            return magnific_get(
                "https://www.magnific.com/api/user/session",
                cookies=cookies,
                headers=headers,
                timeout=15
            )
        
        # Step 1: Check session (run in thread to not block event loop)
        session_resp = await asyncio.to_thread(check_freepik_session)
        
        logger.info(f"Session API status: {session_resp.status_code}")
        
        # NOTE: Don't reject on session 401/500 — Magnific session endpoint requires a
        # live GR_TOKEN. Many valid exports only contain GR_REFRESH (which auto-refreshes
        # via /user/api/my-subscriptions). Let subscription endpoint be the source of truth.
        
        # Try to parse session response, but if it's a bot challenge (HTML with bm-verify),
        # gracefully fall back to subscription endpoint which is more reliable.
        response_text = session_resp.text.strip() if session_resp.status_code == 200 else ''
        logger.info(f"Session API response text (first 200 chars): {response_text[:200]}")

        session_data = {}
        session_challenged = False
        if session_resp.status_code == 200 and response_text and not response_text.startswith('<'):
            try:
                session_data = session_resp.json()
            except Exception as json_err:
                logger.warning(f"Session JSON parse failed (will fall back to subscriptions): {json_err}")
                session_challenged = True
        else:
            session_challenged = True
            logger.info("Session endpoint returned non-JSON / bot-challenge — falling back to subscriptions endpoint")
        
        logger.info(f"Session API response: {json.dumps(session_data)[:500]}")
        
        # Extract from nested 'data' structure if present
        data = session_data.get('data', session_data)
        is_premium = data.get('premium', False)
        wallet_id = data.get('wallet_id', '')
        
        # Extract user info from session API (fallback values)
        session_email = data.get('email', 'N/A')
        session_username = data.get('display_name') or data.get('login') or data.get('real_name', 'N/A')
        
        logger.info(f"Premium: {is_premium}, Wallet ID: {wallet_id}, Email: {session_email}, challenged: {session_challenged}")
        
        # Step 2: Get subscription details (run in thread)
        def get_subscription():
            return magnific_get(
                "https://www.magnific.com/user/api/my-subscriptions",
                cookies=cookies,
                headers=headers,
                timeout=15
            )
        
        sub_resp = await asyncio.to_thread(get_subscription)
        
        # Extract download limits from session data
        downloads_used = data.get('downloads', 0)
        downloads_limit = data.get('limit_downloads', 0)
        downloads_available = max(0, downloads_limit - downloads_used) if downloads_limit else 0
        
        result = {
            'valid': True,
            'premium': is_premium,
            'username': session_username,
            'email': session_email,
            'status': 'N/A',
            'plan': 'N/A',
            'country': 'N/A',
            'next_billing': 'N/A',
            'payment_brand': 'N/A',
            'card_last4': 'N/A',
            'credits_available': 0,
            'credits_total': 0,
            'downloads_available': downloads_available,
            'downloads_limit': downloads_limit,
            'downloads_used': downloads_used,
            'payment_failed': False,
            'expired': False,
            'account_type': 'Individual',
            'team_name': 'N/A',
            'team_members': 0
        }
        
        if sub_resp.status_code == 200:
            try:
                sub_data = sub_resp.json()
                logger.info(f"Subscription API response: {json.dumps(sub_data)[:500]}")
                
                # Extract billing info
                billing = sub_data.get('billing', {})
                result['username'] = billing.get('customerName', 'N/A')
                result['country'] = billing.get('customerCountryCode', 'N/A')
                result['email'] = billing.get('customerBillingEmail', 'N/A')
                
                # DON'T mark as Team Owner just because there's a company name
                # Company name in billing is just for invoices, not actual team access
                company_name = billing.get('customerCompanyName') or ''
                if isinstance(company_name, str):
                    company_name = company_name.strip()
                # Store company name but don't change account_type based on it
                if company_name and len(company_name) > 1:
                    result['company_name'] = company_name
                    logger.info(f"[Team Check] Found company name in billing (not team): {company_name}")
                
                # Extract payment method info
                payment_method = sub_data.get('paymentMethod', {})
                result['payment_brand'] = payment_method.get('brand') or payment_method.get('humanReadableTypeField', 'N/A')
                
                masked_number = payment_method.get('maskedNumber')
                if masked_number:
                    result['card_last4'] = masked_number.replace('*', '')
                else:
                    result['card_last4'] = payment_method.get('humanReadableValueField', 'N/A')
                
                # Check payment method status
                if payment_method.get('status') == 'invalid':
                    result['payment_failed'] = True
                
                # Extract purchase/subscription info
                purchases = sub_data.get('purchases', [])
                if purchases and len(purchases) > 0:
                    purchase = purchases[0]
                    result['status'] = purchase.get('purchaseStatus', 'N/A')
                    
                    # Get product info
                    product = purchase.get('purchaseProduct', {})
                    result['plan'] = product.get('productName', 'N/A')
                    
                    # Check premium based on purchase status
                    # But NOT if it's a Free plan
                    plan_lower = result['plan'].lower() if result['plan'] else ''
                    is_free_plan = 'free' in plan_lower
                    
                    # Check if it's ONLY a Business/Enterprise plan - mark as Team Owner
                    # Don't match "team" as it could be in other contexts
                    is_business_plan = 'business' in plan_lower or 'enterprise' in plan_lower
                    if is_business_plan and result['status'] == 'active':
                        result['account_type'] = 'Team Owner'
                        if not result['team_name'] or result['team_name'] == 'N/A':
                            result['team_name'] = 'Business Plan'
                        logger.info(f"[Team Check] Detected Business plan: {result['plan']} -> Team Owner")
                    
                    if result['status'] == 'active' and result['plan'] != 'N/A' and not is_free_plan:
                        result['premium'] = True
                    
                    next_billing = purchase.get('purchaseNextBillingDate', '')
                    if next_billing:
                        result['next_billing'] = next_billing.split(' ')[0] if ' ' in next_billing else next_billing.split('T')[0]
                
                # Check permissions - isFree flag is definitive
                permissions = sub_data.get('permissions', {})
                if permissions.get('isFree', False):
                    # Explicitly FREE - override any premium detection
                    result['premium'] = False
                elif not permissions.get('isFree', True):
                    result['premium'] = True
                
                result['has_pending_payments'] = permissions.get('hasPendingPayments', False)
                
            except Exception as e:
                logger.error(f"Error parsing subscription data: {e}")
        
        # Step 3: Get wallet/credits info (run in thread)
        if wallet_id:
            try:
                def get_wallet():
                    return magnific_get(
                        f"https://www.magnific.com/user/api/my-subscriptions/wallet-info/{wallet_id}",
                        cookies=cookies,
                        headers=headers,
                        timeout=15
                    )
                
                wallet_resp = await asyncio.to_thread(get_wallet)
                if wallet_resp.status_code == 200:
                    wallet_data = wallet_resp.json()
                    logger.info(f"Wallet API response: {json.dumps(wallet_data)[:300]}")
                    result['credits_available'] = wallet_data.get('totalCreditsAvailable', 0)
                    result['credits_total'] = wallet_data.get('totalCreditsOfPlan', 0)
            except Exception as e:
                logger.error(f"Error fetching wallet info: {e}")
        
        # Step 4: Get team members count if it's a company account
        if result['account_type'] == 'Team Owner':
            try:
                # Try multiple team API endpoints based on Freepik's internal API patterns
                team_endpoints = [
                    "https://www.magnific.com/api/teams",
                    "https://www.magnific.com/api/teams/managed",
                    "https://www.magnific.com/api/subscription/team",
                    "https://www.magnific.com/api/subscription/team/members",
                    "https://www.magnific.com/user/api/team",
                    "https://www.magnific.com/user/api/team/members",
                    "https://www.magnific.com/api/user/team",
                    "https://www.magnific.com/api/user/team/members",
                    "https://www.magnific.com/api/my-subscription/team",
                    "https://www.magnific.com/user/api/my-subscription/team",
                    "https://www.magnific.com/api/v2/teams",
                    "https://www.magnific.com/api/account/team"
                ]
                
                for endpoint in team_endpoints:
                    try:
                        def get_team_members(url=endpoint):
                            return magnific_get(url, cookies=cookies, headers=headers, timeout=10)
                        
                        team_resp = await asyncio.to_thread(get_team_members)
                        logger.info(f"[Team Members] {endpoint} -> {team_resp.status_code}")
                        
                        if team_resp.status_code == 200:
                            team_data = team_resp.json()
                            logger.info(f"[Team Members] Response: {str(team_data)[:500]}")
                            
                            # Try to extract member count from various structures
                            if isinstance(team_data, list):
                                result['team_members'] = len(team_data)
                                logger.info(f"[Team Members] Found {len(team_data)} members from list")
                                break
                            elif isinstance(team_data, dict):
                                # Check for nested data
                                data = team_data.get('data', team_data)
                                
                                # Check various possible keys for members
                                members = (data.get('members') or 
                                          data.get('teamMembers') or 
                                          data.get('team_members') or
                                          data.get('users') or
                                          data.get('items') or [])
                                
                                if isinstance(members, list) and len(members) > 0:
                                    result['team_members'] = len(members)
                                    logger.info(f"[Team Members] Found {len(members)} members from dict")
                                    break
                                elif isinstance(members, int) and members > 0:
                                    result['team_members'] = members
                                    logger.info(f"[Team Members] Found {members} members (int)")
                                    break
                                
                                # Check for count fields
                                count = (data.get('total') or 
                                        data.get('count') or 
                                        data.get('membersCount') or
                                        data.get('totalMembers') or
                                        data.get('seats_used') or 0)
                                if count > 0:
                                    result['team_members'] = count
                                    logger.info(f"[Team Members] Found {count} members from count field")
                                    break
                    except Exception as te:
                        logger.warning(f"[Team Members] Error with {endpoint}: {te}")
                        continue
            except Exception as e:
                logger.warning(f"[Team Members] Could not fetch team members: {e}")
        
        # Check if expired
        if result['next_billing'] and result['next_billing'] != 'N/A':
            try:
                next_date = datetime.strptime(result['next_billing'], '%Y-%m-%d')
                result['expired'] = next_date < datetime.now()
            except:
                pass
        
        # FINAL PREMIUM CHECK
        # Only mark as FREE if:
        # 1. Plan is explicitly "Free" (not just N/A - subscription API might not return plan name)
        # 2. AND has 0 credits
        plan_value = result.get('plan') or ''
        plan_lower = plan_value.lower().strip()
        has_credits = result.get('credits_available', 0) > 0 or result.get('credits_total', 0) > 0
        
        # Only explicitly "free" plans with no credits should be marked as free
        is_explicitly_free = plan_lower == 'free' or plan_lower.startswith('free ')
        
        logger.info(f"[/ck Premium Check] plan={plan_value}, has_credits={has_credits}, is_explicitly_free={is_explicitly_free}")
        
        # Override premium status only if explicitly free with no credits
        if is_explicitly_free and not has_credits:
            result['premium'] = False
            logger.info(f"[Validation] Marking as NOT premium - plan={plan_value}, credits={result.get('credits_available', 0)}")
        
        # If has credits, it's premium regardless of plan name
        if has_credits:
            result['premium'] = True
        
        # Format and send the result
        await send_cookie_check_result(checking_msg, result)
        
    except requests.exceptions.Timeout:
        await checking_msg.edit_text("❌ *Timeout\\!*\n\nConnection timed out\\. Try again later\\.", parse_mode='MarkdownV2')
    except Exception as e:
        logger.error(f"Cookie check error: {e}", exc_info=True)
        # Escape all MarkdownV2 special characters
        error_msg = str(e)[:80]
        for char in ['_', '*', '[', ']', '(', ')', '~', '`', '>', '#', '+', '-', '=', '|', '{', '}', '.', '!']:
            error_msg = error_msg.replace(char, f'\\{char}')
        await checking_msg.edit_text(f"❌ *Error\\!*\n\n{error_msg}", parse_mode='MarkdownV2')


async def validate_cookie_for_purchase(cookie_content: str, retry_count: int = 2, use_proxy: bool = True) -> dict:
    """
    Validate a cookie - same logic as /ck command.
    Returns full capture details including username, email, plan, credits, country, team info, etc.
    """
    global VALIDATION_PROXY
    import json
    import requests
    import asyncio
    
    result = {
        'valid': False, 
        'is_premium': False, 
        'credits': 0,
        'credits_total': 0,
        'error': None,
        'username': 'N/A',
        'email': 'N/A',
        'plan': 'N/A',
        'country': 'N/A',
        'status': 'N/A',
        'next_billing': 'N/A',
        'payment_brand': 'N/A',
        'card_last4': 'N/A',
        'account_type': 'Individual',  # Individual or Team Owner
        'team_name': 'N/A',
        'team_members': 0
    }
    
    try:
        # Parse cookies from content
        cookies = parse_cookie_content(cookie_content)
        
        if not cookies:
            result['error'] = 'Could not parse cookies'
            return result
        
        # Check for GR_TOKEN
        cookie_str = '; '.join([f"{k}={v}" for k, v in cookies.items()])
        if 'GR_TOKEN' not in cookie_str and 'GR_REFRESH' not in cookie_str:
            result['error'] = 'Missing GR_TOKEN and GR_REFRESH'
            return result
        
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
            'Accept': 'application/json, text/plain, */*',
            'sec-ch-ua-platform': '"Windows"',
            'sec-ch-ua': '"Chromium";v="142", "Google Chrome";v="142", "Not_A Brand";v="99"',
            'sec-ch-ua-mobile': '?0',
            'sec-fetch-site': 'same-origin',
            'sec-fetch-mode': 'cors',
            'sec-fetch-dest': 'empty',
            'referer': 'https://www.magnific.com/user/my-subscriptions',
            'accept-language': 'en-GB,en;q=0.9,it;q=0.8'
        }
        
        # Setup proxy if available and enabled
        proxies = None
        if use_proxy and VALIDATION_PROXY:
            proxies = {
                'http': VALIDATION_PROXY,
                'https': VALIDATION_PROXY
            }
        
        # Step 1: Check session
        def check_freepik_session():
            return magnific_get(
                "https://www.magnific.com/api/user/session",
                cookies=cookies,
                headers=headers,
                proxies=proxies,
                timeout=15
            )
        
        session_resp = await asyncio.to_thread(check_freepik_session)
        
        # Yield to event loop
        await asyncio.sleep(0)
        
        logger.info(f"[Validation] Session API status: {session_resp.status_code}")
        
        # NOTE: Don't reject on session 401/500 — Magnific session endpoint requires a
        # live GR_TOKEN. Many valid exports only contain GR_REFRESH, which the
        # /user/api/my-subscriptions endpoint accepts and auto-refreshes. Let
        # subscription endpoint be the source of truth.
        # Session endpoint is also protected by Akamai BotManager which sometimes returns
        # HTML challenge (bm-verify) on status 200. We must gracefully skip session
        # parsing and rely on the subscription endpoint when this happens.
        response_text = session_resp.text.strip() if session_resp.status_code == 200 else ''
        session_data = {}
        if session_resp.status_code == 200 and response_text and not response_text.startswith('<'):
            try:
                session_data = session_resp.json()
            except Exception:
                logger.warning("[Validation] Session JSON parse failed — falling back to subscription endpoint")
        else:
            logger.info(f"[Validation] Session unavailable (status={session_resp.status_code}) — using subscription endpoint as source of truth")
        
        # Extract from nested 'data' structure if present
        data = session_data.get('data', session_data)
        is_premium = data.get('premium', False)
        wallet_id = data.get('wallet_id', '')
        
        # Extract user info from session API (use as fallback)
        session_email = data.get('email', 'N/A')
        session_username = data.get('display_name') or data.get('login') or data.get('real_name', 'N/A')
        
        # Extract download limits from session data
        downloads_used = data.get('downloads', 0)
        downloads_limit = data.get('limit_downloads', 0)
        downloads_available = max(0, downloads_limit - downloads_used) if downloads_limit else 0
        
        # Pre-populate result with session data
        result['email'] = session_email
        result['username'] = session_username
        result['downloads_available'] = downloads_available
        result['downloads_limit'] = downloads_limit
        result['downloads_used'] = downloads_used
        
        # Step 2: Get subscription details
        def get_subscription():
            return magnific_get(
                "https://www.magnific.com/user/api/my-subscriptions",
                cookies=cookies,
                headers=headers,
                timeout=15
            )
        
        sub_resp = await asyncio.to_thread(get_subscription)
        
        if sub_resp.status_code in (401, 403):
            # Both session and subscription failed auth — cookie is truly expired/revoked
            result['error'] = f'Cookie expired or revoked ({sub_resp.status_code})'
            return result
        
        if sub_resp.status_code == 200:
            try:
                sub_data = sub_resp.json()
                
                # Extract billing info (override session data if available)
                billing = sub_data.get('billing', {})
                if billing.get('customerName'):
                    result['username'] = billing.get('customerName')
                if billing.get('customerCountryCode'):
                    result['country'] = billing.get('customerCountryCode')
                if billing.get('customerBillingEmail'):
                    result['email'] = billing.get('customerBillingEmail')
                
                # DON'T mark as Team Owner just because there's a company name
                # Company name in billing is just for invoices, not actual team access
                company_name = billing.get('customerCompanyName') or ''
                if isinstance(company_name, str):
                    company_name = company_name.strip()
                if company_name and len(company_name) > 1:
                    result['company_name'] = company_name
                    logger.info(f"[Team Check] Found company name in billing (not team): {company_name}")
                
                # Extract payment method info
                payment_method = sub_data.get('paymentMethod', {})
                result['payment_brand'] = payment_method.get('brand') or payment_method.get('humanReadableTypeField', 'N/A')
                
                masked_number = payment_method.get('maskedNumber')
                if masked_number:
                    result['card_last4'] = masked_number.replace('*', '')
                else:
                    result['card_last4'] = payment_method.get('humanReadableValueField', 'N/A')
                
                # Extract purchase/subscription info
                purchases = sub_data.get('purchases', [])
                if purchases and len(purchases) > 0:
                    purchase = purchases[0]
                    result['status'] = purchase.get('purchaseStatus', 'N/A')
                    
                    # Get product info
                    product = purchase.get('purchaseProduct', {})
                    result['plan'] = product.get('productName', 'N/A')
                    
                    # Check premium based on purchase status
                    # But NOT if it's a Free plan
                    plan_lower = result['plan'].lower() if result['plan'] else ''
                    is_free_plan = 'free' in plan_lower
                    
                    next_billing = purchase.get('purchaseNextBillingDate', '')
                    if next_billing:
                        result['next_billing'] = next_billing.split(' ')[0] if ' ' in next_billing else next_billing.split('T')[0]
                    
                    # Determine if the subscription period is still in effect.
                    next_billing_in_future = False
                    if next_billing:
                        from datetime import datetime, timezone
                        try:
                            # Magnific returns "YYYY-MM-DD HH:MM:SS" or ISO
                            nb = next_billing.replace('T', ' ').split('+')[0].split('.')[0].strip()
                            nb_dt = datetime.strptime(nb[:19], '%Y-%m-%d %H:%M:%S').replace(tzinfo=timezone.utc)
                            next_billing_in_future = nb_dt > datetime.now(timezone.utc)
                        except Exception:
                            pass
                    result['next_billing_in_future'] = next_billing_in_future
                    
                    status_lc = (result['status'] or '').lower().replace('-', '_')
                    # `active` is always premium (unless free plan)
                    if status_lc == 'active' and result['plan'] != 'N/A' and not is_free_plan:
                        is_premium = True
                    # `non_renewed`/`paused` are wind-down — still premium until next billing date passes
                    elif status_lc in WINDDOWN_STATUSES and not is_free_plan and next_billing_in_future:
                        is_premium = True
                
                # Check permissions - isFree flag is definitive
                permissions = sub_data.get('permissions', {})
                if permissions.get('isFree', False):
                    # Explicitly FREE - override any premium detection
                    is_premium = False
                elif not permissions.get('isFree', True):
                    is_premium = True
                
            except Exception as e:
                logger.error(f"Error parsing subscription data: {e}")
        
        result['is_premium'] = is_premium
        
        # Step 3: Get wallet/credits info
        if wallet_id:
            try:
                def get_wallet():
                    return magnific_get(
                        f"https://www.magnific.com/user/api/my-subscriptions/wallet-info/{wallet_id}",
                        cookies=cookies,
                        headers=headers,
                        timeout=15
                    )
                
                wallet_resp = await asyncio.to_thread(get_wallet)
                if wallet_resp.status_code == 200:
                    wallet_data = wallet_resp.json()
                    result['credits'] = wallet_data.get('totalCreditsAvailable', 0)
                    result['credits_total'] = wallet_data.get('totalCreditsOfPlan', 0)
            except Exception as e:
                logger.error(f"Error fetching wallet info: {e}")
        
        # Step 4: Check if account is Team Owner or Individual
        # Try multiple endpoints to find team info
        team_endpoints = [
            "https://www.magnific.com/api/teams/team",
            "https://www.magnific.com/api/user/teams",
            "https://www.magnific.com/user/api/teams",
            "https://www.magnific.com/api/teams/me",
            "https://www.magnific.com/api/v1/user/team"
        ]
        
        team_found = False
        for endpoint in team_endpoints:
            if team_found:
                break
            try:
                def get_team_info(url=endpoint):
                    return magnific_get(url, cookies=cookies, headers=headers, timeout=10)
                
                team_resp = await asyncio.to_thread(get_team_info)
                logger.info(f"[Team Check] {endpoint} -> {team_resp.status_code}")
                
                if team_resp.status_code == 200:
                    team_data = team_resp.json()
                    logger.info(f"[Team Check] Response: {str(team_data)[:500]}")
                    
                    if team_data:
                        # Check various possible structures
                        team_info = team_data.get('data', team_data)
                        
                        # Handle list response
                        if isinstance(team_info, list) and len(team_info) > 0:
                            team_info = team_info[0]
                        
                        if isinstance(team_info, dict):
                            # Try to find team name from various keys
                            team_name = (team_info.get('name') or 
                                        team_info.get('teamName') or 
                                        team_info.get('team_name') or '')
                            
                            # Try to find role from various keys
                            team_role = (team_info.get('role') or 
                                        team_info.get('userRole') or 
                                        team_info.get('user_role') or
                                        team_info.get('memberRole') or '')
                            
                            # Try to find members count
                            members = (team_info.get('members') or 
                                      team_info.get('membersCount') or 
                                      team_info.get('members_count') or
                                      team_info.get('totalMembers') or 0)
                            
                            # Check if this user is owner
                            is_owner = team_info.get('isOwner', team_info.get('is_owner', False))
                            
                            if team_name or team_role or is_owner:
                                result['team_name'] = team_name or 'My Team'
                                result['team_members'] = members if isinstance(members, int) else len(members) if isinstance(members, list) else 0
                                
                                # Determine account type
                                if is_owner or (team_role and team_role.lower() in ['owner', 'admin', 'administrator']):
                                    result['account_type'] = 'Team Owner'
                                    team_found = True
                                elif team_name:
                                    result['account_type'] = 'Team Member'
                                    team_found = True
            except Exception as e:
                logger.warning(f"[Team Check] Error with {endpoint}: {e}")
                continue
        
        # NOTE: Don't auto-detect team based on plan type alone
        # Only mark as Team Owner if we actually found team data from API endpoints
        # Business/Enterprise plans don't automatically mean team accounts
        
        # FINAL PREMIUM CHECK
        # Only mark as FREE if:
        # 1. Plan is explicitly "Free" (not just N/A - subscription API might not return plan name)
        # 2. AND has 0 credits
        plan_value = result.get('plan') or ''
        plan_lower = plan_value.lower().strip()
        has_credits = result.get('credits', 0) > 0 or result.get('credits_total', 0) > 0
        
        # Only explicitly "free" plans with no credits should be marked as free
        # N/A plan with credits is still premium (API just didn't return plan name)
        is_explicitly_free = plan_lower == 'free' or plan_lower.startswith('free ')
        
        logger.info(f"[Premium Check] plan={plan_value}, has_credits={has_credits}, is_explicitly_free={is_explicitly_free}, is_premium={is_premium}")
        
        # Override is_premium only if explicitly free with no credits
        if is_explicitly_free and not has_credits:
            is_premium = False
            logger.info(f"[Validation] Detected FREE account - plan={plan_value}, credits={result.get('credits', 0)}")
        
        # If has credits, it's premium regardless of plan name
        if has_credits:
            is_premium = True
        
        # Final premium check
        if not is_premium:
            result['error'] = 'Account is not premium (Free account)'
            return result
        
        # Reject any non-deliverable status (unpaid / payment_failed / on_hold / expired etc.)
        if is_rejected_status(result.get('status', '')):
            result['error'] = f"Account inactive ({result.get('status')})"
            result['valid'] = False
            return result
        
        # For wind-down statuses (non_renewed / paused): reject only if billing date has passed
        status_lower = (result.get('status') or '').lower().replace('-', '_')
        if status_lower in WINDDOWN_STATUSES:
            if not result.get('next_billing_in_future'):
                result['error'] = f"Subscription ended ({result.get('status')}, expired {result.get('next_billing','N/A')})"
                result['valid'] = False
                return result
            # Else: still valid until next_billing date — fall through as premium
            logger.info(f"[Validation] Accepting {status_lower} account — still valid until {result.get('next_billing')}")
        elif status_lower and status_lower not in ['active', 'n/a', '']:
            logger.warning(f"[Validation] Unknown status: {result.get('status')}")
        
        # Reject if Magnific marks payment as failed or there are pending payments
        if result.get('payment_failed') or result.get('has_pending_payments'):
            result['error'] = 'Payment on hold / pending payment'
            result['valid'] = False
            return result
        
        # Check if expired based on next_billing date
        if result['next_billing'] and result['next_billing'] != 'N/A':
            try:
                next_date = datetime.strptime(result['next_billing'], '%Y-%m-%d')
                if next_date < datetime.now():
                    result['error'] = 'Subscription expired'
                    return result
            except:
                pass
        
        result['valid'] = True
        return result
        
    except requests.exceptions.Timeout:
        result['error'] = 'Connection timeout'
        return result
    except Exception as e:
        logger.error(f"Cookie validation error: {e}")
        result['error'] = str(e)[:50]
        return result



def format_capture_message(validation: dict, stock_item: dict = None) -> str:
    """Format full capture details for cookie delivery"""
    country_flags = {
        "US": "🇺🇸", "GB": "🇬🇧", "CA": "🇨🇦", "AU": "🇦🇺", "DE": "🇩🇪", "FR": "🇫🇷",
        "ES": "🇪🇸", "IT": "🇮🇹", "BR": "🇧🇷", "MX": "🇲🇽", "IN": "🇮🇳", "JP": "🇯🇵",
        "KR": "🇰🇷", "TR": "🇹🇷", "NL": "🇳🇱", "PL": "🇵🇱", "TH": "🇹🇭", "VN": "🇻🇳",
        "PH": "🇵🇭", "ID": "🇮🇩", "MY": "🇲🇾", "SG": "🇸🇬", "AE": "🇦🇪", "SA": "🇸🇦"
    }
    
    country_code = validation.get('country', 'N/A')
    country_flag = country_flags.get(country_code.upper() if country_code else '', '🌍')
    
    username = str(validation.get('username', 'N/A'))
    email = str(validation.get('email', stock_item.get('email', 'N/A') if stock_item else 'N/A'))
    plan = str(validation.get('plan', stock_item.get('plan', 'N/A') if stock_item else 'N/A'))
    credits = validation.get('credits', stock_item.get('credits', 0) if stock_item else 0)
    credits_total = validation.get('credits_total', 0)
    status = str(validation.get('status', 'N/A'))
    next_billing = str(validation.get('next_billing', 'N/A'))
    payment_brand = str(validation.get('payment_brand', 'N/A'))
    card_last4 = str(validation.get('card_last4', ''))
    account_type = str(validation.get('account_type', 'Individual'))
    team_name = str(validation.get('team_name', 'N/A'))
    team_members = validation.get('team_members', 0)
    
    # Format credits - separate lines for total and available
    def format_num(num):
        if num >= 1000000:
            if num % 1000000 == 0:
                return f"{num // 1000000} Million"
            else:
                return f"{num / 1000000:.1f} Million".rstrip('0').rstrip('.')
        elif num >= 1000:
            if num % 1000 == 0:
                return f"{num // 1000}k"
            else:
                return f"{num / 1000:.1f}k".rstrip('0').rstrip('.')
        return str(num)
    
    if credits_total > 0:
        credits_info = f"💎 Total Credit: {format_num(credits_total)}\n💎 Available Credit: {format_num(credits)}"
    else:
        credits_info = f"💎 Credits: {format_num(credits)}"
    
    # Build payment info
    payment_info = ""
    if payment_brand and payment_brand != 'N/A':
        if card_last4:
            payment_info = f"💳 Payment: {payment_brand} ****{card_last4}\n"
        else:
            payment_info = f"💳 Payment: {payment_brand}\n"
    
    # Build team info
    team_info = ""
    if account_type == 'Team Owner':
        team_info = f"👥 Account: Team Owner\n🏢 Team: {team_name}\n👤 Members: {team_members}\n"
    elif account_type == 'Team Member':
        team_info = f"👥 Account: Team Member\n🏢 Team: {team_name}\n"
    else:
        team_info = f"👤 Account: Individual\n"
    
    # Status emoji
    status_emoji = "✅" if status.lower() == 'active' else "⚠️"
    
    # Use HTML parsing to avoid Markdown escape issues
    caption = f"""🍪 Premium Cookie File

━━━━━━━━━━━━━━━━━━━━
{status_emoji} Status: {status.upper()}
👤 User: {username}
📧 Email: {email}
🎯 Plan: {plan}
{country_flag} Country: {country_code}
━━━━━━━━━━━━━━━━━━━━
{team_info}━━━━━━━━━━━━━━━━━━━━
{credits_info}
📅 Next Billing: {next_billing}
{payment_info}━━━━━━━━━━━━━━━━━━━━
✅ Verified Premium Account"""
    
    return caption


async def send_cookie_check_result(checking_msg, result: dict):
    """Format and send the cookie check result"""
    country_flag = get_country_flag(result.get('country', ''))
    
    if not result.get('premium'):
        # Free account message
        username = escape_markdown_v2(str(result.get('username', 'N/A')))
        email = escape_markdown_v2(str(result.get('email', 'N/A')))
        country = escape_markdown_v2(str(result.get('country', 'N/A')))
        
        msg = f"""
❌ *FREE ACCOUNT*

━━━━━━━━━━━━━━━━━━━━
👤 *User:* {username}
📧 *Email:* {email}
{country_flag} *Country:* {country}
━━━━━━━━━━━━━━━━━━━━

⚠️ This is not a premium account\\!
"""
        await checking_msg.edit_text(msg, parse_mode='MarkdownV2')
        return
    
    # Determine status
    if result.get('payment_failed') or result.get('has_pending_payments'):
        status_emoji = "🚫"
        status_text = "PAYMENT FAILED"
    elif result.get('expired'):
        status_emoji = "⚠️"
        status_text = "EXPIRED"
    else:
        status_emoji = "✅"
        status_text = "ACTIVE"
    
    # Escape status text
    status_text = escape_markdown_v2(status_text)
    
    # Escape all values for MarkdownV2
    username = escape_markdown_v2(str(result.get('username', 'N/A')))
    email = escape_markdown_v2(str(result.get('email', 'N/A')))
    plan = escape_markdown_v2(str(result.get('plan', 'N/A')))
    country = escape_markdown_v2(str(result.get('country', 'N/A')))
    next_billing = escape_markdown_v2(str(result.get('next_billing', 'N/A')))
    
    credits_available = result.get('credits_available', 0)
    credits_total = result.get('credits_total', 0)
    
    # Format credits - separate lines for total and available
    def format_num(num):
        if num >= 1000000:
            if num % 1000000 == 0:
                return f"{num // 1000000} Million"
            else:
                return f"{num / 1000000:.1f} Million".rstrip('0').rstrip('.')
        elif num >= 1000:
            if num % 1000 == 0:
                return f"{num // 1000}k"
            else:
                return f"{num / 1000:.1f}k".rstrip('0').rstrip('.')
        return str(num)
    
    if credits_total > 0:
        credits_info = f"💎 *Total Credit:* {escape_markdown_v2(format_num(credits_total))}\n💎 *Available Credit:* {escape_markdown_v2(format_num(credits_available))}"
    else:
        credits_info = f"💎 *Credits:* {escape_markdown_v2(format_num(credits_available))}"
    
    # Build downloads info
    downloads_available = result.get('downloads_available', 0)
    downloads_limit = result.get('downloads_limit', 0)
    downloads_used = result.get('downloads_used', 0)
    
    downloads_info = ""
    if downloads_limit > 0:
        downloads_info = f"\n📥 *Downloads Today:* {escape_markdown_v2(str(downloads_available))}/{escape_markdown_v2(str(downloads_limit))}"
    
    # Build payment info if available
    payment_info = ""
    if result.get('payment_brand') and result.get('payment_brand') != 'N/A':
        brand = escape_markdown_v2(str(result.get('payment_brand', '')))
        card = escape_markdown_v2(str(result.get('card_last4', '')))
        payment_info = f"💳 *Payment:* {brand} \\*\\*\\*\\*{card}\n"
    
    # Build team info
    account_type = result.get('account_type', 'Individual')
    team_name = escape_markdown_v2(str(result.get('team_name', 'N/A')))
    team_members = escape_markdown_v2(str(result.get('team_members', 0)))
    
    team_info = ""
    if account_type == 'Team Owner':
        team_info = f"👥 *Account:* Team Owner\n🏢 *Team:* {team_name}\n👤 *Members:* {team_members}\n"
    elif account_type == 'Team Member':
        team_info = f"👥 *Account:* Team Member\n🏢 *Team:* {team_name}\n"
    else:
        team_info = f"👤 *Account:* Individual\n"
    
    # DEBUG: Log all variables before building message
    logger.info(f"[DEBUG] status_emoji={status_emoji}")
    logger.info(f"[DEBUG] status_text={status_text}")
    logger.info(f"[DEBUG] username={username}")
    logger.info(f"[DEBUG] email={email}")
    logger.info(f"[DEBUG] plan={plan}")
    logger.info(f"[DEBUG] country_flag={country_flag}")
    logger.info(f"[DEBUG] country={country}")
    logger.info(f"[DEBUG] next_billing={next_billing}")
    logger.info(f"[DEBUG] team_info={team_info}")
    logger.info(f"[DEBUG] credits_info={credits_info}")
    logger.info(f"[DEBUG] downloads_info={downloads_info}")
    logger.info(f"[DEBUG] payment_info={payment_info}")
    
    msg = f"""
✅ *COOKIE VALID\\!*

━━━━━━━━━━━━━━━━━━━━
{status_emoji} *Status:* {status_text}
👤 *User:* {username}
📧 *Email:* {email}
🎯 *Plan:* {plan}
{country_flag} *Country:* {country}
📅 *Next Billing:* {next_billing}
━━━━━━━━━━━━━━━━━━━━
{team_info}━━━━━━━━━━━━━━━━━━━━
{credits_info}{downloads_info}
{payment_info}━━━━━━━━━━━━━━━━━━━━

✅ Premium Account Verified\\!
"""
    logger.info(f"[DEBUG] Final message: {msg[:500]}")
    await checking_msg.edit_text(msg, parse_mode='MarkdownV2')


def escape_markdown_v2(text: str) -> str:
    """Escape special characters for Telegram MarkdownV2"""
    special_chars = ['_', '*', '[', ']', '(', ')', '~', '`', '>', '#', '+', '-', '=', '|', '{', '}', '.', '!']
    for char in special_chars:
        text = text.replace(char, f'\\{char}')
    return text


def get_country_flag(code: str) -> str:
    """Get country flag emoji from country code"""
    flags = {
        "US": "🇺🇸", "GB": "🇬🇧", "CA": "🇨🇦", "AU": "🇦🇺", "DE": "🇩🇪", "FR": "🇫🇷",
        "ES": "🇪🇸", "IT": "🇮🇹", "BR": "🇧🇷", "MX": "🇲🇽", "AR": "🇦🇷", "IN": "🇮🇳",
        "CN": "🇨🇳", "JP": "🇯🇵", "KR": "🇰🇷", "RU": "🇷🇺", "TR": "🇹🇷", "SA": "🇸🇦",
        "AE": "🇦🇪", "NL": "🇳🇱", "BE": "🇧🇪", "CH": "🇨🇭", "AT": "🇦🇹", "SE": "🇸🇪",
        "NO": "🇳🇴", "DK": "🇩🇰", "FI": "🇫🇮", "PL": "🇵🇱", "PT": "🇵🇹", "GR": "🇬🇷",
        "CZ": "🇨🇿", "HU": "🇭🇺", "RO": "🇷🇴", "BG": "🇧🇬", "HR": "🇭🇷", "SK": "🇸🇰",
        "SI": "🇸🇮", "EE": "🇪🇪", "LV": "🇱🇻", "LT": "🇱🇹", "IE": "🇮🇪", "NZ": "🇳🇿",
        "SG": "🇸🇬", "MY": "🇲🇾", "TH": "🇹🇭", "VN": "🇻🇳", "PH": "🇵🇭", "ID": "🇮🇩",
        "PK": "🇵🇰", "BD": "🇧🇩", "EG": "🇪🇬", "ZA": "🇿🇦", "NG": "🇳🇬", "KE": "🇰🇪",
        "CL": "🇨🇱", "CO": "🇨🇴", "PE": "🇵🇪", "VE": "🇻🇪", "UA": "🇺🇦", "IL": "🇮🇱"
    }
    return flags.get(code.upper() if code else '', '🌍')


def parse_cookie_content(cookie_text: str) -> dict:
    """Parse cookies from various formats (JSON, Netscape, key=value)"""
    import json
    cookies = {}
    cookie_text = cookie_text.strip()
    
    # Normalize line endings
    cookie_text = cookie_text.replace('\r\n', '\n').replace('\r', '\n')
    
    # Try JSON format first (array or object)
    try:
        parsed_json = json.loads(cookie_text)
        
        # If it's a list/array of cookie objects
        if isinstance(parsed_json, list):
            for cookie in parsed_json:
                if isinstance(cookie, dict) and 'name' in cookie and 'value' in cookie:
                    cookies[cookie['name']] = cookie['value']
        # If it's a dictionary
        elif isinstance(parsed_json, dict):
            cookies = parsed_json
        
        if cookies:
            logger.info(f"Parsed {len(cookies)} cookies from JSON format")
            return cookies
    except:
        pass
    
    # Try to extract JSON array from text
    json_match = re.search(r'\[(?:[^\[\]]|\[[^\]]*\])*\]', cookie_text, re.DOTALL)
    if json_match:
        try:
            parsed_json = json.loads(json_match.group())
            if isinstance(parsed_json, list):
                for cookie in parsed_json:
                    if isinstance(cookie, dict) and 'name' in cookie and 'value' in cookie:
                        cookies[cookie['name']] = cookie['value']
                if cookies:
                    logger.info(f"Parsed {len(cookies)} cookies from embedded JSON")
                    return cookies
        except:
            pass
    
    # Try Netscape format (tab-separated values)
    lines = cookie_text.split('\n')
    netscape_cookies = {}
    for line in lines:
        line = line.strip()
        
        if not line:
            continue
        
        # Handle #HttpOnly_ prefix
        if line.startswith('#HttpOnly_'):
            line = line.replace('#HttpOnly_', '', 1)
        elif line.startswith('#'):
            continue
        
        # Check if it's tab-separated (Netscape format)
        if '\t' in line:
            parts = line.split('\t')
            if len(parts) >= 7:
                cookie_name = parts[5].strip()
                cookie_value = parts[6].strip() if len(parts) > 6 else ''
                netscape_cookies[cookie_name] = cookie_value
    
    if netscape_cookies:
        logger.info(f"Parsed {len(netscape_cookies)} cookies from Netscape format")
        return netscape_cookies
    
    # Try semicolon-separated format (cookie: value; cookie2: value2)
    if ';' in cookie_text and '=' in cookie_text:
        try:
            parts = cookie_text.split(';')
            for part in parts:
                part = part.strip()
                if '=' in part:
                    key, value = part.split('=', 1)
                    cookies[key.strip()] = value.strip()
            if cookies:
                logger.info(f"Parsed {len(cookies)} cookies from semicolon format")
                return cookies
        except:
            pass
    
    # Try key=value format (one per line)
    if not cookies:
        for line in lines:
            line = line.strip()
            if '=' in line and not line.startswith('#') and not line.startswith('{') and not line.startswith('['):
                try:
                    key, value = line.split('=', 1)
                    cookies[key.strip()] = value.strip()
                except:
                    continue
    
    if cookies:
        logger.info(f"Parsed {len(cookies)} cookies from key=value format")
    else:
        logger.warning(f"Could not parse cookies. Content preview: {cookie_text[:200]}")
    
    return cookies


# Note: parse_netscape_cookies replaced by parse_cookie_content above


def get_country_name(code: str) -> str:
    """Get country name with flag from country code"""
    countries = {
        "AF": "Afghanistan 🇦🇫", "AL": "Albania 🇦🇱", "DZ": "Algeria 🇩🇿",
        "AR": "Argentina 🇦🇷", "AU": "Australia 🇦🇺", "AT": "Austria 🇦🇹",
        "BD": "Bangladesh 🇧🇩", "BE": "Belgium 🇧🇪", "BR": "Brazil 🇧🇷",
        "CA": "Canada 🇨🇦", "CN": "China 🇨🇳", "CO": "Colombia 🇨🇴",
        "CZ": "Czech Republic 🇨🇿", "DK": "Denmark 🇩🇰", "EG": "Egypt 🇪🇬",
        "FI": "Finland 🇫🇮", "FR": "France 🇫🇷", "DE": "Germany 🇩🇪",
        "GR": "Greece 🇬🇷", "HK": "Hong Kong 🇭🇰", "HU": "Hungary 🇭🇺",
        "IN": "India 🇮🇳", "ID": "Indonesia 🇮🇩", "IE": "Ireland 🇮🇪",
        "IL": "Israel 🇮🇱", "IT": "Italy 🇮🇹", "JP": "Japan 🇯🇵",
        "KR": "Korea 🇰🇷", "MY": "Malaysia 🇲🇾", "MX": "Mexico 🇲🇽",
        "NL": "Netherlands 🇳🇱", "NZ": "New Zealand 🇳🇿", "NG": "Nigeria 🇳🇬",
        "NO": "Norway 🇳🇴", "PK": "Pakistan 🇵🇰", "PH": "Philippines 🇵🇭",
        "PL": "Poland 🇵🇱", "PT": "Portugal 🇵🇹", "RO": "Romania 🇷🇴",
        "RU": "Russia 🇷🇺", "SA": "Saudi Arabia 🇸🇦", "SG": "Singapore 🇸🇬",
        "ZA": "South Africa 🇿🇦", "ES": "Spain 🇪🇸", "SE": "Sweden 🇸🇪",
        "CH": "Switzerland 🇨🇭", "TW": "Taiwan 🇹🇼", "TH": "Thailand 🇹🇭",
        "TR": "Turkey 🇹🇷", "UA": "Ukraine 🇺🇦", "AE": "UAE 🇦🇪",
        "GB": "United Kingdom 🇬🇧", "US": "United States 🇺🇸", "VN": "Vietnam 🇻🇳"
    }
    return countries.get(code.upper(), f"{code} 🌍")


async def start_command(update: Update, context):
    """Handle /start command"""
    user = update.effective_user
    telegram_id = str(user.id)
    
    existing_user = await db.users.find_one({"telegram_id": telegram_id})
    settings = await get_settings()
    
    # Get custom welcome message
    welcome_msg = settings.get('welcome_message', f"""
✨ *Welcome to Freepik Premium Shop!* ✨

Hello {user.first_name}! 👋

🎨 We offer premium Freepik cookies:
• 🍪 Premium Cookie Files
• 💎 High Credit Accounts
• 🔄 Fresh Daily Stock

Please select your preferred currency to continue:
""")
    # Replace placeholder with user's name
    welcome_msg = welcome_msg.replace("{name}", user.first_name or "User")
    
    if not existing_user:
        keyboard = [
            [InlineKeyboardButton("🇧🇩 BDT (Bangladeshi Taka)", callback_data="currency_BDT")],
            [InlineKeyboardButton("🇺🇸 USD (US Dollar)", callback_data="currency_USD")]
        ]
        reply_markup = InlineKeyboardMarkup(keyboard)
        
        await update.message.reply_text(welcome_msg, reply_markup=reply_markup, parse_mode='Markdown')
    else:
        # Show welcome message + main menu for existing users
        await update.message.reply_text(welcome_msg, parse_mode='Markdown')
        await show_main_menu(update, context)

async def show_main_menu(update, context, message=None):
    """Show main menu with keyboard buttons"""
    menu_text = """
🎨 *Freepik Premium Shop*

Welcome! Use the buttons below to navigate:
"""
    
    if message:
        await message.reply_text(menu_text, reply_markup=get_main_keyboard(), parse_mode='Markdown')
    elif update.message:
        await update.message.reply_text(menu_text, reply_markup=get_main_keyboard(), parse_mode='Markdown')
    elif update.callback_query:
        await update.callback_query.message.reply_text(menu_text, reply_markup=get_main_keyboard(), parse_mode='Markdown')

async def handle_text_message(update: Update, context):
    """Handle keyboard button presses"""
    text = update.message.text
    user = update.effective_user
    telegram_id = str(user.id)
    
    # Check if user exists
    existing_user = await db.users.find_one({"telegram_id": telegram_id})
    if not existing_user:
        await start_command(update, context)
        return
    
    # Define menu buttons - these should always work even during deposit flow
    menu_buttons = ["📥 Freepik Downloader", "💎 Buy AI Credit", "📥 Download Cookies", "🏪 Reseller Panel", 
                    "💰 Deposit", "👤 Profile", "🎫 Membership", "🆘 Support"]
    
    # If user clicks a menu button, clear any ongoing flow and process it
    if text in menu_buttons:
        # Clear any ongoing flow states
        context.user_data.pop('deposit_step', None)
        context.user_data.pop('deposit_data', None)
        context.user_data.pop('reseller_application', None)
        
        if text == "📥 Freepik Downloader":
            await show_freepik_downloader_menu(update, telegram_id, context)
        elif text == "💎 Buy AI Credit":
            await show_custom_credit_menu(update, telegram_id, context)
        elif text == "📥 Download Cookies":
            await show_download_cookies_menu(update, telegram_id, context)
        elif text == "🏪 Reseller Panel":
            await show_reseller_panel(update, telegram_id, context)
        elif text == "💰 Deposit":
            await start_deposit_flow(update, telegram_id, context)
        elif text == "👤 Profile":
            await show_profile(update, telegram_id)
        elif text == "🎫 Membership":
            await show_membership_menu(update, telegram_id, context)
        elif text == "🆘 Support":
            await show_support_menu(update)
        return
    
    # Handle admin actions (only for admin)
    if telegram_id == ADMIN_TELEGRAM_ID and context.user_data.get('admin_action'):
        handled = await handle_admin_text_input(update, context, text, telegram_id)
        if handled:
            return
    
    # Handle deposit flow states (only if not a menu button)
    deposit_step = context.user_data.get('deposit_step')
    if deposit_step:
        await handle_deposit_text(update, context, text, telegram_id)
        return
    
    # Handle reseller application flow
    if context.user_data.get('reseller_application'):
        await process_reseller_application(update, telegram_id, text, context)
        return
    
    # Handle reseller custom amount input
    if context.user_data.get('reseller_custom_amount'):
        await process_reseller_custom_amount(update, telegram_id, text, context)
        return
    
    # Auto-detect Freepik URLs (direct paste without /dl command)
    if 'freepik.com' in text.lower() and ('premium-' in text or '_' in text):
        # Extract URL from message
        import re
        url_match = re.search(r'https?://[^\s]+freepik\.com[^\s]+', text)
        if url_match:
            freepik_url = url_match.group(0)
            # Process as download command
            context.args = [freepik_url]
            await freepik_download_command(update, context)
            return
    
    # Unknown text - show menu
    await update.message.reply_text("Please use the menu buttons below.", reply_markup=get_main_keyboard())

async def handle_callback(update: Update, context):
    """Handle callback queries (inline buttons)"""
    query = update.callback_query
    await query.answer()
    
    data = query.data
    user = update.effective_user
    telegram_id = str(user.id)
    
    # Handle Freepik guidelines callback
    if data == "freepik_guidelines":
        guidelines = """📖 *Freepik Premium Download Guidelines*

━━━━━━━━━━━━━━━━━━━━
*How to Download:*

1️⃣ Send `/dl <freepik_url>` with any Freepik premium asset URL

2️⃣ Select your preferred format \\(EPS, JPG, AI, etc\\.\\)

3️⃣ The file will be downloaded and sent to you

━━━━━━━━━━━━━━━━━━━━
*Pricing:*
• Each download costs the displayed price
• Balance is deducted after successful download

*Supported:*
• Premium Photos
• Premium Vectors
• Premium PSD files
• Premium Icons

━━━━━━━━━━━━━━━━━━━━
*Need help?* Contact admin"""
        
        await query.answer()
        await query.message.reply_text(guidelines, parse_mode='MarkdownV2')
        return
    
    # Handle Freepik download callbacks
    if data.startswith("fpdl_"):
        await handle_freepik_download_callback(query, data)
        return
    
    if data.startswith("currency_"):
        currency = data.split("_")[1]
        await db.users.insert_one({
            "id": generate_id(),
            "telegram_id": telegram_id,
            "username": user.username,
            "balance": 0.0,
            "currency": currency,
            "total_purchases": 0,
            "is_reseller": False,
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        await query.message.reply_text(
            f"✅ Currency set to {currency}!\n\nWelcome to our store!",
            reply_markup=get_main_keyboard()
        )
    
    elif data == "buy_vip_membership":
        await process_vip_purchase(query, telegram_id, context)
        
    elif data.startswith("buy_"):
        await show_buy_confirmation(query, telegram_id, data, context)
    
    elif data.startswith("confirm_buy_"):
        await process_buy(query, telegram_id, data.replace("confirm_", ""), context)
        
    elif data.startswith("support_channel_"):
        await handle_support_channel(query, data)
        
    elif data == "back_support":
        # Show support menu again
        settings = await get_settings()
        support_channels = settings.get('support_channels', {})
        keyboard = [
            [InlineKeyboardButton("📱 Telegram", callback_data="support_channel_telegram")],
            [InlineKeyboardButton("💬 WhatsApp", callback_data="support_channel_whatsapp")],
            [InlineKeyboardButton("📘 Facebook", callback_data="support_channel_facebook")],
        ]
        text = """
🆘 *Support Center*

━━━━━━━━━━━━━━━━━━━━
Need help? We're here for you!

Please select your preferred contact method:
"""
        await query.message.reply_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')
        
    elif data.startswith("support_"):
        await handle_support_option(query, telegram_id, data)
        
    elif data.startswith("deposit_method_"):
        await handle_deposit_method(query, telegram_id, data, context)
    
    elif data == "deposit_via_agent":
        await handle_deposit_via_agent(query, telegram_id, context)

    elif data == "deposit_nowpayments":
        await handle_nowpayments_deposit(query, telegram_id, context)

    elif data.startswith("nowpay_coin_"):
        await create_nowpayments_bot_payment(query, telegram_id, data, context)

    elif data.startswith("nowpay_check_"):
        await check_nowpayments_bot_payment(query, telegram_id, data, context)

    elif data == "deposit_cryptopay":
        await handle_cryptopay_deposit(query, telegram_id, context)
    
    elif data == "deposit_zinipay":
        await handle_zinipay_deposit(query, telegram_id, context)
    
    elif data.startswith("cryptopay_asset_"):
        await create_cryptopay_invoice(query, telegram_id, data, context)
    
    elif data == "check_cryptopay_payment":
        await check_cryptopay_payment(query, telegram_id, context)
    
    elif data == "back_to_deposit_methods":
        # Restart deposit flow
        await query.message.reply_text(
            "💰 *Deposit Funds*\n\n📝 Enter the amount you want to deposit:",
            parse_mode='Markdown'
        )
        context.user_data['deposit_step'] = 'amount'
        context.user_data['deposit_data'] = {}
    
    elif data == "deposit_from_membership":
        # Start deposit flow from membership insufficient balance
        await query.message.reply_text(
            "💰 *Deposit Funds*\n\n📝 Enter the amount you want to deposit:",
            parse_mode='Markdown'
        )
        context.user_data['deposit_step'] = 'amount'
        context.user_data['deposit_data'] = {}
        
    elif data == "confirm_deposit":
        await confirm_deposit(query, telegram_id, context)
    
    elif data == "cancel_deposit":
        await cancel_deposit(query, telegram_id, context)
        
    elif data.startswith("admin_deposit_"):
        await handle_admin_deposit_action(query, data)
        
    elif data == "change_currency":
        await change_currency_menu(query)
        
    elif data.startswith("set_currency_"):
        await set_new_currency(query, telegram_id, data)
    
    elif data == "reseller_buy_custom":
        # Show custom amount input prompt
        context.user_data['reseller_custom_amount'] = True
        await query.message.reply_text(
            """
✏️ *Custom Amount*

━━━━━━━━━━━━━━━━━━━━
Enter the number of accounts you want to buy:

_Example: 15, 20, 50, 100_
━━━━━━━━━━━━━━━━━━━━
""",
            parse_mode='Markdown'
        )
    
    elif data.startswith("reseller_buy_"):
        await show_reseller_confirmation(query, telegram_id, data, context)
    
    elif data.startswith("confirm_reseller_"):
        await process_reseller_buy(query, telegram_id, data.replace("confirm_", ""), context)
    
    elif data.startswith("reseller_accept_"):
        # User accepts to buy available valid accounts
        await handle_reseller_accept_partial(query, telegram_id, context)
    
    elif data == "reseller_cancel_partial":
        # User cancels partial purchase
        context.user_data.pop('pending_reseller_items', None)
        context.user_data.pop('pending_reseller_price', None)
        await query.message.reply_text(
            "❌ Purchase cancelled. No charges were made.",
            reply_markup=get_main_keyboard()
        )
    
    elif data.startswith("download_buy_"):
        await process_download_buy(query, telegram_id, data, context)
    
    elif data.startswith("download_item_"):
        await show_download_confirmation(query, telegram_id, data, context)
    
    elif data.startswith("confirm_download_"):
        await process_download_item_buy(query, telegram_id, data.replace("confirm_", ""), context)
    
    elif data.startswith("aicredit_page_"):
        page = int(data.split("_")[2])
        await show_custom_credit_page(query, telegram_id, page, context)
    
    elif data.startswith("download_page_"):
        page = int(data.split("_")[2])
        await show_download_cookies_page(query, telegram_id, page, context)
    
    # Membership callbacks
    elif data.startswith("membership_buy_"):
        await process_membership_buy(query, telegram_id, data, context)
    
    elif data == "membership_collect":
        await collect_membership_accounts(query, telegram_id, context)
    
    elif data == "vip_collect":
        await collect_private_vip_accounts(query, telegram_id, context)
    
    # Check account callback (for membership accounts)
    elif data.startswith("check_acc_"):
        await handle_check_account_callback(query, data, context)
    
    # Admin panel callbacks
    elif data.startswith("admin_"):
        if telegram_id != ADMIN_TELEGRAM_ID:
            await query.answer("❌ Access denied!", show_alert=True)
            return
        await handle_admin_callback(query, telegram_id, data, context)
    
    elif data == "cancel_purchase":
        await query.message.reply_text(
            "❌ Purchase cancelled.\n\nUse the menu below to continue shopping.",
            reply_markup=get_main_keyboard()
        )
    
    elif data == "back_to_menu":
        await query.message.reply_text(
            "🏠 *Main Menu*\n\nUse the buttons below to navigate:",
            reply_markup=get_main_keyboard(),
            parse_mode='Markdown'
        )
    
    elif data == "ignore":
        pass  # Do nothing for page indicator button
    
    # Reseller application callbacks
    elif data == "reseller_apply":
        await start_reseller_application(query, telegram_id, context)
    
    elif data.startswith("reseller_approve_"):
        await handle_reseller_approval(query, data, approved=True, context=context)
    
    elif data.startswith("reseller_reject_"):
        # Ask for rejection reason
        applicant_id = data.split("_")[2]
        context.user_data['admin_action'] = 'reject_reseller'
        context.user_data['reject_reseller_id'] = applicant_id
        await query.message.reply_text(
            "📝 *Rejection Reason*\n\nPlease enter the reason for rejecting this application:\n\n_(This will be sent to the applicant)_",
            parse_mode='Markdown'
        )
    
    # Seller product approval callbacks
    elif data.startswith("approve_product:"):
        if telegram_id != ADMIN_TELEGRAM_ID:
            await query.answer("❌ Access denied!", show_alert=True)
            return
        product_id = data.split(":")[1]
        await handle_product_approval_telegram(query, product_id, approved=True)
    
    elif data.startswith("reject_product:"):
        if telegram_id != ADMIN_TELEGRAM_ID:
            await query.answer("❌ Access denied!", show_alert=True)
            return
        product_id = data.split(":")[1]
        context.user_data['admin_action'] = 'reject_seller_product'
        context.user_data['reject_product_id'] = product_id
        await query.message.reply_text(
            "📝 *Rejection Reason*\n\nPlease enter the reason for rejecting this product:\n\n_(This will be saved and shown to the seller)_",
            parse_mode='Markdown'
        )
    
    elif data.startswith("reseller_reject_noreason_"):
        # Reject without reason (fallback)
        await handle_reseller_approval(query, data.replace("_noreason", ""), approved=False, context=context)

async def show_buy_menu(update, telegram_id):
    """Show available products to buy"""
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        await update.message.reply_text("Please /start first!", reply_markup=get_main_keyboard())
        return
    
    products = await db.products.find({"active": True}, {"_id": 0}).to_list(100)
    if not products:
        products = [{
            "id": generate_id(),
            "name": "Freepik Premium",
            "description": "Premium Freepik cookies with AI credits",
            "price_per_100k_premium": 300,
            "price_per_100k_premium_plus": 350,
            "download_warranty_days": 30,
            "active": True
        }]
    
    stock_count = await db.stock.count_documents({"sold": False})
    
    keyboard = []
    for product in products:
        keyboard.append([InlineKeyboardButton(
            f"🎨 {product['name']} ({stock_count} in stock)",
            callback_data=f"buy_product_{product['id']}"
        )])
    
    text = f"""
🛒 *Buy Account*

Your Balance: *{user['balance']:.2f} {user['currency']}*

*Available Products:*

Select a product to purchase a random account:

━━━━━━━━━━━━━━━━━━━━
📋 *Terms for Resellers Account:*
Wholesale accounts have AI Credits (Min 18k - Max 20000k).
If account is invalid or damaged within 18 hours, we will refund your balance.
━━━━━━━━━━━━━━━━━━━━
"""
    
    await update.message.reply_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def show_custom_credit_menu(update, telegram_id, context, page=0):
    """Show custom AI credit options from stock - credits >= 15000 with pagination"""
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        await update.message.reply_text("Please /start first!", reply_markup=get_main_keyboard())
        return
    
    # Get product pricing
    product = await db.products.find_one({"active": True}, {"_id": 0})
    if not product:
        product = {
            "price_per_100k_premium": 300,
            "price_per_100k_premium_plus": 350,
            "price_per_100k_pro": 350,
            "price_per_100k_team": 350,
            "price_per_100k_essential": 300
        }
    
    # Get available stock with credits >= 15000
    stock_items = await db.stock.find({
        "sold": False, 
        "credits": {"$gte": 15000}
    }, {"_id": 0}).to_list(1000)
    
    if not stock_items:
        await update.message.reply_text(
            "❌ No AI Credit accounts available at the moment.\n\nPlease check back later!",
            reply_markup=get_main_keyboard()
        )
        return
    
    # Shuffle randomly
    random.shuffle(stock_items)
    
    # Store in context for pagination
    context.user_data['ai_credit_stock'] = stock_items
    
    await render_ai_credit_page(update.message, user, product, stock_items, page, context)

async def show_custom_credit_page(query, telegram_id, page, context):
    """Show paginated AI credit page"""
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        return
    
    product = await db.products.find_one({"active": True}, {"_id": 0})
    if not product:
        product = {
            "price_per_100k_premium": 300,
            "price_per_100k_premium_plus": 350,
            "price_per_100k_pro": 350,
            "price_per_100k_team": 350,
            "price_per_100k_essential": 300
        }
    
    stock_items = context.user_data.get('ai_credit_stock', [])
    if not stock_items:
        # Reload if not in context
        stock_items = await db.stock.find({
            "sold": False, 
            "credits": {"$gte": 15000}
        }, {"_id": 0}).to_list(1000)
        random.shuffle(stock_items)
        context.user_data['ai_credit_stock'] = stock_items
    
    await render_ai_credit_page(query.message, user, product, stock_items, page, context, edit=True)

async def render_ai_credit_page(message, user, product, stock_items, page, context, edit=False):
    """Render AI credit page with pagination"""
    settings = await get_settings()
    items_per_page = 5
    total_items = len(stock_items)
    total_pages = (total_items + items_per_page - 1) // items_per_page
    
    start_idx = page * items_per_page
    end_idx = min(start_idx + items_per_page, total_items)
    page_items = stock_items[start_idx:end_idx]
    
    # Check if user is reseller for discount
    is_reseller = user.get('is_reseller', False)
    discount_percent = settings.get('reseller_discount_percent', 10) if is_reseller else 0
    
    discount_text = ""
    if is_reseller and discount_percent > 0:
        discount_text = f"\n🏷️ *Reseller Discount: {discount_percent:.0f}% OFF*"
    
    text = f"""
💎 *Buy AI Credit*

💰 Balance: *{user['balance']:.2f} {user['currency']}*
📦 Total: *{total_items}* accounts{discount_text}

Select an account based on credits:
"""
    
    keyboard = []
    
    for item in page_items:
        credits_k = item['credits'] // 1000
        price_bdt = get_item_price(item, product)
        
        # Apply reseller discount
        if is_reseller and discount_percent > 0:
            price_bdt = price_bdt * (1 - discount_percent / 100)
        
        if user['currency'] == 'USD':
            price = price_bdt / settings.get('exchange_rate', 120)
            currency_symbol = "$"
        else:
            price = price_bdt
            currency_symbol = "Tk"
        
        # Get account type display
        account_type = item.get('account_type', 'Individual')
        
        if account_type in ['Team Owner', 'Team Member', 'Team (Business Plan)']:
            # Show Team Owner for team accounts
            type_display = "👥 Team Owner"
        else:
            # Show Plan name for Individual accounts
            plan = item.get('plan', 'Premium')
            plan_lower = plan.lower()
            if "essential" in plan_lower:
                type_display = f"✨ {plan}"
            elif "pro" in plan_lower:
                type_display = f"🔥 {plan}"
            elif "premium+" in plan_lower:
                type_display = f"💎 {plan}"
            elif "premium" in plan_lower:
                type_display = f"⭐ {plan}"
            elif "business" in plan_lower or "enterprise" in plan_lower:
                type_display = f"👥 Team Owner"
            else:
                type_display = f"⭐ {plan}"
        
        # Format credits
        def format_credits_short(c):
            if c >= 1000000:
                return f"{c / 1000000:.1f}M".rstrip('0').rstrip('.')
            elif c >= 1000:
                return f"{c // 1000}k"
            return str(c)
        
        credits_display = format_credits_short(item['credits'])
        
        # Format: Type/Plan | Credits | Price
        keyboard.append([InlineKeyboardButton(
            f"{type_display} | {credits_display} | {currency_symbol}{price:.0f}",
            callback_data=f"buy_credit_{item['id']}"
        )])
    
    # Pagination buttons
    nav_buttons = []
    if page > 0:
        nav_buttons.append(InlineKeyboardButton("⬅️ Previous", callback_data=f"aicredit_page_{page-1}"))
    
    nav_buttons.append(InlineKeyboardButton(f"📄 {page+1}/{total_pages}", callback_data="ignore"))
    
    if page < total_pages - 1:
        nav_buttons.append(InlineKeyboardButton("Next ➡️", callback_data=f"aicredit_page_{page+1}"))
    
    keyboard.append(nav_buttons)
    
    text += f"""
━━━━━━━━━━━━━━━━━━━━
🛡️ *24 Hours Warranty*
"""
    
    if edit:
        await message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')
    else:
        await message.reply_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def show_download_cookies_menu(update, telegram_id, context, page=0):
    """Show download cookies - credits < 15000, 100 download limit with pagination"""
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        await update.message.reply_text("Please /start first!", reply_markup=get_main_keyboard())
        return
    
    settings = await get_settings()
    download_price_bdt = settings.get('download_cookies_price', 599)
    
    # Check if user is reseller for discount
    is_reseller = user.get('is_reseller', False)
    discount_percent = settings.get('reseller_discount_percent', 10) if is_reseller else 0
    
    # Apply reseller discount
    if is_reseller and discount_percent > 0:
        download_price_bdt = download_price_bdt * (1 - discount_percent / 100)
    
    # Convert price if user uses USD
    if user['currency'] == 'USD':
        download_price = download_price_bdt / settings.get('exchange_rate', 120)
    else:
        download_price = download_price_bdt
    
    # Get available stock with credits < 15000 (Download Cookies section)
    stock_items = await db.stock.find({
        "sold": False, 
        "credits": {"$lt": 15000}
    }, {"_id": 0}).to_list(1000)
    
    if not stock_items:
        await update.message.reply_text(
            "❌ No Download Cookies available at the moment.\n\nPlease check back later!",
            reply_markup=get_main_keyboard()
        )
        return
    
    # Shuffle randomly
    random.shuffle(stock_items)
    
    # Store in context
    context.user_data['download_stock'] = stock_items
    context.user_data['download_price'] = download_price
    context.user_data['is_reseller'] = is_reseller
    context.user_data['discount_percent'] = discount_percent
    
    await render_download_page(update.message, user, stock_items, download_price, page, context)

async def show_download_cookies_page(query, telegram_id, page, context):
    """Show paginated download cookies page"""
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        return
    
    settings = await get_settings()
    download_price_bdt = settings.get('download_cookies_price', 599)
    
    # Check if user is reseller for discount
    is_reseller = user.get('is_reseller', False)
    discount_percent = settings.get('reseller_discount_percent', 10) if is_reseller else 0
    
    # Apply reseller discount
    if is_reseller and discount_percent > 0:
        download_price_bdt = download_price_bdt * (1 - discount_percent / 100)
    
    if user['currency'] == 'USD':
        download_price = download_price_bdt / settings.get('exchange_rate', 120)
    else:
        download_price = download_price_bdt
    
    stock_items = context.user_data.get('download_stock', [])
    if not stock_items:
        stock_items = await db.stock.find({
            "sold": False, 
            "credits": {"$lt": 15000}
        }, {"_id": 0}).to_list(1000)
        random.shuffle(stock_items)
        context.user_data['download_stock'] = stock_items
    
    context.user_data['is_reseller'] = is_reseller
    context.user_data['discount_percent'] = discount_percent
    
    await render_download_page(query.message, user, stock_items, download_price, page, context, edit=True)

async def render_download_page(message, user, stock_items, download_price, page, context, edit=False):
    """Render download cookies page with pagination"""
    items_per_page = 5
    total_items = len(stock_items)
    total_pages = (total_items + items_per_page - 1) // items_per_page
    
    start_idx = page * items_per_page
    end_idx = min(start_idx + items_per_page, total_items)
    page_items = stock_items[start_idx:end_idx]
    
    if user['currency'] == 'USD':
        currency_symbol = "$"
    else:
        currency_symbol = "Tk"
    
    # Check for reseller discount text
    is_reseller = context.user_data.get('is_reseller', user.get('is_reseller', False))
    discount_percent = context.user_data.get('discount_percent', 0)
    discount_text = ""
    if is_reseller and discount_percent > 0:
        discount_text = f"\n🏷️ *Reseller Discount: {discount_percent:.0f}% OFF*"
    
    text = f"""
📥 *Download Cookies*

💰 Balance: *{user['balance']:.2f} {user['currency']}*
📦 Total: *{total_items}* cookies{discount_text}

Select a cookie (100 downloads each):
"""
    
    keyboard = []
    
    for item in page_items:
        # Get plan emoji and display name
        plan_lower = item['plan'].lower()
        plan_display = item['plan']
        
        if "business" in plan_lower or "enterprise" in plan_lower:
            plan_emoji = "👥"
            plan_display = "Team Owner"
        elif "premium+" in plan_lower:
            plan_emoji = "💎"
        elif "pro team" in plan_lower or "proteam" in plan_lower:
            plan_emoji = "👥"
            plan_display = "Team Owner"
        elif "team" in plan_lower:
            plan_emoji = "👥"
            plan_display = "Team Owner"
        elif "pro" in plan_lower:
            plan_emoji = "🔥"
        elif "essential" in plan_lower:
            plan_emoji = "✨"
        elif "premium" in plan_lower:
            plan_emoji = "⭐"
        else:
            plan_emoji = "⭐"
        
        # Format: emoji Plan | 100 DL/day | Tk Price
        keyboard.append([InlineKeyboardButton(
            f"{plan_emoji} {plan_display} | 100 DL/day | {currency_symbol} {download_price:.0f}",
            callback_data=f"download_item_{item['id']}"
        )])
    
    # Pagination buttons
    nav_buttons = []
    if page > 0:
        nav_buttons.append(InlineKeyboardButton("⬅️ Previous", callback_data=f"download_page_{page-1}"))
    
    nav_buttons.append(InlineKeyboardButton(f"📄 {page+1}/{total_pages}", callback_data="ignore"))
    
    if page < total_pages - 1:
        nav_buttons.append(InlineKeyboardButton("Next ➡️", callback_data=f"download_page_{page+1}"))
    
    keyboard.append(nav_buttons)
    
    text += f"""
━━━━━━━━━━━━━━━━━━━━
🛡️ *30 Days Warranty*
"""
    
    if edit:
        await message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')
    else:
        await message.reply_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def show_download_confirmation(query, telegram_id, data, context):
    """Show confirmation with T&C before download cookie purchase"""
    item_id = data.replace("download_item_", "")
    
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        return
    
    settings = await get_settings()
    download_price_bdt = settings.get('download_cookies_price', 599)
    original_price_bdt = download_price_bdt
    
    # Check if user is reseller for discount
    is_reseller = user.get('is_reseller', False)
    discount_percent = settings.get('reseller_discount_percent', 10) if is_reseller else 0
    
    # Apply reseller discount
    if is_reseller and discount_percent > 0:
        download_price_bdt = download_price_bdt * (1 - discount_percent / 100)
    
    if user['currency'] == 'USD':
        price = download_price_bdt / settings.get('exchange_rate', 120)
        original_price = original_price_bdt / settings.get('exchange_rate', 120)
        currency_symbol = "$"
    else:
        price = download_price_bdt
        original_price = original_price_bdt
        currency_symbol = "Tk"
    
    # Check balance
    if user['balance'] < price:
        await query.message.reply_text(
            f"""
❌ *Insufficient Balance*

💰 Price: *{currency_symbol} {price:.0f}*
💵 Your Balance: *{user['balance']:.2f} {user['currency']}*

Use 💰 Deposit to add funds.
""",
            reply_markup=get_main_keyboard(),
            parse_mode='Markdown'
        )
        return
    
    # Check if cookie is available
    stock_item = await db.stock.find_one({"id": item_id, "sold": False}, {"_id": 0})
    if not stock_item:
        await query.message.reply_text(
            "❌ This cookie is no longer available!",
            reply_markup=get_main_keyboard()
        )
        return
    
    # Get terms from settings
    terms = settings.get('terms_messages', {}).get('download', 
        "All accounts have 30 days replacement warranty.\nIf your account gets damaged within 30 days after purchase, we will refund your balance.\nDaily download limit: 100 downloads per day.")
    
    # Build price display with discount
    if is_reseller and discount_percent > 0:
        price_text = f"~{currency_symbol} {original_price:.0f}~ → *{currency_symbol} {price:.0f}*"
        discount_text = f"\n🏷️ *Reseller Discount: {discount_percent:.0f}% OFF*"
    else:
        price_text = f"*{currency_symbol} {price:.0f}*"
        discount_text = ""
    
    confirmation_text = f"""
🛒 *Confirm Purchase*

━━━━━━━━━━━━━━━━━━━━
📧 Account: `{stock_item['email']}`
📋 Plan: *{stock_item['plan']}*
📥 Daily Limit: *100 downloads/day*
💰 Price: {price_text}{discount_text}
💵 Your Balance: *{user['balance']:.2f} {user['currency']}*
━━━━━━━━━━━━━━━━━━━━

📋 *Terms & Conditions:*
{terms}

━━━━━━━━━━━━━━━━━━━━
⚠️ By confirming, you agree to the terms above.
"""
    
    keyboard = [
        [
            InlineKeyboardButton("✅ Confirm Purchase", callback_data=f"confirm_download_item_{item_id}"),
            InlineKeyboardButton("❌ Cancel", callback_data="cancel_purchase")
        ]
    ]
    
    await query.message.reply_text(confirmation_text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def process_download_item_buy(query, telegram_id, data, context):
    """Process specific download item purchase with cookie validation and download limit check.
    If the selected account has <50 downloads available, try to find another account of the same plan type.
    If no valid accounts found, refund the user.
    """
    item_id = data.replace("download_item_", "")
    MIN_DOWNLOAD_LIMIT = 50  # Minimum downloads required for delivery
    
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        return
    
    settings = await get_settings()
    download_price_bdt = settings.get('download_cookies_price', 599)
    
    # Check if user is reseller for discount
    is_reseller = user.get('is_reseller', False)
    discount_percent = settings.get('reseller_discount_percent', 10) if is_reseller else 0
    
    # Apply reseller discount
    if is_reseller and discount_percent > 0:
        download_price_bdt = download_price_bdt * (1 - discount_percent / 100)
    
    if user['currency'] == 'USD':
        price = download_price_bdt / settings.get('exchange_rate', 120)
        currency_symbol = "$"
    else:
        price = download_price_bdt
        currency_symbol = "৳"
    
    if user['balance'] < price:
        await query.message.reply_text(
            f"""
❌ *Insufficient Balance*

💰 Price: *{price:.0f} {user['currency']}*
💵 Your Balance: *{user['balance']:.2f} {user['currency']}*

Use 💰 Deposit to add funds.
""",
            reply_markup=get_main_keyboard(),
            parse_mode='Markdown'
        )
        return
    
    # Check if initially selected cookie is still available
    stock_item = await db.stock.find_one({"id": item_id, "sold": False}, {"_id": 0})
    if not stock_item:
        await query.message.reply_text(
            "❌ This cookie is no longer available!",
            reply_markup=get_main_keyboard()
        )
        return
    
    original_plan = stock_item.get('plan', 'Premium')
    admin_id = os.environ.get('ADMIN_TELEGRAM_ID', '1517013110')
    
    # Show validating message
    progress_msg = await query.message.reply_text(
        "🔄 *Validating account and checking download limit...*", 
        parse_mode='Markdown'
    )
    
    # Helper function to try a single account
    async def try_account(item):
        """Validate an account and check if it has enough downloads. Returns (success, validation, reason)"""
        file_content = base64.b64decode(item['file_content'])
        cookie_text = file_content.decode('utf-8', errors='replace')
        
        validation = await validate_cookie_for_purchase(cookie_text)
        
        if not validation['valid']:
            return False, validation, f"invalid: {validation.get('error', 'Unknown')}"
        
        downloads_available = validation.get('downloads_available', 0)
        if downloads_available < MIN_DOWNLOAD_LIMIT:
            return False, validation, f"low_downloads: {downloads_available}/{MIN_DOWNLOAD_LIMIT}"
        
        return True, validation, None
    
    # Try the originally selected account first
    success, validation, fail_reason = await try_account(stock_item)
    delivered_item = stock_item
    
    if not success:
        # Original account failed - try to find another account of the same plan type
        logger.info(f"[Download Buy] Original account failed ({fail_reason}), searching for alternatives of plan: {original_plan}")
        
        # Update original account based on failure reason
        if "invalid" in fail_reason:
            await db.stock.update_one(
                {"id": stock_item['id']},
                {
                    "$set": {
                        "sold": True,
                        "sold_to": "INVALID_REMOVED",
                        "sold_at": datetime.now(timezone.utc).isoformat(),
                        "invalid_reason": validation.get('error', 'Unknown')
                    }
                }
            )
            # Notify admin about invalid account
            try:
                await context.bot.send_message(
                    chat_id=admin_id,
                    text=f"⚠️ *Invalid Stock Detected*\n\n"
                         f"Stock ID: `{stock_item['id']}`\n"
                         f"Email: `{stock_item['email']}`\n"
                         f"Plan: {stock_item['plan']}\n"
                         f"Reason: {validation.get('error', 'Unknown')}\n\n"
                         f"_Stock has been removed from inventory._",
                    parse_mode='Markdown'
                )
            except:
                pass
        elif "low_downloads" in fail_reason:
            # Update download info in stock
            await db.stock.update_one(
                {"id": stock_item['id']},
                {
                    "$set": {
                        "downloads_available": validation.get('downloads_available', 0),
                        "downloads_limit": validation.get('downloads_limit', 0),
                        "downloads_used": validation.get('downloads_used', 0),
                        "last_validated": datetime.now(timezone.utc).isoformat()
                    }
                }
            )
        
        # Find alternative accounts with the same plan type
        alternative_accounts = await db.stock.find({
            "sold": False,
            "id": {"$ne": stock_item['id']},  # Exclude the one we already tried
            "plan": {"$regex": f"^{re.escape(original_plan)}$", "$options": "i"}
        }, {"_id": 0}).to_list(50)
        
        # Update progress message
        try:
            await progress_msg.edit_text(
                f"🔄 *Original account has <{MIN_DOWNLOAD_LIMIT} downloads.*\n"
                f"Searching for another *{original_plan}* account...\n"
                f"📦 Checking {len(alternative_accounts)} alternatives...",
                parse_mode='Markdown'
            )
        except:
            pass
        
        # Try each alternative account
        found_valid = False
        for alt_item in alternative_accounts:
            await asyncio.sleep(0.5)  # Rate limiting
            alt_success, alt_validation, alt_fail_reason = await try_account(alt_item)
            
            if alt_success:
                # Found a valid alternative!
                found_valid = True
                delivered_item = alt_item
                validation = alt_validation
                success = True
                logger.info(f"[Download Buy] Found valid alternative: {alt_item.get('email')}")
                break
            else:
                # Update this account's status too
                if "invalid" in alt_fail_reason:
                    await db.stock.update_one(
                        {"id": alt_item['id']},
                        {
                            "$set": {
                                "sold": True,
                                "sold_to": "INVALID_REMOVED",
                                "sold_at": datetime.now(timezone.utc).isoformat(),
                                "invalid_reason": alt_validation.get('error', 'Unknown')
                            }
                        }
                    )
                elif "low_downloads" in alt_fail_reason:
                    await db.stock.update_one(
                        {"id": alt_item['id']},
                        {
                            "$set": {
                                "downloads_available": alt_validation.get('downloads_available', 0),
                                "downloads_limit": alt_validation.get('downloads_limit', 0),
                                "downloads_used": alt_validation.get('downloads_used', 0),
                                "last_validated": datetime.now(timezone.utc).isoformat()
                            }
                        }
                    )
        
        if not found_valid:
            # No valid accounts found - REFUND user (but we didn't charge yet, so just inform)
            try:
                await progress_msg.delete()
            except:
                pass
            
            # Notify admin about stock shortage
            try:
                await context.bot.send_message(
                    chat_id=admin_id,
                    text=f"🚨 *STOCK ALERT - No Valid Accounts!*\n\n"
                         f"━━━━━━━━━━━━━━━━━━━━\n"
                         f"📋 Plan: *{original_plan}*\n"
                         f"⚠️ All accounts of this type have <{MIN_DOWNLOAD_LIMIT} downloads\n"
                         f"👤 User `{telegram_id}` tried to purchase\n"
                         f"━━━━━━━━━━━━━━━━━━━━\n\n"
                         f"_Please add new stock for this plan type!_",
                    parse_mode='Markdown'
                )
            except:
                pass
            
            await query.message.reply_text(
                f"""
❌ *No Valid Accounts Available*

━━━━━━━━━━━━━━━━━━━━
📋 Plan: *{original_plan}*
⚠️ All accounts of this type have insufficient download limit (<{MIN_DOWNLOAD_LIMIT} downloads)

💰 *Your balance has NOT been deducted.*
Balance: *{user['balance']:.2f} {user['currency']}*

Please try a different plan type or contact support.
━━━━━━━━━━━━━━━━━━━━
""",
                reply_markup=get_main_keyboard(),
                parse_mode='Markdown'
            )
            return
    
    # Delete progress message
    try:
        await progress_msg.delete()
    except:
        pass
    
    # Account is valid and has enough downloads - Process purchase - deduct balance
    file_content = base64.b64decode(delivered_item['file_content'])
    
    await db.users.update_one(
        {"telegram_id": telegram_id},
        {"$inc": {"balance": -price, "total_purchases": 1}}
    )
    
    # Mark as sold - each cookie sold to only 1 person
    await db.stock.update_one(
        {"id": delivered_item['id']},
        {
            "$set": {
                "sold": True,
                "sold_to": telegram_id,
                "sold_at": datetime.now(timezone.utc).isoformat(),
                "sold_via": "download",
                "price_at_sale": price,
                # Update download info from validation
                "downloads_available": validation.get('downloads_available', 0),
                "downloads_limit": validation.get('downloads_limit', 0),
                "downloads_used": validation.get('downloads_used', 0)
            }
        }
    )
    
    await db.purchases.insert_one({
        "id": generate_id(),
        "user_telegram_id": telegram_id,
        "stock_id": delivered_item['id'],
        "email": delivered_item.get('email'),
        "product_name": "Freepik Download Cookie",
        "plan": delivered_item['plan'],
        "credits": delivered_item.get('credits', 0),
        "downloads_available": validation.get('downloads_available', 0),
        "price": price,
        "currency": user['currency'],
        "purchase_type": "download_cookies",
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    
    # Get terms for download cookies from settings
    settings = await get_settings()
    terms = settings.get('terms_messages', {}).get('download', 
        "All accounts have 30 days replacement warranty.\nIf your account gets damaged within 30 days after purchase, we will refund your balance.\nDaily download limit: 100 downloads per day.")
    
    # Show which account was delivered (original or alternative)
    delivery_note = ""
    if delivered_item['id'] != item_id:
        delivery_note = f"\n_Note: Delivered a different {original_plan} account with better download limit._"
    
    downloads_available = validation.get('downloads_available', 0)
    downloads_limit = validation.get('downloads_limit', 100)
    
    success_msg = f"""
✅ *Purchase Successful!*

━━━━━━━━━━━━━━━━━━━━
📧 Account: `{delivered_item['email']}`
📋 Plan: *{delivered_item['plan']}*
📥 Downloads Available: *{downloads_available}/{downloads_limit}*
💰 Price: *{price:.0f} {user['currency']}*
━━━━━━━━━━━━━━━━━━━━

📋 *Terms & Conditions:*
{terms}{delivery_note}

Thank you! 🙏
Support: @OGM010
"""
    
    await query.message.reply_text(success_msg, reply_markup=get_main_keyboard(), parse_mode='Markdown')
    
    # Send file with full capture details
    import io
    file_buffer = io.BytesIO(file_content)
    file_buffer.name = delivered_item['filename']
    
    # Use validation result for capture message  
    capture_caption = format_capture_message(validation, delivered_item)
    
    await context.bot.send_document(
        chat_id=query.message.chat_id,
        document=file_buffer,
        caption=capture_caption
    )
    
    # Notify admin about purchase
    await notify_admin_purchase(
        user=user,
        purchase_type="Download Cookie",
        items_count=1,
        total_price=price,
        credits=validation.get('credits', delivered_item.get('credits', 0))
    )
    
    # Check if stock is running low for this plan type and notify admin
    remaining_stock = await db.stock.count_documents({
        "sold": False,
        "plan": {"$regex": f"^{re.escape(original_plan)}$", "$options": "i"}
    })
    
    if remaining_stock <= 3:
        try:
            await context.bot.send_message(
                chat_id=admin_id,
                text=f"📦 *Low Stock Alert*\n\n"
                     f"━━━━━━━━━━━━━━━━━━━━\n"
                     f"📋 Plan: *{original_plan}*\n"
                     f"📦 Remaining: *{remaining_stock}* accounts\n"
                     f"━━━━━━━━━━━━━━━━━━━━\n\n"
                     f"_Please add more stock for this plan type!_",
                parse_mode='Markdown'
            )
        except:
            pass

async def process_download_buy(query, telegram_id, data, context):
    """Process download cookies purchase - legacy function"""
    plan_key = data.replace("download_buy_", "").replace("_", " ").replace("plus", "+")
    
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        return
    
    settings = await get_settings()
    download_price_bdt = settings.get('download_cookies_price', 599)
    
    # Convert price for user's currency
    if user['currency'] == 'USD':
        price = download_price_bdt / settings.get('exchange_rate', 120)
    else:
        price = download_price_bdt
    
    # Check balance
    if user['balance'] < price:
        await query.message.reply_text(
            f"""
❌ *Insufficient Balance*

Price: *{price:.2f} {user['currency']}*
Your Balance: *{user['balance']:.2f} {user['currency']}*

Use 💰 Deposit to add funds.
""",
            reply_markup=get_main_keyboard(),
            parse_mode='Markdown'
        )
        return
    
    # Find a random cookie from the plan with credits < 15000
    stock_item = await db.stock.find_one({
        "sold": False,
        "credits": {"$lt": 15000},
        "plan": {"$regex": plan_key, "$options": "i"}
    }, {"_id": 0})
    
    if not stock_item:
        await query.message.reply_text(
            f"❌ No {plan_key} accounts available!",
            reply_markup=get_main_keyboard()
        )
        return
    
    # Process purchase
    await db.users.update_one(
        {"telegram_id": telegram_id},
        {"$inc": {"balance": -price, "total_purchases": 1}}
    )
    
    await db.stock.update_one(
        {"id": stock_item['id']},
        {
            "$set": {
                "sold": True,
                "sold_to": telegram_id,
                "sold_at": datetime.now(timezone.utc).isoformat()
            }
        }
    )
    
    # Record purchase
    await db.purchases.insert_one({
        "id": generate_id(),
        "user_telegram_id": telegram_id,
        "product_name": "Freepik Download",
        "plan": stock_item['plan'],
        "credits": stock_item['credits'],
        "price": price,
        "currency": user['currency'],
        "purchase_type": "download_cookies",
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    
    # Send cookie file
    file_content = base64.b64decode(stock_item['file_content'])
    
    success_msg = f"""
✅ *Purchase Successful!*

━━━━━━━━━━━━━━━━━━━━
📧 Account: `{stock_item['email']}`
📋 Plan: *{stock_item['plan']}*
📥 Download Limit: *100 downloads*
💰 Price: *{price:.2f} {user['currency']}*
━━━━━━━━━━━━━━━━━━━━

📋 *Terms for Download Cookies:*
All accounts have 30 days replacement warranty.
If your account gets damaged within 30 days after purchase, we will refund it.

Your cookie file is being sent...

Thank you! For support: @OGM010 🙏
"""
    
    await query.message.reply_text(success_msg, reply_markup=get_main_keyboard(), parse_mode='Markdown')
    
    # Send file with full capture details
    import io
    file_buffer = io.BytesIO(file_content)
    file_buffer.name = stock_item['filename']
    
    # Use stock_item for capture message (legacy function doesn't validate)
    capture_caption = format_capture_message(stock_item, stock_item)
    
    await context.bot.send_document(
        chat_id=query.message.chat_id,
        document=file_buffer,
        caption=capture_caption
    )

async def show_reseller_panel(update, telegram_id, context):
    """Show reseller panel - only for approved resellers"""
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        await update.message.reply_text("Please /start first!", reply_markup=get_main_keyboard())
        return
    
    # Check if user is approved reseller
    if not user.get('is_reseller', False):
        # Check if already applied
        existing_application = await db.reseller_applications.find_one({
            "user_telegram_id": telegram_id,
            "status": "pending"
        })
        
        if existing_application:
            await update.message.reply_text(
                """
⏳ *Application Pending*

━━━━━━━━━━━━━━━━━━━━
Your reseller application is under review.

We will notify you once it's approved!

Thank you for your patience! 🙏
━━━━━━━━━━━━━━━━━━━━
""",
                reply_markup=get_main_keyboard(),
                parse_mode='Markdown'
            )
            return
        
        # Show application option
        keyboard = [
            [InlineKeyboardButton("📝 Apply for Reseller", callback_data="reseller_apply")]
        ]
        
        # Escape underscores in username for Markdown
        username_safe = (user.get('username') or 'there').replace('_', '\\_')
        
        await update.message.reply_text(
            f"""
🏪 *Become a Reseller!*

━━━━━━━━━━━━━━━━━━━━
👋 Hello @{username_safe}!

We're excited that you're interested in becoming a reseller! 🎉

━━━━━━━━━━━━━━━━━━━━
✨ *Reseller Benefits:*
━━━━━━━━━━━━━━━━━━━━
💰 Wholesale pricing
📦 Bulk account purchases
🎯 Priority support
💵 Better profit margins

━━━━━━━━━━━━━━━━━━━━
📋 *Requirements:*
━━━━━━━━━━━━━━━━━━━━
• Active selling platform
• Facebook Page/Group, Website, or other platform
• Genuine business intent

━━━━━━━━━━━━━━━━━━━━
Ready to join our reseller team? 
Click below to apply! 👇
""",
            reply_markup=InlineKeyboardMarkup(keyboard),
            parse_mode='Markdown'
        )
        return
    
    # Get settings for reseller price
    settings = await get_settings()
    reseller_price = settings.get('reseller_price_per_account', 150)
    
    # Convert to user's currency
    if user['currency'] == 'USD':
        reseller_price = reseller_price / settings.get('exchange_rate', 120)
        currency_symbol = "$"
    else:
        currency_symbol = "Tk"
    
    # Get stock count
    stock_count = await db.stock.count_documents({"sold": False})
    
    text = f"""
🏪 *Reseller Panel*

💰 Balance: *{user['balance']:.2f} {user['currency']}*
📦 Stock: *{stock_count}* accounts
💵 Price: *{currency_symbol} {reseller_price:.0f}* each

How many accounts do you want?
"""
    
    keyboard = [
        [
            InlineKeyboardButton(f"1️⃣ | {currency_symbol} {reseller_price:.0f}", callback_data="reseller_buy_1"),
            InlineKeyboardButton(f"2️⃣ | {currency_symbol} {reseller_price*2:.0f}", callback_data="reseller_buy_2"),
        ],
        [
            InlineKeyboardButton(f"3️⃣ | {currency_symbol} {reseller_price*3:.0f}", callback_data="reseller_buy_3"),
            InlineKeyboardButton(f"5️⃣ | {currency_symbol} {reseller_price*5:.0f}", callback_data="reseller_buy_5"),
        ],
        [
            InlineKeyboardButton(f"🔟 | {currency_symbol} {reseller_price*10:.0f}", callback_data="reseller_buy_10"),
        ],
        [
            InlineKeyboardButton("✏️ Custom Amount", callback_data="reseller_buy_custom"),
        ]
    ]
    
    text += f"""
━━━━━━━━━━━━━━━━━━━━
📋 *Reseller Terms:*
Wholesale accounts have AI Credits (Min 18k - Max 20000k).
🛡️ *18 Hours Warranty* - If account is invalid or damaged, we will refund your balance.
━━━━━━━━━━━━━━━━━━━━
"""
    
    await update.message.reply_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')


async def process_reseller_custom_amount(update, telegram_id, text, context):
    """Process custom amount input for reseller purchases"""
    context.user_data['reseller_custom_amount'] = False
    
    try:
        amount = int(text.strip())
        
        if amount <= 0:
            await update.message.reply_text(
                "❌ Please enter a valid positive number.",
                reply_markup=get_main_keyboard()
            )
            return
        
        if amount > 100:
            await update.message.reply_text(
                "❌ Maximum 100 accounts per order.\n\n_Contact admin for bulk orders._",
                reply_markup=get_main_keyboard(),
                parse_mode='Markdown'
            )
            return
        
        # Check if user is reseller
        user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
        if not user or not user.get('is_reseller', False):
            await update.message.reply_text(
                "❌ You must be an approved reseller to use this feature.",
                reply_markup=get_main_keyboard()
            )
            return
        
        # Check stock availability
        available_stock = await db.stock.count_documents({"sold": {"$ne": True}})
        if available_stock < amount:
            await update.message.reply_text(
                f"❌ Not enough stock!\n\nAvailable: {available_stock} accounts\nRequested: {amount} accounts",
                reply_markup=get_main_keyboard()
            )
            return
        
        # Get settings and calculate price
        settings = await get_settings()
        reseller_price_bdt = settings.get('reseller_price', 150)
        
        if user['currency'] == 'USD':
            rate = settings.get('exchange_rate', 120)
            reseller_price = reseller_price_bdt / rate
            currency_symbol = "$"
        else:
            reseller_price = reseller_price_bdt
            currency_symbol = "৳"
        
        total_price = reseller_price * amount
        
        # Check balance
        if user['balance'] < total_price:
            await update.message.reply_text(
                f"""
❌ *Insufficient Balance*

━━━━━━━━━━━━━━━━━━━━
📦 Accounts: *{amount}*
💰 Total: *{currency_symbol} {total_price:,.0f}*
💵 Balance: *{user['balance']:.2f} {user['currency']}*
💸 Need: *{currency_symbol} {total_price - user['balance']:,.0f}* more
━━━━━━━━━━━━━━━━━━━━

Use 💰 Deposit to add funds.
""",
                reply_markup=get_main_keyboard(),
                parse_mode='Markdown'
            )
            return
        
        # Show confirmation
        keyboard = [
            [InlineKeyboardButton(f"✅ Confirm - {currency_symbol} {total_price:,.0f}", callback_data=f"confirm_reseller_buy_{amount}")],
            [InlineKeyboardButton("❌ Cancel", callback_data="cancel_purchase")]
        ]
        
        await update.message.reply_text(
            f"""
🏪 *RESELLER ORDER*

━━━━━━━━━━━━━━━━━━━━
📦 *Quantity:* {amount} accounts
💰 *Price:* {currency_symbol} {reseller_price:.0f} each
━━━━━━━━━━━━━━━━━━━━
💵 *Total:* {currency_symbol} *{total_price:,.0f}*
━━━━━━━━━━━━━━━━━━━━

⚠️ Confirm your purchase?
""",
            reply_markup=InlineKeyboardMarkup(keyboard),
            parse_mode='Markdown'
        )
        
    except ValueError:
        await update.message.reply_text(
            "❌ Invalid number. Please enter a valid amount (e.g., 15, 20, 50).",
            reply_markup=get_main_keyboard()
        )


async def start_reseller_application(query, telegram_id, context):
    """Start the reseller application process"""
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        await query.message.reply_text("Please /start first!", reply_markup=get_main_keyboard())
        return
    
    # Check if already a reseller
    if user.get('is_reseller', False):
        await query.message.reply_text("✅ You're already an approved reseller!", reply_markup=get_main_keyboard())
        return
    
    # Check if already has pending application
    existing = await db.reseller_applications.find_one({
        "user_telegram_id": telegram_id,
        "status": "pending"
    })
    if existing:
        await query.message.reply_text(
            """
⏳ *Application Pending*

━━━━━━━━━━━━━━━━━━━━
Your reseller application is already under review.

We will notify you once it's approved!
━━━━━━━━━━━━━━━━━━━━
""",
            reply_markup=get_main_keyboard(),
            parse_mode='Markdown'
        )
        return
    
    # Set state to await platform link
    context.user_data['reseller_application'] = True
    
    await query.message.reply_text(
        """
📝 *Reseller Application*

━━━━━━━━━━━━━━━━━━━━
Great! Let's get started with your application.

📌 *Please send your platform link Where You Sell Product:*
_(Facebook Page, Telegram Channel, Website, etc.)_

Example:
• https://facebook.com/yourpage
• https://t.me/yourchannel
• https://yourwebsite.com

━━━━━━━━━━━━━━━━━━━━
📩 Send your link where you selling products now...
""",
        parse_mode='Markdown'
    )


async def process_reseller_application(update, telegram_id, platform_link, context):
    """Process the submitted reseller application"""
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        await update.message.reply_text("Please /start first!", reply_markup=get_main_keyboard())
        return
    
    # Create application record
    application = {
        "id": generate_id(),
        "user_telegram_id": telegram_id,
        "username": user.get('username', 'N/A'),
        "platform_link": platform_link,
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.reseller_applications.insert_one(application)
    
    # Clear the state
    context.user_data.pop('reseller_application', None)
    
    # Send confirmation to user
    await update.message.reply_text(
        """
✅ *Application Submitted!*

━━━━━━━━━━━━━━━━━━━━
Thank you for applying to become a reseller! 🎉

Your application has been submitted for review.
We will notify you once it's approved or if we need more information.

📋 *What happens next?*
• Admin will review your platform
• You'll receive a notification with the result
• If approved, you'll get instant access to reseller pricing!

━━━━━━━━━━━━━━━━━━━━
⏳ Please wait for admin approval.
""",
        reply_markup=get_main_keyboard(),
        parse_mode='Markdown'
    )
    
    # Send notification to admin
    admin_keyboard = [
        [
            InlineKeyboardButton("✅ Approve", callback_data=f"reseller_approve_{telegram_id}"),
            InlineKeyboardButton("❌ Reject", callback_data=f"reseller_reject_{telegram_id}")
        ]
    ]
    
    # Escape underscores in username for Markdown
    username_safe = (user.get('username') or 'N/A').replace('_', '\\_')
    
    admin_message = f"""
🆕 *New Reseller Application!*

━━━━━━━━━━━━━━━━━━━━
👤 *Applicant:* @{username_safe}
🆔 *Telegram ID:* `{telegram_id}`
💰 *Current Balance:* {user.get('balance', 0):.2f} {user.get('currency', 'BDT')}
🛒 *Total Purchases:* {user.get('total_purchases', 0)}

━━━━━━━━━━━━━━━━━━━━
🔗 *Platform Link:*
{platform_link}

━━━━━━━━━━━━━━━━━━━━
📅 *Applied:* {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}

━━━━━━━━━━━━━━━━━━━━
"""
    
    try:
        await bot.send_message(
            chat_id=int(ADMIN_TELEGRAM_ID),
            text=admin_message,
            reply_markup=InlineKeyboardMarkup(admin_keyboard),
            parse_mode='Markdown'
        )
    except Exception as e:
        logger.error(f"Failed to send reseller application to admin: {e}")


async def handle_reseller_approval(query, data, approved: bool, context=None, rejection_reason=None):
    """Handle admin approval/rejection of reseller application"""
    # Extract user telegram ID from callback data
    parts = data.split("_")
    applicant_telegram_id = parts[2]
    
    # Get the application
    application = await db.reseller_applications.find_one({
        "user_telegram_id": applicant_telegram_id,
        "status": "pending"
    })
    
    if not application:
        if query:
            await query.message.edit_text(
                "❌ Application not found or already processed.",
                reply_markup=None
            )
        return
    
    if approved:
        # Update application status
        await db.reseller_applications.update_one(
            {"user_telegram_id": applicant_telegram_id, "status": "pending"},
            {"$set": {"status": "approved", "approved_at": datetime.now(timezone.utc).isoformat()}}
        )
        
        # Update user to reseller
        await db.users.update_one(
            {"telegram_id": applicant_telegram_id},
            {"$set": {"is_reseller": True}}
        )
        
        # Escape underscores in username for Markdown
        app_username_safe = (application.get('username') or 'N/A').replace('_', '\\_')
        
        # Notify admin
        if query:
            await query.message.edit_text(
                f"""
✅ *Reseller Approved!*

━━━━━━━━━━━━━━━━━━━━
👤 *User:* @{app_username_safe}
🆔 *ID:* `{applicant_telegram_id}`

🔗 *Platform:* {application.get('platform_link', 'N/A')}

✅ Status: APPROVED
━━━━━━━━━━━━━━━━━━━━
""",
                parse_mode='Markdown',
                reply_markup=None
            )
        
        # Notify applicant
        try:
            await bot.send_message(
                chat_id=int(applicant_telegram_id),
                text="""
🎉 *Congratulations!*

━━━━━━━━━━━━━━━━━━━━
✅ Your reseller application has been *APPROVED*!

You now have access to:
💰 Wholesale pricing
📦 Bulk purchases
🎯 Priority support

━━━━━━━━━━━━━━━━━━━━
🏪 Click "Reseller Panel" to start buying!

Welcome to the team! 🚀
""",
                parse_mode='Markdown'
            )
        except Exception as e:
            logger.error(f"Failed to notify approved reseller: {e}")
    else:
        # Update application status to rejected with reason
        update_data = {"status": "rejected", "rejected_at": datetime.now(timezone.utc).isoformat()}
        if rejection_reason:
            update_data["rejection_reason"] = rejection_reason
        
        await db.reseller_applications.update_one(
            {"user_telegram_id": applicant_telegram_id, "status": "pending"},
            {"$set": update_data}
        )
        
        # Escape underscores in username for Markdown
        app_username_safe = (application.get('username') or 'N/A').replace('_', '\\_')
        
        # Build rejection message for applicant
        rejection_msg = """
📋 *Application Update*

━━━━━━━━━━━━━━━━━━━━
Unfortunately, your reseller application was not approved at this time.
"""
        if rejection_reason:
            rejection_msg += f"""
📝 *Reason:*
_{rejection_reason}_

━━━━━━━━━━━━━━━━━━━━
"""
        rejection_msg += """
💡 You can apply again in the future with an updated platform or more activity.

Thank you for your interest! 🙏
"""
        
        # Notify applicant
        try:
            await bot.send_message(
                chat_id=int(applicant_telegram_id),
                text=rejection_msg,
                parse_mode='Markdown'
            )
        except Exception as e:
            logger.error(f"Failed to notify rejected reseller: {e}")
        
        return {"applicant_id": applicant_telegram_id, "username": app_username_safe, "platform": application.get('platform_link', 'N/A'), "reason": rejection_reason}


async def show_reseller_confirmation(query, telegram_id, data, context):
    """Show confirmation with T&C before reseller bulk purchase"""
    quantity = int(data.split("_")[2])
    
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user or not user.get('is_reseller', False):
        await query.message.reply_text("❌ Access denied!", reply_markup=get_main_keyboard())
        return
    
    settings = await get_settings()
    reseller_price_bdt = settings.get('reseller_price_per_account', 150)
    
    # Calculate total price
    total_price_bdt = reseller_price_bdt * quantity
    
    if user['currency'] == 'USD':
        total_price = total_price_bdt / settings.get('exchange_rate', 120)
        currency_symbol = "$"
    else:
        total_price = total_price_bdt
        currency_symbol = "Tk"
    
    # Check balance
    if user['balance'] < total_price:
        await query.message.reply_text(
            f"""
❌ *Insufficient Balance*

Required: *{currency_symbol} {total_price:.2f}*
Your Balance: *{user['balance']:.2f} {user['currency']}*

Please deposit more funds to continue.
""",
            reply_markup=get_main_keyboard(),
            parse_mode='Markdown'
        )
        return
    
    # Check available stock
    available_stock = await db.stock.count_documents({"sold": False})
    if available_stock < quantity:
        await query.message.reply_text(
            f"❌ Not enough stock! Only {available_stock} accounts available.",
            reply_markup=get_main_keyboard()
        )
        return
    
    # Get terms from settings
    terms = settings.get('terms_messages', {}).get('reseller', 
        "Wholesale accounts have AI Credits (Min 18k - Max 20000k).\nIf account is invalid or damaged within 18 hours, we will refund your balance.")
    
    confirmation_text = f"""
🛒 *Confirm Reseller Purchase*

━━━━━━━━━━━━━━━━━━━━
📦 Quantity: *{quantity} accounts*
💵 Price per Account: *{currency_symbol} {reseller_price_bdt if user['currency'] == 'BDT' else reseller_price_bdt / settings.get('exchange_rate', 120):.0f}*
💰 Total Price: *{currency_symbol} {total_price:.2f}*
💵 Your Balance: *{user['balance']:.2f} {user['currency']}*
━━━━━━━━━━━━━━━━━━━━

📋 *Terms & Conditions:*
{terms}

━━━━━━━━━━━━━━━━━━━━
⚠️ By confirming, you agree to the terms above.
"""
    
    keyboard = [
        [
            InlineKeyboardButton("✅ Confirm Purchase", callback_data=f"confirm_{data}"),
            InlineKeyboardButton("❌ Cancel", callback_data="cancel_purchase")
        ]
    ]
    
    await query.message.reply_text(confirmation_text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def process_reseller_buy(query, telegram_id, data, context):
    """Process reseller bulk purchase with cookie validation - one by one with delays"""
    quantity = int(data.split("_")[2])
    
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user or not user.get('is_reseller', False):
        await query.message.reply_text("❌ Access denied!", reply_markup=get_main_keyboard())
        return
    
    # Get settings
    settings = await get_settings()
    reseller_price_bdt = settings.get('reseller_price_per_account', 150)
    admin_id = os.environ.get('ADMIN_TELEGRAM_ID', '1517013110')
    
    # Calculate total price
    total_price_bdt = reseller_price_bdt * quantity
    
    if user['currency'] == 'USD':
        total_price = total_price_bdt / settings.get('exchange_rate', 120)
        currency_symbol = "$"
    else:
        total_price = total_price_bdt
        currency_symbol = "৳"
    
    # Check balance
    if user['balance'] < total_price:
        await query.message.reply_text(
            f"""
❌ *Insufficient Balance*

Required: *{total_price:.2f} {user['currency']}*
Your Balance: *{user['balance']:.2f} {user['currency']}*

Please deposit more funds to continue.
""",
            reply_markup=get_main_keyboard(),
            parse_mode='Markdown'
        )
        return
    
    # Check available stock - only accounts with credits >= 18k for resellers
    # Credits < 18k go to download cookies section
    # Fetch ALL available stock - keep checking until we find enough valid accounts
    # Exclude payment failed/unpaid accounts
    available_stock = await db.stock.find({
        "sold": False,
        "credits": {"$gte": 18000},  # Only 18k+ credits for resellers
        "status": {"$nin": ["payment_failed", "unpaid", "cancelled", "suspended", "inactive"]}
    }, {"_id": 0}).to_list(None)  # No limit - check all stock
    
    if len(available_stock) == 0:
        await query.message.reply_text(
            "❌ No stock available for resellers at the moment.",
            reply_markup=get_main_keyboard()
        )
        return
    
    # Validate accounts ONE BY ONE with delays
    import asyncio
    
    progress_msg = await query.message.reply_text(
        f"🔄 *Checking accounts one by one...*\n\n"
        f"✅ Valid: 0\n"
        f"❌ Invalid: 0\n"
        f"📊 Stock to check: {len(available_stock)}\n\n"
        f"_Please wait, checking until we find {quantity} valid account(s)..._",
        parse_mode='Markdown'
    )
    
    valid_items = []
    invalid_items = []
    checked_count = 0
    
    for item in available_stock:
        if len(valid_items) >= quantity:
            break
        
        checked_count += 1
        
        # Yield to event loop - allow bot to respond to other users
        await asyncio.sleep(0.1)
        
        # Update progress for each check
        try:
            await progress_msg.edit_text(
                f"🔄 *Checking account {checked_count}...*\n\n"
                f"✅ Valid: {len(valid_items)}\n"
                f"❌ Invalid: {len(invalid_items)}\n"
                f"📊 Progress: {checked_count}/{min(len(available_stock), quantity + len(invalid_items) + 5)}\n\n"
                f"_Checking: {item.get('email', 'Unknown')[:30]}..._",
                parse_mode='Markdown'
            )
        except:
            pass
        
        # Validate this cookie - check twice for accuracy
        file_content = base64.b64decode(item['file_content'])
        cookie_text = file_content.decode('utf-8', errors='replace')
        
        validation = await validate_cookie_for_purchase(cookie_text, retry_count=2)
        
        if validation['valid']:
            # Check if credits from validation are less than 18k - move to download section
            actual_credits = validation.get('credits', item.get('credits', 0))
            if actual_credits < 18000:
                # Move to download cookies section (update stock type)
                await db.stock.update_one(
                    {"id": item['id']},
                    {"$set": {
                        "credits": actual_credits,
                        "stock_type": "download_cookie",
                        "moved_at": datetime.now(timezone.utc).isoformat(),
                        "moved_reason": "credits_below_18k"
                    }}
                )
                # Forward to admin
                try:
                    await context.bot.send_message(
                        chat_id=admin_id,
                        text=f"📥 *Account Moved to Download Cookies*\n\n"
                             f"📧 Email: `{item.get('email', 'N/A')}`\n"
                             f"💎 Credits: *{format_credits(actual_credits)}* (below 18k)\n"
                             f"🎯 Plan: {item.get('plan', 'N/A')}\n\n"
                             f"_Moved from reseller stock to download cookies._",
                        parse_mode='Markdown'
                    )
                except:
                    pass
                continue
            
            valid_items.append({**item, 'validation': validation})
        else:
            invalid_items.append({**item, 'error': validation.get('error', 'Unknown')})
            
            # Forward invalid account to admin for manual check (don't mark as sold)
            try:
                # Send file to admin
                import io
                file_buffer = io.BytesIO(file_content)
                file_buffer.name = item.get('filename', f"{item.get('email', 'account')}.txt")
                
                await context.bot.send_document(
                    chat_id=admin_id,
                    document=file_buffer,
                    caption=f"⚠️ *Invalid Account Detected (Reseller Check)*\n\n"
                            f"━━━━━━━━━━━━━━━━━━━━\n"
                            f"📧 Email: `{item.get('email', 'N/A')}`\n"
                            f"🎯 Plan: *{item.get('plan', 'N/A')}*\n"
                            f"💎 Credits: *{format_credits(item.get('credits', 0))}*\n"
                            f"━━━━━━━━━━━━━━━━━━━━\n"
                            f"❌ Error: _{validation.get('error', 'Unknown')}_\n\n"
                            f"_Please check manually and re-add if valid._\n"
                            f"Stock ID: `{item.get('id')}`",
                    parse_mode='Markdown'
                )
            except Exception as e:
                logger.error(f"Failed to forward invalid account to admin: {e}")
            
            # Mark as needs_review instead of removing completely
            await db.stock.update_one(
                {"id": item['id']},
                {"$set": {
                    "needs_review": True,
                    "review_reason": validation.get('error', 'Unknown'),
                    "review_date": datetime.now(timezone.utc).isoformat()
                }}
            )
        
        # Add 2-3 second delay between checks to avoid rate limiting
        await asyncio.sleep(2.5)
    
    # Delete progress message
    try:
        await progress_msg.delete()
    except:
        pass
    
    # Check if we found enough valid items
    if len(valid_items) < quantity:
        if len(valid_items) == 0:
            await query.message.reply_text(
                f"""
❌ *No Valid Accounts Found!*

━━━━━━━━━━━━━━━━━━━━
📦 Requested: *{quantity}* accounts
✅ Valid found: *0* accounts
❌ Invalid: *{len(invalid_items)}* accounts
━━━━━━━━━━━━━━━━━━━━

Invalid accounts have been forwarded to admin for manual review.
Please try again later or contact support.
""",
                reply_markup=get_main_keyboard(),
                parse_mode='Markdown'
            )
            return
        
        # Ask user if they want to buy available valid accounts
        available_count = len(valid_items)
        available_price = (reseller_price_bdt if user['currency'] == 'BDT' else reseller_price_bdt / settings.get('exchange_rate', 120)) * available_count
        
        # Store valid items in context for later use
        context.user_data['pending_reseller_items'] = valid_items
        context.user_data['pending_reseller_price'] = available_price
        
        keyboard = InlineKeyboardMarkup([
            [
                InlineKeyboardButton(f"✅ Yes, Buy {available_count} ({currency_symbol}{available_price:.0f})", callback_data=f"reseller_accept_{available_count}"),
                InlineKeyboardButton("❌ No, Cancel", callback_data="reseller_cancel_partial")
            ]
        ])
        
        await query.message.reply_text(
            f"""
⚠️ *Only {available_count} Valid Accounts Available*

━━━━━━━━━━━━━━━━━━━━
📦 Requested: *{quantity}* accounts
✅ Valid found: *{available_count}* accounts
❌ Invalid: *{len(invalid_items)}* accounts
━━━━━━━━━━━━━━━━━━━━

💰 Price for {available_count} accounts: *{currency_symbol} {available_price:.0f}*

Would you like to buy {available_count} accounts?
""",
            reply_markup=keyboard,
            parse_mode='Markdown'
        )
        return
    
    # We have enough valid items - proceed with purchase
    await complete_reseller_purchase(query, telegram_id, valid_items[:quantity], user, settings, context)


async def complete_reseller_purchase(query, telegram_id, valid_items, user, settings, context):
    """Complete the reseller purchase after validation"""
    reseller_price_bdt = settings.get('reseller_price_per_account', 150)
    
    actual_price = (reseller_price_bdt if user['currency'] == 'BDT' else reseller_price_bdt / settings.get('exchange_rate', 120)) * len(valid_items)
    per_item_price = reseller_price_bdt if user['currency'] == 'BDT' else reseller_price_bdt / settings.get('exchange_rate', 120)
    
    # Deduct balance
    await db.users.update_one(
        {"telegram_id": telegram_id},
        {"$inc": {"balance": -actual_price, "total_purchases": len(valid_items)}}
    )
    
    # Mark valid items as sold and record purchases
    purchased_items = []
    for item in valid_items:
        await db.stock.update_one(
            {"id": item['id']},
            {
                "$set": {
                    "sold": True,
                    "sold_to": telegram_id,
                    "sold_at": datetime.now(timezone.utc).isoformat(),
                    "sold_via": "reseller",
                    "price_at_sale": per_item_price
                }
            }
        )
        purchased_items.append(item)
        
        # Record purchase
        await db.purchases.insert_one({
            "id": generate_id(),
            "user_telegram_id": telegram_id,
            "stock_id": item['id'],
            "email": item.get('email'),
            "product_name": "Freepik Premium",
            "plan": item.get('plan', 'Premium'),
            "credits": item.get('credits', 0),
            "price": per_item_price,
            "currency": user['currency'],
            "purchase_type": "reseller",
            "created_at": datetime.now(timezone.utc).isoformat()
        })
    
    # Get terms for reseller from settings
    terms = settings.get('terms_messages', {}).get('reseller', 
        "Wholesale accounts have AI Credits (Min 18k - Max 20000k).\nIf account is invalid or damaged within 18 hours, we will refund your balance.")
    
    # Send summary message
    updated_user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    summary_text = f"""
✅ *Purchase Successful!*

━━━━━━━━━━━━━━━━━━━━
🛍️ *Order Summary*
━━━━━━━━━━━━━━━━━━━━

📦 Accounts Purchased: *{len(valid_items)}*
💰 Total Paid: *{actual_price:.2f} {user['currency']}*
💵 New Balance: *{updated_user['balance']:.2f} {user['currency']}*

━━━━━━━━━━━━━━━━━━━━
📋 *Terms & Conditions:*
━━━━━━━━━━━━━━━━━━━━

{terms}

━━━━━━━━━━━━━━━━━━━━

Your cookie files are being sent...

Thank you! 🙏
Support: @OGM010
"""
    
    await query.message.reply_text(summary_text, reply_markup=get_main_keyboard(), parse_mode='Markdown')
    
    # Send files with validation data from earlier
    import io
    for item in purchased_items:
        try:
            file_content = base64.b64decode(item['file_content'])
            file_buffer = io.BytesIO(file_content)
            file_buffer.name = item.get('filename', f"{item.get('email', 'account')}.txt")
            
            # Use stored validation data
            validation = item.get('validation', {})
            if validation:
                capture_caption = format_capture_message(validation, item)
            else:
                # Build team info if available
                account_type = item.get('account_type', 'Individual')
                team_info = ""
                if account_type == 'Team Owner':
                    team_info = f"👥 Account: *Team Owner*\n🏢 Team: *{item.get('team_name', 'N/A')}*\n"
                elif account_type == 'Team Member':
                    team_info = f"👥 Account: *Team Member*\n"
                else:
                    team_info = f"👤 Account: *Individual*\n"
                
                capture_caption = f"""
✅ *Account Delivered*

📧 Email: `{item.get('email', 'N/A')}`
🎯 Plan: *{item.get('plan', 'N/A')}*
💎 Credits: *{format_credits(item.get('credits', 0))}*
{team_info}"""
            
            await context.bot.send_document(
                chat_id=query.message.chat_id,
                document=file_buffer,
                caption=capture_caption,
                parse_mode='Markdown'
            )
            await asyncio.sleep(0.3)
        except Exception as e:
            logger.error(f"Failed to send reseller account: {e}")


async def handle_reseller_accept_partial(query, telegram_id, context):
    """Handle user accepting to buy partial (available) accounts"""
    valid_items = context.user_data.get('pending_reseller_items', [])
    available_price = context.user_data.get('pending_reseller_price', 0)
    
    if not valid_items:
        await query.message.reply_text(
            "❌ Session expired. Please try again.",
            reply_markup=get_main_keyboard()
        )
        return
    
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        return
    
    settings = await get_settings()
    
    # Check balance again
    if user['balance'] < available_price:
        await query.message.reply_text(
            f"❌ Insufficient balance. Required: {available_price:.2f} {user['currency']}",
            reply_markup=get_main_keyboard()
        )
        return
    
    # Clear pending data
    context.user_data.pop('pending_reseller_items', None)
    context.user_data.pop('pending_reseller_price', None)
    
    # Complete the purchase
    await complete_reseller_purchase(query, telegram_id, valid_items, user, settings, context)


async def show_buy_confirmation(query, telegram_id, data, context):
    """Show confirmation with T&C before Custom AI Credit purchase"""
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        return
    
    settings = await get_settings()
    
    # Check if user is reseller for discount
    is_reseller = user.get('is_reseller', False)
    discount_percent = settings.get('reseller_discount_percent', 10) if is_reseller else 0
    
    if "product_" in data:
        # Random account purchase
        stock_item = await db.stock.find_one({"sold": False}, {"_id": 0})
        if not stock_item:
            await query.message.reply_text("❌ No stock available!", reply_markup=get_main_keyboard())
            return
    elif "credit_" in data:
        # Specific credit purchase
        item_id = data.split("credit_")[1]
        logger.info(f"Looking for stock with ID: {item_id}")
        stock_item = await db.stock.find_one({"id": item_id, "sold": False}, {"_id": 0})
        logger.info(f"Stock item found: {stock_item is not None}")
        if not stock_item:
            # Check if it exists but is sold
            sold_item = await db.stock.find_one({"id": item_id}, {"_id": 0, "file_content": 0})
            if sold_item:
                logger.info(f"Item exists but sold: {sold_item.get('sold')}, sold_to: {sold_item.get('sold_to')}")
            else:
                logger.info(f"Item ID {item_id} not found in database at all")
            await query.message.reply_text("❌ This account is no longer available!", reply_markup=get_main_keyboard())
            return
    else:
        return
    
    product = await db.products.find_one({"id": stock_item.get('product_id')}, {"_id": 0})
    if not product:
        product = {"price_per_100k_premium": 300, "price_per_100k_premium_plus": 350}
    
    price_bdt = get_item_price(stock_item, product)
    original_price_bdt = price_bdt
    
    # Apply reseller discount
    if is_reseller and discount_percent > 0:
        price_bdt = price_bdt * (1 - discount_percent / 100)
    
    if user['currency'] == 'USD':
        price = price_bdt / settings.get('exchange_rate', 120)
        original_price = original_price_bdt / settings.get('exchange_rate', 120)
        currency_symbol = "$"
    else:
        price = price_bdt
        original_price = original_price_bdt
        currency_symbol = "Tk"
    
    # Check balance
    if user['balance'] < price:
        await query.message.reply_text(
            f"""
❌ *Insufficient Balance*

💰 Price: *{currency_symbol} {price:.2f}*
💵 Your Balance: *{user['balance']:.2f} {user['currency']}*

Use 💰 Deposit to add funds.
""",
            reply_markup=get_main_keyboard(),
            parse_mode='Markdown'
        )
        return
    
    # Get terms from settings
    terms = settings.get('terms_messages', {}).get('ai_credit', 
        "All accounts have 24 hours replacement warranty.\nIf your account gets invalid within 24 hours after purchase, we will refund your balance.")
    
    # Build price display with discount
    if is_reseller and discount_percent > 0:
        price_text = f"~{currency_symbol} {original_price:.2f}~ → *{currency_symbol} {price:.2f}*"
        discount_text = f"\n🏷️ *Reseller Discount: {discount_percent:.0f}% OFF*"
    else:
        price_text = f"*{currency_symbol} {price:.2f}*"
        discount_text = ""
    
    confirmation_text = f"""
🛒 *Confirm Purchase*

━━━━━━━━━━━━━━━━━━━━
📧 Account: `{stock_item['email']}`
💎 Credits: *{format_credits(stock_item['credits'])}*
📋 Plan: *{stock_item['plan']}*
💰 Price: {price_text}{discount_text}
💵 Your Balance: *{user['balance']:.2f} {user['currency']}*
━━━━━━━━━━━━━━━━━━━━

📋 *Terms & Conditions:*
{terms}

━━━━━━━━━━━━━━━━━━━━
⚠️ By confirming, you agree to the terms above.
"""
    
    # Store the actual price to charge (with discount applied)
    context.user_data['purchase_price'] = price
    context.user_data['purchase_price_bdt'] = price_bdt
    
    keyboard = [
        [
            InlineKeyboardButton("✅ Confirm Purchase", callback_data=f"confirm_{data}"),
            InlineKeyboardButton("❌ Cancel", callback_data="cancel_purchase")
        ]
    ]
    
    await query.message.reply_text(confirmation_text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def process_buy(query, telegram_id, data, context):
    """Process purchase"""
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        return
    
    settings = await get_settings()
    
    # Check if user is reseller for discount
    is_reseller = user.get('is_reseller', False)
    discount_percent = settings.get('reseller_discount_percent', 10) if is_reseller else 0
    
    if "product_" in data:
        # Random account purchase
        stock_item = await db.stock.find_one({"sold": False}, {"_id": 0})
        if not stock_item:
            await query.message.reply_text("❌ No stock available!", reply_markup=get_main_keyboard())
            return
            
        product = await db.products.find_one({"id": stock_item.get('product_id')}, {"_id": 0})
        if not product:
            product = {"price_per_100k_premium": 300, "price_per_100k_premium_plus": 350}
        
        price = get_item_price(stock_item, product)
        
    elif "credit_" in data:
        # Specific credit purchase
        item_id = data.split("credit_")[1]
        stock_item = await db.stock.find_one({"id": item_id, "sold": False}, {"_id": 0})
        if not stock_item:
            await query.message.reply_text("❌ This account is no longer available!", reply_markup=get_main_keyboard())
            return
            
        product = await db.products.find_one({"id": stock_item.get('product_id')}, {"_id": 0})
        if not product:
            product = {"price_per_100k_premium": 300, "price_per_100k_premium_plus": 350}
        
        price = get_item_price(stock_item, product)
    else:
        return
    
    # Apply reseller discount
    if is_reseller and discount_percent > 0:
        price = price * (1 - discount_percent / 100)
    
    # Convert price for user's currency
    if user['currency'] == 'USD':
        price = price / settings.get('exchange_rate', 120)
    
    if user['balance'] < price:
        await query.message.reply_text(
            f"""
❌ *Insufficient Balance*

Price: *{price:.2f} {user['currency']}*
Your Balance: *{user['balance']:.2f} {user['currency']}*

Use 💰 Deposit to add funds.
""",
            reply_markup=get_main_keyboard(),
            parse_mode='Markdown'
        )
        return
    
    # Validate cookie before processing purchase
    await query.message.reply_text("🔄 *Validating account...*", parse_mode='Markdown')
    
    file_content = base64.b64decode(stock_item['file_content'])
    cookie_text = file_content.decode('utf-8', errors='replace')
    
    validation = await validate_cookie_for_purchase(cookie_text)
    
    if not validation['valid']:
        # Cookie is invalid - mark as sold (to remove from stock) but don't charge user
        await db.stock.update_one(
            {"id": stock_item['id']},
            {
                "$set": {
                    "sold": True,
                    "sold_to": "INVALID_REMOVED",
                    "sold_at": datetime.now(timezone.utc).isoformat(),
                    "invalid_reason": validation['error']
                }
            }
        )
        
        # Show refund message to user
        await query.message.reply_text(
            f"""
❌ *Account Invalid*

━━━━━━━━━━━━━━━━━━━━
The account we tried to deliver was invalid.

💰 *Your balance has NOT been deducted.*
Balance: *{user['balance']:.2f} {user['currency']}*

Please try purchasing again.
━━━━━━━━━━━━━━━━━━━━

_Reason: {validation['error']}_
""",
            reply_markup=get_main_keyboard(),
            parse_mode='Markdown'
        )
        
        # Notify admin about invalid stock
        try:
            admin_id = os.environ.get('ADMIN_TELEGRAM_ID', '1517013110')
            await context.bot.send_message(
                chat_id=admin_id,
                text=f"⚠️ *Invalid Stock Detected*\n\n"
                     f"Stock ID: `{stock_item['id']}`\n"
                     f"Email: `{stock_item['email']}`\n"
                     f"Plan: {stock_item['plan']}\n"
                     f"Reason: {validation['error']}\n\n"
                     f"_Stock has been removed from inventory._",
                parse_mode='Markdown'
            )
        except:
            pass
        
        return
    
    # Cookie is valid - process purchase
    await db.users.update_one(
        {"telegram_id": telegram_id},
        {"$inc": {"balance": -price, "total_purchases": 1}}
    )
    
    await db.stock.update_one(
        {"id": stock_item['id']},
        {
            "$set": {
                "sold": True,
                "sold_to": telegram_id,
                "sold_at": datetime.now(timezone.utc).isoformat(),
                "sold_via": "custom_credit",
                "price_at_sale": price
            }
        }
    )
    
    # Record purchase
    await db.purchases.insert_one({
        "id": generate_id(),
        "user_telegram_id": telegram_id,
        "stock_id": stock_item['id'],
        "email": stock_item.get('email'),
        "product_name": "Freepik Premium",
        "plan": stock_item['plan'],
        "credits": stock_item['credits'],
        "price": price,
        "currency": user['currency'],
        "purchase_type": "random" if "product_" in data else "custom_credit",
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    
    # Get terms for AI Credit from settings
    settings = await get_settings()
    terms = settings.get('terms_messages', {}).get('ai_credit', 
        "All accounts have 24 hours replacement warranty.\nIf your account gets invalid within 24 hours after purchase, we will refund your balance.")
    
    success_msg = f"""
✅ *Purchase Successful!*

━━━━━━━━━━━━━━━━━━━━
📧 Account: `{stock_item['email']}`
💎 Credits: *{format_credits(stock_item['credits'])}*
📋 Plan: *{stock_item['plan']}*
💰 Price: *{price:.2f} {user['currency']}*
━━━━━━━━━━━━━━━━━━━━

📋 *Terms & Conditions:*
{terms}

Thank you! 🙏
Support: @OGM010
"""
    
    await query.message.reply_text(success_msg, reply_markup=get_main_keyboard(), parse_mode='Markdown')
    
    # Send file with full capture details
    import io
    file_buffer = io.BytesIO(file_content)
    file_buffer.name = stock_item['filename']
    
    # Use validation result for capture message
    capture_caption = format_capture_message(validation, stock_item)
    
    await context.bot.send_document(
        chat_id=query.message.chat_id,
        document=file_buffer,
        caption=capture_caption
    )
    
    # Notify admin about purchase
    await notify_admin_purchase(
        user=user,
        purchase_type="AI Credit",
        items_count=1,
        total_price=price,
        credits=validation.get('credits', stock_item['credits'])
    )


async def notify_admin_purchase(user, purchase_type, items_count, total_price, credits=0):
    """Send notification to admin about new purchase"""
    try:
        username_safe = (user.get('username') or 'N/A').replace('_', '\\_')
        
        notification = f"""
🛒 *NEW PURCHASE!*

━━━━━━━━━━━━━━━━━━━━
👤 *Buyer:* @{username_safe}
🆔 *ID:* `{user['telegram_id']}`
━━━━━━━━━━━━━━━━━━━━
📦 *Type:* {purchase_type}
🔢 *Quantity:* {items_count}
💎 *Credits:* {credits:,}
💰 *Amount:* {total_price:.2f} {user['currency']}
━━━━━━━━━━━━━━━━━━━━
🕐 *Time:* {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}
"""
        
        await bot.send_message(
            chat_id=int(ADMIN_TELEGRAM_ID),
            text=notification,
            parse_mode='Markdown'
        )
    except Exception as e:
        logger.error(f"Failed to notify admin about purchase: {e}")

async def start_deposit_flow(update, telegram_id, context):
    """Start deposit flow - Step 1: Ask for amount"""
    context.user_data['deposit_step'] = 'amount'
    context.user_data['deposit_data'] = {}
    
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    
    text = f"""
💰 *Deposit Funds*

━━━━━━━━━━━━━━━━━━━━
💵 Current Balance: *{user['balance']:.2f} {user['currency']}*
━━━━━━━━━━━━━━━━━━━━

📝 Enter the amount you want to deposit:

_(Type a number in {user['currency']})_
"""
    await update.message.reply_text(text, parse_mode='Markdown')

async def handle_deposit_text(update, context, text, telegram_id):
    """Handle text input during deposit flow"""
    deposit_step = context.user_data.get('deposit_step')
    
    if deposit_step == 'amount':
        try:
            amount = float(text)
            if amount <= 0:
                raise ValueError()
            
            context.user_data['deposit_data']['amount'] = amount
            
            # Show payment methods
            settings = await get_settings()
            payment_methods = settings.get('payment_methods', [])
            active_methods = [pm for pm in payment_methods if pm.get('active', True)]
            
            keyboard = []
            # Only NOWPayments (crypto) is active going forward.
            if NOWPAYMENTS_API_KEY and NOWPAYMENTS_IPN_SECRET:
                keyboard.append([InlineKeyboardButton(
                    "🪙 Pay with Crypto (Auto)",
                    callback_data="deposit_nowpayments"
                )])

            # Add "Deposit via Agent" option (kept as manual fallback)
            agent_username = settings.get('deposit_agent_username', 'OGM010')
            if agent_username:
                keyboard.append([InlineKeyboardButton(
                    "👤 Deposit via Agent",
                    callback_data="deposit_via_agent"
                )])
            
            user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
            
            await update.message.reply_text(
                f"""
💰 *Amount: {amount:.2f} {user['currency']}*

━━━━━━━━━━━━━━━━━━━━
Select your payment method:
""",
                reply_markup=InlineKeyboardMarkup(keyboard),
                parse_mode='Markdown'
            )
            context.user_data['deposit_step'] = 'method'
            
        except:
            await update.message.reply_text("⚠️ Please enter a valid amount (numbers only):")
            
    elif deposit_step == 'proof':
        # Save transaction ID
        context.user_data['deposit_data']['transaction_id'] = text
        context.user_data['deposit_data']['proof_type'] = 'transaction_id'
        
        # Show confirmation
        await show_deposit_confirmation(update, telegram_id, context)

async def handle_deposit_photo(update, context, telegram_id):
    """Handle screenshot upload during deposit flow"""
    deposit_step = context.user_data.get('deposit_step')
    
    if deposit_step == 'proof':
        # Get the largest photo
        photo = update.message.photo[-1]
        file = await context.bot.get_file(photo.file_id)
        
        # Download and encode as base64
        import io
        photo_bytes = await file.download_as_bytearray()
        screenshot_base64 = base64.b64encode(photo_bytes).decode()
        
        context.user_data['deposit_data']['screenshot'] = screenshot_base64
        context.user_data['deposit_data']['proof_type'] = 'screenshot'
        
        # Show confirmation
        await show_deposit_confirmation(update, telegram_id, context)

async def show_deposit_confirmation(update, telegram_id, context):
    """Show deposit confirmation with all details"""
    deposit_data = context.user_data.get('deposit_data', {})
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    
    proof_type = deposit_data.get('proof_type', 'transaction_id')
    proof_display = ""
    if proof_type == 'screenshot':
        proof_display = "📸 Screenshot attached"
    else:
        proof_display = f"🔢 `{deposit_data.get('transaction_id', 'N/A')}`"
    
    confirm_text = f"""
📋 *Confirm Your Deposit Request*

━━━━━━━━━━━━━━━━━━━━
💰 Amount: *{deposit_data.get('amount', 0):.2f} {user['currency']}*
💳 Method: *{deposit_data.get('method', 'N/A').replace('_', ' ').title()}*
📝 Proof: {proof_display}
━━━━━━━━━━━━━━━━━━━━

⚠️ Please verify all details are correct.
By confirming, your request will be sent for approval.
"""
    
    keyboard = [
        [
            InlineKeyboardButton("✅ Confirm & Submit", callback_data="confirm_deposit"),
            InlineKeyboardButton("❌ Cancel", callback_data="cancel_deposit")
        ]
    ]
    
    if hasattr(update, 'message'):
        await update.message.reply_text(confirm_text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')
    else:
        await update.callback_query.message.reply_text(confirm_text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def handle_deposit_via_agent(query, telegram_id, context):
    """Handle deposit via agent - redirect to agent with pre-filled message"""
    deposit_data = context.user_data.get('deposit_data', {})
    amount = deposit_data.get('amount', 0)
    
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    settings = await get_settings()
    
    agent_username = settings.get('deposit_agent_username', 'OGM010')
    
    # Create the message for the agent
    message_text = f"Hello, I want to deposit {amount:.2f} {user['currency']} on Freepik Store Bot"
    
    # URL encode the message
    import urllib.parse
    encoded_message = urllib.parse.quote(message_text)
    
    # Create Telegram deep link
    agent_link = f"https://t.me/{agent_username}?text={encoded_message}"
    
    text = f"""
👤 *Deposit via Agent*

━━━━━━━━━━━━━━━━━━━━
💰 Amount: *{amount:.2f} {user['currency']}*
━━━━━━━━━━━━━━━━━━━━

Click the button below to contact our deposit agent directly.

A message will be pre-filled for you:
_"{message_text}"_

━━━━━━━━━━━━━━━━━━━━
📝 *Instructions:*
1️⃣ Click "Contact Agent" button
2️⃣ Send the pre-filled message
3️⃣ Agent will guide you through the deposit process
4️⃣ Your balance will be updated after confirmation
━━━━━━━━━━━━━━━━━━━━
"""
    
    keyboard = [
        [InlineKeyboardButton("👤 Contact Agent", url=agent_link)],
        [InlineKeyboardButton("🔙 Back to Payment Methods", callback_data="back_to_deposit_methods")]
    ]
    
    # Clear deposit flow state
    context.user_data.pop('deposit_step', None)
    context.user_data.pop('deposit_data', None)
    
    await query.message.reply_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')


async def handle_zinipay_deposit(query, telegram_id, context):
    """Handle ZiniPay deposit - bKash, Nagad, Rocket (Auto)"""
    deposit_data = context.user_data.get('deposit_data', {})
    amount = deposit_data.get('amount', 0)
    
    if amount <= 0:
        await query.message.reply_text(
            "❌ Invalid amount. Please start the deposit process again.",
            reply_markup=get_main_keyboard()
        )
        return
    
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    
    # Convert to BDT if USD
    if user['currency'] == 'USD':
        settings = await get_settings()
        amount_bdt = amount * settings.get('exchange_rate', 120)
    else:
        amount_bdt = amount
    
    await query.message.edit_text(
        f"🔄 *Creating payment link...*\n\n"
        f"💰 Amount: *৳{amount_bdt:.2f}*\n\n"
        f"_Please wait..._",
        parse_mode='Markdown'
    )
    
    # Create ZiniPay payment
    username = query.from_user.username or query.from_user.first_name or ""
    payment_url, error = await create_zinipay_payment(amount_bdt, telegram_id, username)
    
    if error:
        await query.message.edit_text(
            f"❌ *Payment Error*\n\n{error}\n\nPlease try again or use another payment method.",
            parse_mode='Markdown',
            reply_markup=InlineKeyboardMarkup([
                [InlineKeyboardButton("🔙 Back", callback_data="back_to_deposit_methods")]
            ])
        )
        return
    
    text = f"""
📱 *Mobile Payment*

━━━━━━━━━━━━━━━━━━━━
💰 Amount: *৳{amount_bdt:.2f}*
━━━━━━━━━━━━━━━━━━━━

✅ *Supported Methods:*
• bKash
• Nagad  
• Rocket

━━━━━━━━━━━━━━━━━━━━
📝 *Instructions:*
1️⃣ Click "Pay Now" button
2️⃣ Select your payment method
3️⃣ Complete payment
4️⃣ Balance updates automatically!
━━━━━━━━━━━━━━━━━━━━

⚡ *Auto-credit:* Your balance will be updated instantly after successful payment.
"""
    
    keyboard = [
        [InlineKeyboardButton("💳 Pay Now", url=payment_url)],
        [InlineKeyboardButton("🔙 Back", callback_data="back_to_deposit_methods")]
    ]
    
    # Clear deposit flow state
    context.user_data.pop('deposit_step', None)
    context.user_data.pop('deposit_data', None)
    
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')


async def handle_cryptopay_deposit(query, telegram_id, context):
    """Handle CryptoPay deposit - Show crypto options"""
    deposit_data = context.user_data.get('deposit_data', {})
    amount = deposit_data.get('amount', 0)
    
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    settings = await get_settings()
    
    # Convert to USD if BDT
    if user['currency'] == 'BDT':
        amount_usd = amount / settings.get('exchange_rate', 120)
    else:
        amount_usd = amount
    
    # Store USD amount for invoice
    context.user_data['deposit_data']['amount_usd'] = amount_usd
    
    text = f"""
⚡ *CryptoPay - Auto Payment*

━━━━━━━━━━━━━━━━━━━━
💰 Amount: *{amount:.2f} {user['currency']}*
💵 ≈ *${amount_usd:.2f} USD*
━━━━━━━━━━━━━━━━━━━━

Select your preferred cryptocurrency:

✅ *Benefits:*
• Instant auto-confirmation
• No manual verification needed
• Balance updates immediately

━━━━━━━━━━━━━━━━━━━━
"""
    
    keyboard = [
        [InlineKeyboardButton("💵 USDT", callback_data="cryptopay_asset_USDT")],
        [InlineKeyboardButton("🔙 Back", callback_data="back_to_deposit_methods")]
    ]
    
    await query.message.reply_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')


async def handle_nowpayments_deposit(query, telegram_id, context):
    """Show a coin picker for the NOWPayments crypto flow (bot side)."""
    if not (NOWPAYMENTS_API_KEY and NOWPAYMENTS_IPN_SECRET):
        await query.message.reply_text(
            "❌ Crypto payments are not configured. Please contact support.",
            reply_markup=get_main_keyboard()
        )
        return

    deposit_data = context.user_data.get('deposit_data', {})
    amount = deposit_data.get('amount', 0)
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    settings = await get_settings()

    # Convert to USD if user's balance currency is BDT
    if user.get('currency') == 'BDT':
        amount_usd = amount / (settings.get('exchange_rate') or 120)
    else:
        amount_usd = amount
    if amount_usd < 1:
        await query.message.reply_text(
            "❌ Minimum crypto deposit is $1 USD equivalent.",
            reply_markup=get_main_keyboard()
        )
        return
    context.user_data['deposit_data']['amount_usd'] = amount_usd

    # Present the 10 most-common coins so the picker fits into Telegram.
    # For niche coins, users can top-up on the website which lists all supported coins.
    common_coins = [
        ("💵 USDT (TRC-20)", "usdttrc20"),
        ("💵 USDT (BEP-20)", "usdtbsc"),
        ("💵 USDT (ERC-20)", "usdterc20"),
        ("₿ Bitcoin (BTC)", "btc"),
        ("Ł Litecoin (LTC)", "ltc"),
        ("🔺 Tron (TRX)", "trx"),
        ("Ξ Ethereum (ETH)", "eth"),
        ("💎 TON", "ton"),
        ("◎ Solana (SOL)", "sol"),
        ("🐕 Dogecoin (DOGE)", "doge"),
        ("💵 USDC (TRC-20)", "usdctrc20"),
        ("💰 BNB", "bnbbsc"),
    ]
    keyboard = []
    for i in range(0, len(common_coins), 2):
        row = [
            InlineKeyboardButton(common_coins[i][0], callback_data=f"nowpay_coin_{common_coins[i][1]}")
        ]
        if i + 1 < len(common_coins):
            row.append(InlineKeyboardButton(
                common_coins[i + 1][0], callback_data=f"nowpay_coin_{common_coins[i + 1][1]}"
            ))
        keyboard.append(row)
    keyboard.append([InlineKeyboardButton("🔙 Back", callback_data="back_to_deposit_methods")])

    text = (
        f"🪙 *Pay with Crypto (NOWPayments)*\n\n"
        f"━━━━━━━━━━━━━━━━━━━━\n"
        f"💰 Amount: *{amount:.2f} {user.get('currency', 'USD')}*\n"
        f"💵 ≈ *${amount_usd:.2f} USD*\n"
        f"━━━━━━━━━━━━━━━━━━━━\n\n"
        f"Pick the coin/network you want to pay with.\n"
        f"Balance is credited *automatically* once the payment confirms on-chain."
    )
    await query.message.reply_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')


async def create_nowpayments_bot_payment(query, telegram_id, data, context):
    """Create a NOWPayments payment for the bot user and show address + amount."""
    if not (NOWPAYMENTS_API_KEY and NOWPAYMENTS_IPN_SECRET):
        await query.message.reply_text("❌ Crypto payments are not configured.", reply_markup=get_main_keyboard())
        return

    pay_currency = data.replace("nowpay_coin_", "").lower()
    deposit_data = context.user_data.get('deposit_data', {})
    amount_usd = round(float(deposit_data.get('amount_usd') or 0), 2)
    original_amount = deposit_data.get('amount', 0)
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})

    if amount_usd < 1:
        await query.message.reply_text("❌ Minimum crypto deposit is $1 USD.", reply_markup=get_main_keyboard())
        return

    order_id = f"bottopup_{secrets.token_hex(8)}"
    ipn_url = f"{os.environ.get('PUBLIC_BACKEND_URL', '')}/api/nowpayments/ipn"
    if not ipn_url.startswith("http"):
        # Fall back to REACT_APP_BACKEND_URL if set
        ipn_url = f"{os.environ.get('REACT_APP_BACKEND_URL', 'https://credential-delivery.preview.emergentagent.com')}/api/nowpayments/ipn"

    payload = {
        "price_amount": amount_usd,
        "price_currency": "usd",
        "pay_currency": pay_currency,
        "ipn_callback_url": ipn_url,
        "order_id": order_id,
        "order_description": f"Bot wallet top-up for @{user.get('username', telegram_id)}",
        "is_fixed_rate": False,
    }

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            r = await client.post(
                f"{NOWPAYMENTS_BASE_URL}/payment",
                headers={"x-api-key": NOWPAYMENTS_API_KEY, "Content-Type": "application/json"},
                json=payload,
            )
        if r.status_code >= 400:
            logger.error(f"[NOWPayments Bot] Create failed: {r.status_code} {r.text[:200]}")
            await query.message.reply_text(
                f"❌ Could not create payment. NOWPayments error: {r.text[:120]}",
                reply_markup=get_main_keyboard()
            )
            return
        result = r.json()
    except Exception as e:
        logger.error(f"[NOWPayments Bot] Network error: {e}")
        await query.message.reply_text("❌ Network error contacting NOWPayments.", reply_markup=get_main_keyboard())
        return

    payment_id = str(result.get("payment_id") or "")
    pay_amount = result.get("pay_amount")
    pay_address = result.get("pay_address")
    payin_extra_id = result.get("payin_extra_id")

    # Persist so IPN can credit the bot user
    await db.store_deposits.insert_one({
        "id": order_id,
        "user_id": None,  # bot deposit — credit goes to bot user by telegram_id
        "telegram_id": str(telegram_id),
        "user_name": user.get('username') or user.get('first_name', 'Bot user'),
        "amount": original_amount,
        "amount_usd": amount_usd,
        "currency": user.get('currency', 'USD'),
        "payment_method": "nowpayments_bot",
        "pay_currency": pay_currency,
        "pay_amount": pay_amount,
        "pay_address": pay_address,
        "payin_extra_id": payin_extra_id,
        "nowpayments_payment_id": payment_id,
        "status": "pending",
        "nowpayments_status": result.get("payment_status", "waiting"),
        "created_at": datetime.now(timezone.utc).isoformat(),
    })

    context.user_data['deposit_data']['nowpayments_payment_id'] = payment_id

    extra_line = f"\n🏷 *Memo/Tag:* `{payin_extra_id}`\n" if payin_extra_id else ""
    text = (
        f"🪙 *Send Crypto Payment*\n\n"
        f"━━━━━━━━━━━━━━━━━━━━\n"
        f"💰 Send exactly: *{pay_amount} {(result.get('pay_currency') or pay_currency).upper()}*\n"
        f"📥 To address:\n`{pay_address}`\n"
        f"{extra_line}"
        f"━━━━━━━━━━━━━━━━━━━━\n\n"
        f"⚠️ *Important:*\n"
        f"• Send ONLY {(result.get('pay_currency') or pay_currency).upper()} on the correct network.\n"
        f"• Send the exact amount shown above.\n"
        f"• Balance auto-credits after ~1-2 confirmations.\n\n"
        f"Tap *Check Status* after you've sent the payment."
    )
    keyboard = [
        [InlineKeyboardButton("🔄 Check Status", callback_data=f"nowpay_check_{payment_id}")],
        [InlineKeyboardButton("🏠 Back to Menu", callback_data="back_to_menu")],
    ]
    await query.message.reply_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')


async def check_nowpayments_bot_payment(query, telegram_id, data, context):
    """Poll NOWPayments and, if finished, credit the bot user's balance."""
    payment_id = data.replace("nowpay_check_", "")
    if not payment_id:
        await query.message.reply_text("❌ Missing payment id.", reply_markup=get_main_keyboard())
        return

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.get(
                f"{NOWPAYMENTS_BASE_URL}/payment/{payment_id}",
                headers={"x-api-key": NOWPAYMENTS_API_KEY, "Content-Type": "application/json"},
            )
        if r.status_code >= 400:
            await query.message.reply_text(f"❌ Status check failed: {r.text[:120]}")
            return
        result = r.json()
    except Exception as e:
        await query.message.reply_text(f"❌ Network error: {e}")
        return

    status = (result.get("payment_status") or "").lower()
    deposit = await db.store_deposits.find_one({"nowpayments_payment_id": payment_id})

    if status == "finished" and deposit and deposit.get("status") != "approved":
        # Credit the bot user
        upd = await db.store_deposits.update_one(
            {"id": deposit["id"], "status": {"$ne": "approved"}},
            {"$set": {
                "status": "approved",
                "processed_at": datetime.now(timezone.utc).isoformat(),
                "nowpayments_status": status,
            }},
        )
        if upd.modified_count == 1 and deposit.get("telegram_id"):
            await db.users.update_one(
                {"telegram_id": deposit["telegram_id"]},
                {"$inc": {"balance": float(deposit.get("amount") or 0)}}
            )

    status_emoji = {
        "finished": "✅ Confirmed & credited",
        "confirmed": "🔗 Confirmed on chain (waiting settlement)",
        "confirming": "⏳ Detected — awaiting confirmations",
        "waiting": "🕒 Awaiting your payment",
        "sending": "🚚 Settlement in progress",
        "partially_paid": "⚠️ Partial payment — contact support",
        "failed": "❌ Payment failed",
        "expired": "❌ Payment window expired",
    }.get(status, f"ℹ️ {status}")

    text = (
        f"🪙 *Payment Status*\n\n"
        f"Status: *{status_emoji}*\n"
        f"Pay ID: `{payment_id}`\n"
        f"Amount: {result.get('pay_amount')} {(result.get('pay_currency') or '').upper()}\n"
        f"Received: {result.get('actually_paid') or 0}\n"
    )
    keyboard = [
        [InlineKeyboardButton("🔄 Refresh", callback_data=f"nowpay_check_{payment_id}")],
        [InlineKeyboardButton("🏠 Back to Menu", callback_data="back_to_menu")],
    ]
    await query.message.reply_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')


async def create_cryptopay_invoice(query, telegram_id, data, context):
    """Create CryptoPay invoice"""
    if not crypto_pay:
        await query.message.reply_text("❌ CryptoPay is not configured.", reply_markup=get_main_keyboard())
        return
    
    asset = data.replace("cryptopay_asset_", "")
    deposit_data = context.user_data.get('deposit_data', {})
    amount_usd = deposit_data.get('amount_usd', 0)
    original_amount = deposit_data.get('amount', 0)
    
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    
    if amount_usd < 1:
        await query.message.reply_text("❌ Minimum deposit is $1 USD", reply_markup=get_main_keyboard())
        return
    
    try:
        # Create invoice using correct API
        bot_info = await bot.get_me()
        invoice_response = crypto_pay.createInvoice(
            asset=asset,
            amount=str(round(amount_usd, 2)),
            params={
                "description": f"Deposit for @{user.get('username', telegram_id)}",
                "payload": f"{telegram_id}|{original_amount}|{user['currency']}"
            }
        )
        
        # Extract invoice data from nested result
        if invoice_response.get('ok') and invoice_response.get('result'):
            invoice_data = invoice_response['result']
        else:
            invoice_data = invoice_response
        
        invoice_id = invoice_data.get('invoice_id')
        pay_url = invoice_data.get('pay_url') or invoice_data.get('bot_invoice_url')
        
        if not pay_url:
            raise Exception("No pay URL returned from CryptoPay")
        
        # Save invoice to database
        invoice_record = {
            "invoice_id": invoice_id,
            "user_telegram_id": telegram_id,
            "amount": original_amount,
            "amount_usd": amount_usd,
            "currency": user['currency'],
            "asset": asset,
            "status": "pending",
            "created_at": datetime.now(timezone.utc).isoformat(),
            "pay_url": pay_url
        }
        await db.crypto_invoices.insert_one(invoice_record)
        
        # Store invoice ID for checking
        context.user_data['cryptopay_invoice_id'] = invoice_id
        
        text = f"""
⚡ *CryptoPay Invoice Created*

━━━━━━━━━━━━━━━━━━━━
💰 Amount: *${amount_usd:.2f} {asset}*
🆔 Invoice ID: `{invoice_id}`
━━━━━━━━━━━━━━━━━━━━

📱 *How to pay:*
1️⃣ Click "Pay Now" button below
2️⃣ Complete payment in @CryptoBot
3️⃣ Come back and click "✅ Check Payment"
4️⃣ Your balance will be updated instantly!

⏳ Invoice expires in 1 hour
━━━━━━━━━━━━━━━━━━━━
"""
        
        keyboard = [
            [InlineKeyboardButton("💳 Pay Now", url=pay_url)],
            [InlineKeyboardButton("✅ Check Payment", callback_data="check_cryptopay_payment")],
            [InlineKeyboardButton("❌ Cancel", callback_data="cancel_deposit")]
        ]
        
        # Clear deposit flow state
        context.user_data.pop('deposit_step', None)
        context.user_data.pop('deposit_data', None)
        
        await query.message.reply_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')
        
    except Exception as e:
        logger.error(f"CryptoPay error: {e}")
        await query.message.reply_text(
            f"❌ Error creating invoice: {str(e)}\n\nPlease try again or use another payment method.",
            reply_markup=get_main_keyboard()
        )


async def check_cryptopay_payment(query, telegram_id, context):
    """Check if CryptoPay payment is completed"""
    if not crypto_pay:
        await query.message.reply_text("❌ CryptoPay is not configured.", reply_markup=get_main_keyboard())
        return
    
    invoice_id = context.user_data.get('cryptopay_invoice_id')
    
    if not invoice_id:
        # Try to find pending invoice from DB (only those with valid invoice_id)
        pending_invoice = await db.crypto_invoices.find_one({
            "user_telegram_id": telegram_id,
            "status": "pending",
            "invoice_id": {"$ne": None}
        }, sort=[("created_at", -1)])
        
        if pending_invoice and pending_invoice.get('invoice_id'):
            invoice_id = pending_invoice.get('invoice_id')
        else:
            await query.answer("❌ No pending invoice found. Please create a new deposit.", show_alert=True)
            return
    
    try:
        logger.info(f"Checking CryptoPay invoice: {invoice_id}")
        
        # Get invoices from CryptoPay
        invoices_response = crypto_pay.getInvoices(params={"invoice_ids": str(invoice_id)})
        logger.info(f"CryptoPay response: {invoices_response}")
        
        # Extract items from nested result
        if invoices_response.get('ok') and invoices_response.get('result'):
            invoices = invoices_response['result'].get('items', [])
        else:
            invoices = invoices_response.get('items', [])
        
        if not invoices:
            await query.answer("⏳ Invoice not found on CryptoPay. Please try again.", show_alert=True)
            return
        
        invoice = invoices[0]
        invoice_status = invoice.get('status')
        
        if invoice_status == "paid":
            # Get invoice record
            invoice_record = await db.crypto_invoices.find_one({"invoice_id": invoice_id})
            
            if invoice_record and invoice_record.get('status') != 'completed':
                # Update invoice status
                await db.crypto_invoices.update_one(
                    {"invoice_id": invoice_id},
                    {"$set": {"status": "completed", "paid_at": datetime.now(timezone.utc).isoformat()}}
                )
                
                # Add balance to user
                amount = invoice_record.get('amount', 0)
                currency = invoice_record.get('currency', 'BDT')
                
                await db.users.update_one(
                    {"telegram_id": telegram_id},
                    {"$inc": {"balance": amount}}
                )
                
                # Clear context
                context.user_data.pop('cryptopay_invoice_id', None)
                
                await query.message.reply_text(
                    f"""
✅ *Payment Successful!*

━━━━━━━━━━━━━━━━━━━━
💰 *+{amount:.2f} {currency}* added to your balance!
━━━━━━━━━━━━━━━━━━━━

Thank you for your deposit! 🎉

Your balance has been updated automatically.
""",
                    reply_markup=get_main_keyboard(),
                    parse_mode='Markdown'
                )
                
                # Notify admin
                try:
                    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
                    username_safe = (user.get('username') or 'N/A').replace('_', '\\_')
                    await bot.send_message(
                        chat_id=int(ADMIN_TELEGRAM_ID),
                        text=f"💰 *CryptoPay Deposit Completed*\n\n👤 @{username_safe}\n💵 +{amount:.2f} {currency}\n🪙 {invoice_record.get('asset', 'N/A')}\n\n✅ Auto-approved",
                        parse_mode='Markdown'
                    )
                except:
                    pass
            else:
                await query.message.reply_text("✅ This payment was already processed!", reply_markup=get_main_keyboard())
        
        elif invoice_status == "active":
            # Get invoice details for better feedback
            inv_record = await db.crypto_invoices.find_one({"invoice_id": invoice_id})
            pay_url = inv_record.get('pay_url', '') if inv_record else ''
            
            keyboard = [
                [InlineKeyboardButton("💳 Pay Now", url=pay_url)] if pay_url else [],
                [InlineKeyboardButton("🔄 Check Again", callback_data="check_cryptopay_payment")],
                [InlineKeyboardButton("❌ Cancel", callback_data="cancel_deposit")]
            ]
            keyboard = [k for k in keyboard if k]  # Remove empty lists
            
            await query.message.reply_text(
                """
⏳ *Payment Pending*

━━━━━━━━━━━━━━━━━━━━
Your payment has not been received yet.

Please complete the payment first, then click "Check Again".
━━━━━━━━━━━━━━━━━━━━
""",
                reply_markup=InlineKeyboardMarkup(keyboard),
                parse_mode='Markdown'
            )
        
        elif invoice_status == "expired":
            await db.crypto_invoices.update_one(
                {"invoice_id": invoice_id},
                {"$set": {"status": "expired"}}
            )
            await query.message.reply_text(
                "❌ Invoice expired. Please create a new deposit request.",
                reply_markup=get_main_keyboard()
            )
        
        else:
            await query.answer(f"Invoice status: {invoice_status}", show_alert=True)
            
    except Exception as e:
        logger.error(f"CryptoPay check error: {e}")
        await query.answer("❌ Error checking payment. Please try again.", show_alert=True)


async def handle_deposit_method(query, telegram_id, data, context):
    """Handle deposit method selection - Show invoice"""
    method = data.replace("deposit_method_", "")
    context.user_data['deposit_data']['method'] = method
    
    settings = await get_settings()
    payment_info = None
    
    for pm in settings.get('payment_methods', []):
        if pm['name'].lower().replace(" ", "_") == method.lower():
            payment_info = pm
            break
    
    if not payment_info:
        payment_info = {"name": method, "number": "Contact admin for details"}
    
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    amount = context.user_data['deposit_data'].get('amount', 0)
    
    # Get payment address/number
    address = payment_info.get('number') or payment_info.get('address') or payment_info.get('id') or 'Contact admin'
    method_name = payment_info['name']
    
    # Get emoji based on payment type
    if 'bkash' in method_name.lower():
        emoji = "📱"
        payment_type = "bKash Number"
    elif 'nagad' in method_name.lower():
        emoji = "💳"
        payment_type = "Nagad Number"
    elif 'crypto' in method_name.lower() or 'usdt' in method_name.lower():
        emoji = "🪙"
        payment_type = "Wallet Address"
    elif 'btc' in method_name.lower() or 'bitcoin' in method_name.lower():
        emoji = "₿"
        payment_type = "BTC Address"
    elif 'bank' in method_name.lower():
        emoji = "🏦"
        payment_type = "Account Number"
    else:
        emoji = "💵"
        payment_type = "Payment Address"
    
    invoice_text = f"""
{emoji} *DEPOSIT INVOICE*

━━━━━━━━━━━━━━━━━━━━
💰 Amount: *{amount:.2f} {user['currency']}*
💳 Method: *{method_name}*
━━━━━━━━━━━━━━━━━━━━

📍 *{payment_type}:*
╔══════════════════╗
   `{address}`
╚══════════════════╝

━━━━━━━━━━━━━━━━━━━━
📋 *Instructions:*
━━━━━━━━━━━━━━━━━━━━

1️⃣ Send *{amount:.2f} {user['currency']}* to the above address

2️⃣ After sending, submit your proof below:
   • Transaction ID (TxID) or
   • Payment Screenshot

3️⃣ Your balance will be updated within *2-3 minutes* after verification

━━━━━━━━━━━━━━━━━━━━
⚠️ *Important:* Send exact amount to avoid delays
━━━━━━━━━━━━━━━━━━━━

📤 *Send your Transaction ID or Screenshot now:*
"""
    
    context.user_data['deposit_step'] = 'proof'
    await query.message.reply_text(invoice_text, parse_mode='Markdown')

async def confirm_deposit(query, telegram_id, context):
    """Confirm and submit deposit request"""
    deposit_data = context.user_data.get('deposit_data', {})
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    
    deposit_id = generate_id()
    deposit_record = {
        "id": deposit_id,
        "user_telegram_id": telegram_id,
        "username": user.get('username'),
        "amount": deposit_data.get('amount', 0),
        "currency": user['currency'],
        "payment_method": deposit_data.get('method', ''),
        "transaction_id": deposit_data.get('transaction_id'),
        "screenshot_base64": deposit_data.get('screenshot'),
        "proof_type": deposit_data.get('proof_type', 'transaction_id'),
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.deposits.insert_one(deposit_record)
    
    # Prepare admin notification
    proof_type = deposit_data.get('proof_type', 'transaction_id')
    proof_info = ""
    if proof_type == 'screenshot':
        proof_info = "📸 Screenshot attached below"
    else:
        proof_info = f"🔢 TxID: `{deposit_data.get('transaction_id', 'N/A')}`"
    
    admin_keyboard = [
        [
            InlineKeyboardButton("✅ Approve", callback_data=f"admin_deposit_approve_{deposit_id}"),
            InlineKeyboardButton("❌ Reject", callback_data=f"admin_deposit_reject_{deposit_id}")
        ]
    ]
    
    # Escape underscores in username for Markdown
    username_safe = (user.get('username') or 'N/A').replace('_', '\\_')
    
    admin_msg = f"""
🔔 *NEW DEPOSIT REQUEST*

━━━━━━━━━━━━━━━━━━━━
👤 User: @{username_safe}
🆔 ID: `{telegram_id}`
━━━━━━━━━━━━━━━━━━━━
💰 Amount: *{deposit_data.get('amount', 0):.2f} {user['currency']}*
💳 Method: *{deposit_data.get('method', 'N/A').replace('_', ' ').title()}*
📝 Proof: {proof_info}
━━━━━━━━━━━━━━━━━━━━
🕐 Time: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}
━━━━━━━━━━━━━━━━━━━━
"""
    
    # Send to admin Telegram - read from env (ADMIN_TELEGRAM_ID)
    try:
        admin_id_env = int(os.environ.get('ADMIN_TELEGRAM_ID', ADMIN_TELEGRAM_ID))
    except (TypeError, ValueError):
        admin_id_env = 1517013110
    
    try:
        # Send text message
        await bot.send_message(
            chat_id=admin_id_env,
            text=admin_msg,
            reply_markup=InlineKeyboardMarkup(admin_keyboard),
            parse_mode='Markdown'
        )
        
        # If screenshot, send it too
        if proof_type == 'screenshot' and deposit_data.get('screenshot'):
            import io
            screenshot_bytes = base64.b64decode(deposit_data['screenshot'])
            photo_buffer = io.BytesIO(screenshot_bytes)
            photo_buffer.name = 'payment_proof.jpg'
            await bot.send_photo(
                chat_id=admin_id_env,
                photo=photo_buffer,
                caption=f"📸 Payment proof for deposit #{deposit_id[:8]}"
            )
    except Exception as e:
        logger.error(f"Failed to notify admin on Telegram: {e}")
    
    # Also try environment variable admin
    try:
        admin_chat_id = os.environ.get('ADMIN_CHAT_ID')
        if admin_chat_id and int(admin_chat_id) != admin_id_env:
            await bot.send_message(
                chat_id=admin_chat_id,
                text=admin_msg,
                reply_markup=InlineKeyboardMarkup(admin_keyboard),
                parse_mode='Markdown'
            )
    except Exception as e:
        logger.error(f"Failed to notify env admin: {e}")
    
    success_msg = f"""
✅ *Deposit Request Submitted!*

━━━━━━━━━━━━━━━━━━━━
📋 *Request Details:*
━━━━━━━━━━━━━━━━━━━━
💰 Amount: *{deposit_data.get('amount', 0):.2f} {user['currency']}*
💳 Method: *{deposit_data.get('method', 'N/A').replace('_', ' ').title()}*
📊 Status: ⏳ *Pending Verification*
━━━━━━━━━━━━━━━━━━━━

Your balance will be updated within *2-3 minutes* after admin verification.

Thank you! 🙏
"""
    
    await query.message.reply_text(success_msg, reply_markup=get_main_keyboard(), parse_mode='Markdown')
    
    # Clear deposit data
    context.user_data.pop('deposit_step', None)
    context.user_data.pop('deposit_data', None)

async def cancel_deposit(query, telegram_id, context):
    """Cancel deposit request"""
    context.user_data.pop('deposit_step', None)
    context.user_data.pop('deposit_data', None)
    
    await query.message.reply_text(
        "❌ Deposit cancelled.\n\nUse the menu below to continue.",
        reply_markup=get_main_keyboard()
    )

async def handle_admin_deposit_action(query, data):
    """Handle admin deposit approval/rejection"""
    parts = data.split("_")
    action = parts[2]
    deposit_id = parts[3]
    
    deposit = await db.deposits.find_one({"id": deposit_id}, {"_id": 0})
    if not deposit:
        await query.answer("Deposit not found!", show_alert=True)
        return
    
    if deposit['status'] != 'pending':
        await query.answer("This deposit has already been processed!", show_alert=True)
        return
    
    if action == "approve":
        await db.deposits.update_one(
            {"id": deposit_id},
            {"$set": {"status": "approved", "processed_at": datetime.now(timezone.utc).isoformat()}}
        )
        
        await db.users.update_one(
            {"telegram_id": deposit['user_telegram_id']},
            {"$inc": {"balance": deposit['amount']}}
        )
        
        # Notify user
        try:
            await bot.send_message(
                chat_id=int(deposit['user_telegram_id']),
                text=f"""
✅ *Deposit Approved!*

━━━━━━━━━━━━━━━━━━━━
💰 Amount: *{deposit['amount']:.2f} {deposit['currency']}*
📊 Status: ✅ *Approved*
━━━━━━━━━━━━━━━━━━━━

Your balance has been updated! 🎉

Thank you for using our service!
""",
                parse_mode='Markdown'
            )
        except:
            pass
        
        await query.message.edit_text(
            query.message.text + "\n\n✅ *APPROVED* ✅",
            parse_mode='Markdown'
        )
        await query.answer("✅ Deposit approved!", show_alert=True)
        
    elif action == "reject":
        await db.deposits.update_one(
            {"id": deposit_id},
            {"$set": {"status": "rejected", "processed_at": datetime.now(timezone.utc).isoformat()}}
        )
        
        # Notify user
        try:
            await bot.send_message(
                chat_id=int(deposit['user_telegram_id']),
                text=f"""
❌ *Deposit Rejected*

━━━━━━━━━━━━━━━━━━━━
💰 Amount: *{deposit['amount']:.2f} {deposit['currency']}*
📊 Status: ❌ *Rejected*
━━━━━━━━━━━━━━━━━━━━

Your deposit request was not approved.
Please contact support if you believe this is an error.

Support: @OGM010
""",
                parse_mode='Markdown'
            )
        except:
            pass
        
        await query.message.edit_text(
            query.message.text + "\n\n❌ *REJECTED* ❌",
            parse_mode='Markdown'
        )
        await query.answer("❌ Deposit rejected!", show_alert=True)

async def show_profile(update, telegram_id):
    """Show user profile"""
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        return
    
    purchases = await db.purchases.find({"user_telegram_id": telegram_id}, {"_id": 0}).to_list(100)
    
    reseller_status = "✅ Approved" if user.get('is_reseller', False) else "❌ Not a Reseller"
    
    # Escape underscores in username for Markdown
    username_safe = (user.get('username') or 'N/A').replace('_', '\\_')
    
    text = f"""
👤 *Your Profile*

━━━━━━━━━━━━━━━━━━━━
🆔 Telegram ID: `{telegram_id}`
👤 Username: @{username_safe}
💰 Balance: *{user['balance']:.2f} {user['currency']}*
💵 Currency: *{user['currency']}*
🛒 Total Purchases: *{len(purchases)}*
🏪 Reseller Status: {reseller_status}
━━━━━━━━━━━━━━━━━━━━

📅 Member Since: {user.get('created_at', 'N/A')[:10]}
"""
    
    keyboard = [
        [InlineKeyboardButton("💱 Change Currency", callback_data="change_currency")],
    ]
    
    await update.message.reply_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def change_currency_menu(query):
    """Show currency change options"""
    keyboard = [
        [InlineKeyboardButton("🇧🇩 BDT", callback_data="set_currency_BDT")],
        [InlineKeyboardButton("🇺🇸 USD", callback_data="set_currency_USD")],
    ]
    await query.message.reply_text("Select your preferred currency:", reply_markup=InlineKeyboardMarkup(keyboard))

async def set_new_currency(query, telegram_id, data):
    """Set new currency for user and convert their balance using the exchange rate."""
    new_currency = data.split("_")[2].upper()
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        await query.answer("User not found", show_alert=True)
        return

    old_currency = (user.get('currency') or 'BDT').upper()
    old_balance = float(user.get('balance', 0) or 0)

    settings = await get_settings()
    try:
        rate = float(settings.get('exchange_rate', 120) or 120)
    except (TypeError, ValueError):
        rate = 120.0
    if rate <= 0:
        rate = 120.0

    if old_currency == new_currency:
        new_balance = old_balance
    elif old_currency == 'BDT' and new_currency == 'USD':
        # BDT -> USD: divide by rate (e.g., 120 BDT / 120 = 1 USD)
        new_balance = round(old_balance / rate, 2)
    elif old_currency == 'USD' and new_currency == 'BDT':
        # USD -> BDT: multiply by rate
        new_balance = round(old_balance * rate, 2)
    else:
        # Unknown currency pair — keep balance as-is
        new_balance = old_balance

    await db.users.update_one(
        {"telegram_id": telegram_id},
        {"$set": {"currency": new_currency, "balance": new_balance}}
    )

    currency_symbol = '$' if new_currency == 'USD' else '৳'
    old_symbol = '$' if old_currency == 'USD' else '৳'
    await query.answer(f"Currency changed to {new_currency}!", show_alert=True)

    if old_currency != new_currency:
        msg = (
            f"✅ *Currency changed to {new_currency}*\n\n"
            f"💱 Exchange rate: *1 USD = {rate:.2f} BDT*\n"
            f"💰 Balance converted: {old_symbol}{old_balance:.2f} → "
            f"*{currency_symbol}{new_balance:.2f}*"
        )
    else:
        msg = f"✅ Currency is already {new_currency}!"

    await query.message.reply_text(msg, reply_markup=get_main_keyboard(), parse_mode='Markdown')

async def show_stock_status(update):
    """Show available stock"""
    stock_count = await db.stock.count_documents({"sold": False})
    
    # Group by plan
    pipeline = [
        {"$match": {"sold": False}},
        {"$group": {"_id": "$plan", "count": {"$sum": 1}}}
    ]
    plan_counts = await db.stock.aggregate(pipeline).to_list(100)
    
    text = f"""
📦 *Stock Status*

Total Available: *{stock_count} accounts*

*By Plan:*
"""
    
    for pc in plan_counts:
        text += f"• {pc['_id']}: *{pc['count']}* accounts\n"
    
    if not plan_counts:
        text += "No stock available at the moment.\n"
    
    await update.message.reply_text(text, reply_markup=get_main_keyboard(), parse_mode='Markdown')


async def show_freepik_downloader_menu(update, telegram_id, context):
    """Show Freepik Downloader guidelines and instructions"""
    settings = await get_settings()
    download_price = settings.get('freepik_download_price', settings.get('download_price', 5.0))
    
    # Get user info for currency
    user = await db.users.find_one({"telegram_id": str(telegram_id)}, {"_id": 0})
    currency = user.get('currency', 'BDT') if user else 'BDT'
    
    guidelines = f"""📥 *Freepik Premium File Downloader*

━━━━━━━━━━━━━━━━━━━━
📎 *Paste any Freepik asset URL below*

1️⃣ Go to freepik.com & find your asset
2️⃣ Copy the Premium File URL
3️⃣ Paste it here & select format

Example URL:
`freepik.com/premium-vector/...`

━━━━━━━━━━━━━━━━━━━━
💰 Price: *{download_price:.2f} {currency}* per file
📊 Downloads: *999+* available

✨ *Supported:* Premium Photos, Vectors, PSD, Icons, EPS, AI

_Paste your Freepik asset URL now..._"""
    
    # Set state to expect Freepik URL
    context.user_data['awaiting_freepik_url'] = True
    
    await update.message.reply_text(guidelines, parse_mode='Markdown', reply_markup=get_main_keyboard())


async def show_support_menu(update):
    """Show support options with configurable channels"""
    settings = await get_settings()
    support_channels = settings.get('support_channels', {
        "telegram": {"enabled": True, "username": "@OGM010"},
        "whatsapp": {"enabled": True, "number": "+880XXXXXXXXXX"},
        "facebook": {"enabled": False, "link": "https://facebook.com/"}
    })
    
    keyboard = [
        [InlineKeyboardButton("📱 Telegram", callback_data="support_channel_telegram")],
        [InlineKeyboardButton("💬 WhatsApp", callback_data="support_channel_whatsapp")],
        [InlineKeyboardButton("📘 Facebook", callback_data="support_channel_facebook")],
    ]
    
    text = """
🆘 *Support Center*

━━━━━━━━━━━━━━━━━━━━
Need help? We're here for you!

Our dedicated support team is ready to assist you with any questions or issues.

*Available Support Channels:*
━━━━━━━━━━━━━━━━━━━━

Please select your preferred contact method:
"""
    
    await update.message.reply_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def handle_support_channel(query, data):
    """Handle support channel selection"""
    channel = data.replace("support_channel_", "")
    settings = await get_settings()
    support_channels = settings.get('support_channels', {})
    
    channel_info = support_channels.get(channel, {})
    is_enabled = channel_info.get('enabled', False)
    
    # Get active channels for alternative suggestion
    active_channels = []
    if support_channels.get('telegram', {}).get('enabled'):
        active_channels.append("Telegram")
    if support_channels.get('whatsapp', {}).get('enabled'):
        active_channels.append("WhatsApp")
    if support_channels.get('facebook', {}).get('enabled'):
        active_channels.append("Facebook")
    
    if not is_enabled:
        # Channel is disabled
        alt_text = " or ".join(active_channels) if active_channels else "our available channels"
        text = f"""
⚠️ *Support Channel Unavailable*

━━━━━━━━━━━━━━━━━━━━
Dear valued customer,

{channel.title()} support is currently not available.

Please contact us through:
*{alt_text}*

We apologize for any inconvenience and appreciate your understanding! 🙏
━━━━━━━━━━━━━━━━━━━━
"""
        keyboard = [[InlineKeyboardButton("⬅️ Back to Support", callback_data="back_support")]]
        await query.message.reply_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')
        return
    
    # Channel is enabled - show contact info
    if channel == "telegram":
        username = channel_info.get('username', '@OGM010')
        text = f"""
📱 *Telegram Support*

━━━━━━━━━━━━━━━━━━━━
Contact our support team on Telegram:

👤 *Username:* {username}

Simply click the link below or search for the username in Telegram:

🔗 https://t.me/{username.replace('@', '')}

━━━━━━━━━━━━━━━━━━━━
*Response Time:* Usually within 1-2 hours

We're happy to help! 💙
"""
    elif channel == "whatsapp":
        number = channel_info.get('number', '+880XXXXXXXXXX')
        # Clean number for WhatsApp link
        clean_number = number.replace('+', '').replace(' ', '').replace('-', '')
        text = f"""
💬 *WhatsApp Support*

━━━━━━━━━━━━━━━━━━━━
Contact our support team on WhatsApp:

📞 *Number:* {number}

Click the link below to start chatting:

🔗 https://wa.me/{clean_number}

━━━━━━━━━━━━━━━━━━━━
*Response Time:* Usually within 30 minutes

We're here to help! 💚
"""
    elif channel == "facebook":
        link = channel_info.get('link', 'https://facebook.com/')
        text = f"""
📘 *Facebook Support*

━━━━━━━━━━━━━━━━━━━━
Contact our support team on Facebook:

🔗 *Page:* {link}

Click the link above to message us on Facebook Messenger.

━━━━━━━━━━━━━━━━━━━━
*Response Time:* Usually within 2-4 hours

Looking forward to helping you! 💙
"""
    
    keyboard = [[InlineKeyboardButton("⬅️ Back to Support", callback_data="back_support")]]
    await query.message.reply_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def handle_support_option(query, telegram_id, data):
    """Handle support option selection - legacy function kept for compatibility"""
    issue_type = data.replace("support_", "")
    
    issue_labels = {
        "invalid": "Invalid Account",
        "no_credits": "No AI Credits",
        "max_device": "Max Device Reached",
        "other": "Other Issue"
    }
    
    # Create support ticket
    ticket_id = generate_id()
    await db.support_tickets.insert_one({
        "id": ticket_id,
        "user_telegram_id": telegram_id,
        "issue_type": issue_labels.get(issue_type, "Other"),
        "message": "",
        "status": "open",
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    
    text = f"""
📝 *Support Ticket Created*

Ticket ID: `{ticket_id[:8]}`
Issue: {issue_labels.get(issue_type, 'Other')}

Our team will contact you soon.
For urgent issues, contact: @OGM010

Thank you! 🙏
"""
    
    await query.message.reply_text(text, reply_markup=get_main_keyboard(), parse_mode='Markdown')

async def handle_photo(update: Update, context):
    """Handle photo messages (screenshots for deposit proof)"""
    deposit_step = context.user_data.get('deposit_step')
    telegram_id = str(update.effective_user.id)
    
    if deposit_step == 'proof':
        await handle_deposit_photo(update, context, telegram_id)
    else:
        await update.message.reply_text(
            "📷 Photo received but not expected at this time.\n\nUse the menu below.",
            reply_markup=get_main_keyboard()
        )

# ============== MEMBERSHIP FUNCTIONS ==============

async def get_user_membership(telegram_id):
    """Get active membership for a user - handles both string and int telegram_id"""
    # Try both string and int formats
    membership = await db.memberships.find_one({
        "$or": [
            {"user_telegram_id": telegram_id},
            {"user_telegram_id": str(telegram_id)},
            {"user_telegram_id": int(telegram_id) if str(telegram_id).isdigit() else telegram_id}
        ],
        "is_active": True,
        "end_date": {"$gt": datetime.now(timezone.utc).isoformat()}
    }, {"_id": 0})
    return membership

async def assign_user_to_base(telegram_id: str):
    """Assign user to a base - fills Base 1 first, then Base 2, etc."""
    settings = await get_settings()
    max_per_base = settings.get('max_members_per_base', 5)
    
    # Count active members in each base from memberships collection
    pipeline = [
        {"$match": {"is_active": True}},
        {"$group": {"_id": "$base_id", "count": {"$sum": 1}}},
        {"$sort": {"_id": 1}}
    ]
    
    base_counts = await db.memberships.aggregate(pipeline).to_list(100)
    
    # Create a dict of base_id -> member_count
    base_member_counts = {b['_id']: b['count'] for b in base_counts}
    
    # Find the first base (starting from 1) that has available slots
    base_id = 1
    while True:
        current_count = base_member_counts.get(base_id, 0)
        if current_count < max_per_base:
            # This base has space, use it
            return base_id
        else:
            # This base is full, try next one
            base_id += 1
            # Safety limit
            if base_id > 1000:
                return base_id

async def show_membership_menu(update, telegram_id, context):
    """Show membership menu"""
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    
    # Check if user is a Private VIP member first (handle both int and string telegram_id)
    vip_member = await db.private_base.find_one({
        "$or": [{"telegram_id": telegram_id}, {"telegram_id": str(telegram_id)}]
    }, {"_id": 0})
    if vip_member:
        await show_private_vip_menu(update, telegram_id, context)
        return
    
    membership = await get_user_membership(telegram_id)
    settings = await get_settings()
    
    prices = settings.get('membership_prices', {"7_days": 25, "30_days": 55})
    daily_limit = settings.get('daily_accounts_limit', 5)
    
    # Convert prices based on user currency
    if user['currency'] == 'BDT':
        rate = settings.get('exchange_rate', 120)
        price_7d = prices['7_days'] * rate
        price_30d = prices['30_days'] * rate
        currency_symbol = "৳"
    else:
        price_7d = prices['7_days']
        price_30d = prices['30_days']
        currency_symbol = "$"
    
    if membership:
        # User has active membership
        end_date = datetime.fromisoformat(membership['end_date'].replace('Z', '+00:00'))
        days_left = (end_date - datetime.now(timezone.utc)).days
        
        # Check if can collect today
        last_claim = await db.membership_claims.find_one({
            "user_telegram_id": telegram_id
        }, sort=[("claimed_at", -1)])
        
        can_collect = True
        next_collect_time = None
        if last_claim:
            last_claim_time = datetime.fromisoformat(last_claim['claimed_at'].replace('Z', '+00:00'))
            time_since_claim = datetime.now(timezone.utc) - last_claim_time
            if time_since_claim.total_seconds() < 24 * 3600:
                can_collect = False
                next_collect_time = last_claim_time + timedelta(hours=24)
        
        # Get cloud stock count
        cloud_stock = await db.cloud_stock.count_documents({"distributed": False})
        
        # Payment status
        duo_amount = membership.get('duo_amount', 0)
        payment_status = membership.get('payment_status', 'paid')
        on_hold = membership.get('on_hold', False)
        
        if on_hold:
            payment_text = f"💳 *Status:* ⏸️ ON HOLD\n💰 *Due:* ৳{duo_amount:.0f}"
        elif payment_status == 'pending' and duo_amount > 0:
            repay_deadline = membership.get('repay_deadline', '')
            if repay_deadline:
                deadline_date = datetime.fromisoformat(repay_deadline.replace('Z', '+00:00'))
                days_to_pay = (deadline_date - datetime.now(timezone.utc)).days
                payment_text = f"💳 *Status:* ⏳ Payment Due\n💰 *Amount:* ৳{duo_amount:.0f}\n⏰ *Pay in:* {days_to_pay} days"
            else:
                payment_text = f"💳 *Status:* ⏳ Payment Due\n💰 *Amount:* ৳{duo_amount:.0f}"
        else:
            payment_text = "💳 *Status:* ✅ PAID"
        
        text = f"""
🎫 *MEMBERSHIP PANEL*

━━━━━━━━━━━━━━━━━━━━
{'⏸️ *ON HOLD*' if on_hold else '✅ *Active Member*'}
━━━━━━━━━━━━━━━━━━━━

📋 Plan: *{membership.get('plan', '7 Days')}*
🏷️ Base: *#{membership.get('base_id', 1)}*
⏳ Days Left: *{days_left} days*
📦 Upto 5 to 15 accounts daily from membership

{payment_text}
━━━━━━━━━━━━━━━━━━━━
"""
        
        keyboard = []
        if on_hold:
            text += "\n⚠️ _Complete payment to collect accounts_"
        else:
            # Always show collect button
            keyboard.append([InlineKeyboardButton("📥 Collect Today's Accounts", callback_data="membership_collect")])
            if not can_collect:
                hours_left = int((next_collect_time - datetime.now(timezone.utc)).total_seconds() / 3600)
                mins_left = int(((next_collect_time - datetime.now(timezone.utc)).total_seconds() % 3600) / 60)
                text += f"""
✅ _Already collected today!_
⏰ _Next collection in {hours_left}h {mins_left}m_
"""
        
        keyboard.append([InlineKeyboardButton("🔄 Renew Membership", callback_data="membership_buy_menu")])
        
    else:
        # User doesn't have membership - show options including VIP
        vip_price = settings.get('vip_membership_price', 10000)
        if user['currency'] == 'USD':
            rate = settings.get('exchange_rate', 120)
            vip_price_display = vip_price / rate
        else:
            vip_price_display = vip_price
        
        text = f"""
🎫 *MEMBERSHIP OPTIONS*

━━━━━━━━━━━━━━━━━━━━
✨ *Choose Your Plan*
━━━━━━━━━━━━━━━━━━━━

📦 Daily premium accounts
⏰ Collect once every *24 hours*
🔄 Fresh accounts every day
🎯 High-quality accounts

━━━━━━━━━━━━━━━━━━━━
💎 *Regular Membership*
━━━━━━━━━━━━━━━━━━━━

🗓️ *7 Days* → {currency_symbol} {price_7d:.0f}
🗓️ *30 Days* → {currency_symbol} {price_30d:.0f}

━━━━━━━━━━━━━━━━━━━━
👑 *VIP Membership*
━━━━━━━━━━━━━━━━━━━━

🌟 *Private VIP Base* → {currency_symbol} {vip_price_display:,.0f}
   ├─ Super High Quality Private Accounts
   ├─ Exclusive VIP-only stock
   └─ Priority support

━━━━━━━━━━━━━━━━━━━━
"""
        
        keyboard = [
            [InlineKeyboardButton(f"🗓️ 7 Days - {currency_symbol} {price_7d:.0f}", callback_data="membership_buy_7")],
            [InlineKeyboardButton(f"🗓️ 30 Days - {currency_symbol} {price_30d:.0f}", callback_data="membership_buy_30")],
            [InlineKeyboardButton(f"👑 Private VIP Base - {currency_symbol} {vip_price_display:,.0f}", callback_data="buy_vip_membership")]
        ]
    
    await update.message.reply_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def process_membership_buy(query, telegram_id, data, context):
    """Process membership purchase"""
    if data == "membership_buy_menu":
        # Check if user already has active membership
        existing = await db.memberships.find_one({
            "user_telegram_id": telegram_id,
            "is_active": True
        })
        
        if existing:
            days_left = 0
            if existing.get('end_date'):
                try:
                    end_date = datetime.fromisoformat(existing['end_date'].replace('Z', '+00:00'))
                    days_left = max(0, (end_date - datetime.now(timezone.utc)).days)
                except:
                    pass
            
            await query.message.reply_text(
                f"""
⚠️ *Already a Member!*

━━━━━━━━━━━━━━━━━━━━
You already have an active membership.

📋 Plan: *{existing.get('plan', 'N/A')}*
🏷️ Base: *#{existing.get('base_id', 1)}*
⏳ Days Left: *{days_left}*
━━━━━━━━━━━━━━━━━━━━

Please wait until your current membership expires or contact admin to cancel it.
""",
                reply_markup=get_main_keyboard(),
                parse_mode='Markdown'
            )
            return
        
        # Show buy menu
        user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
        settings = await get_settings()
        prices = settings.get('membership_prices', {"7_days": 25, "30_days": 55})
        
        if user['currency'] == 'BDT':
            rate = settings.get('exchange_rate', 120)
            price_7d = prices['7_days'] * rate
            price_30d = prices['30_days'] * rate
            currency_symbol = "৳"
        else:
            price_7d = prices['7_days']
            price_30d = prices['30_days']
            currency_symbol = "$"
        
        keyboard = [
            [InlineKeyboardButton(f"🗓️ 7 Days - {currency_symbol} {price_7d:.0f}", callback_data="membership_buy_7")],
            [InlineKeyboardButton(f"🗓️ 30 Days - {currency_symbol} {price_30d:.0f}", callback_data="membership_buy_30")]
        ]
        
        await query.message.reply_text(
            "💎 *Select Membership Plan:*",
            reply_markup=InlineKeyboardMarkup(keyboard),
            parse_mode='Markdown'
        )
        return
    
    plan_type = data.replace("membership_buy_", "")
    days = 7 if plan_type == "7" else 30
    
    # Check if user already has active membership (double check)
    existing = await db.memberships.find_one({
        "user_telegram_id": telegram_id,
        "is_active": True
    })
    
    if existing:
        await query.message.reply_text(
            "⚠️ You already have an active membership! Please wait until it expires.",
            reply_markup=get_main_keyboard()
        )
        return
    
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    settings = await get_settings()
    prices = settings.get('membership_prices', {"7_days": 25, "30_days": 55})
    
    price_usd = prices[f"{days}_days"]
    
    if user['currency'] == 'BDT':
        rate = settings.get('exchange_rate', 120)
        price = price_usd * rate
        currency_symbol = "৳"
    else:
        price = price_usd
        currency_symbol = "$"
    
    # Check balance
    if user['balance'] < price:
        # Store membership info for agent purchase
        agent_username = settings.get('deposit_agent_username', 'OGM010')
        import urllib.parse
        agent_message = f"Hello, I want to buy {days} Days Membership for {currency_symbol}{price:.0f} on Freepik Store Bot"
        encoded_message = urllib.parse.quote(agent_message)
        agent_link = f"https://t.me/{agent_username}?text={encoded_message}"
        
        keyboard = [
            [InlineKeyboardButton("💰 Deposit Balance", callback_data="deposit_from_membership")],
            [InlineKeyboardButton("👤 Buy From Agent", url=agent_link)]
        ]
        
        await query.message.reply_text(
            f"""
❌ *Insufficient Balance*

━━━━━━━━━━━━━━━━━━━━
💰 Required: *{currency_symbol} {price:.0f}*
💵 Your Balance: *{user['balance']:.2f} {user['currency']}*
━━━━━━━━━━━━━━━━━━━━

Choose an option below:
""",
            reply_markup=InlineKeyboardMarkup(keyboard),
            parse_mode='Markdown'
        )
        return
    
    # Process purchase
    await db.users.update_one(
        {"telegram_id": telegram_id},
        {"$inc": {"balance": -price}}
    )
    
    # Check for existing membership and extend or create new
    existing = await get_user_membership(telegram_id)
    
    if existing:
        # Extend existing membership
        current_end = datetime.fromisoformat(existing['end_date'].replace('Z', '+00:00'))
        new_end = current_end + timedelta(days=days)
        await db.memberships.update_one(
            {"user_telegram_id": telegram_id, "is_active": True},
            {"$set": {"end_date": new_end.isoformat(), "plan": f"{days} Days"}}
        )
        base_id = existing['base_id']
    else:
        # Assign to base and create new membership
        base_id = await assign_user_to_base(telegram_id)
        end_date = datetime.now(timezone.utc) + timedelta(days=days)
        
        await db.memberships.insert_one({
            "id": generate_id(),
            "user_telegram_id": telegram_id,
            "username": user.get('username'),
            "base_id": base_id,
            "plan": f"{days} Days",
            "start_date": datetime.now(timezone.utc).isoformat(),
            "end_date": end_date.isoformat(),
            "is_active": True,
            "created_at": datetime.now(timezone.utc).isoformat()
        })
    
    # Record purchase
    await db.purchases.insert_one({
        "id": generate_id(),
        "user_telegram_id": telegram_id,
        "product_name": f"Membership {days} Days",
        "plan": f"{days} Days",
        "credits": 0,
        "price": price,
        "currency": user['currency'],
        "purchase_type": "membership",
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    
    success_text = f"""
✅ *Membership Activated!*

━━━━━━━━━━━━━━━━━━━━
📋 Plan: *{days} Days*
🏷️ Base: *#{base_id}*
💰 Paid: *{currency_symbol} {price:.0f}*
━━━━━━━━━━━━━━━━━━━━

🎉 Welcome to the Premium Club!

You can now collect your daily accounts.
Click "🎫 Membership" to start!

Thank you! 🙏
"""
    
    await query.message.reply_text(success_text, reply_markup=get_main_keyboard(), parse_mode='Markdown')
    
    # Notify admin about purchase
    await notify_admin_purchase(
        user=user,
        purchase_type=f"Membership {days} Days",
        items_count=1,
        total_price=price,
        credits=0
    )


async def show_private_vip_menu(update, telegram_id, context):
    """Show Private VIP member menu"""
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    today = datetime.now(timezone.utc).strftime('%Y-%m-%d')
    
    # Get VIP member info (handle both int and string telegram_id)
    vip_member = await db.private_base.find_one({
        "$or": [{"telegram_id": telegram_id}, {"telegram_id": str(telegram_id)}]
    }, {"_id": 0})
    
    if not vip_member:
        # User is not VIP - show VIP purchase option
        settings = await get_settings()
        vip_price = settings.get('vip_membership_price', 10000)
        
        # Convert price based on currency
        if user['currency'] == 'USD':
            rate = settings.get('exchange_rate', 120)
            vip_price_display = vip_price / rate
            currency_symbol = "$"
        else:
            vip_price_display = vip_price
            currency_symbol = "৳"
        
        text = f"""
👑 *EXCLUSIVE VIP MEMBERSHIP*

━━━━━━━━━━━━━━━━━━━━
✨ *Premium VIP Benefits*
━━━━━━━━━━━━━━━━━━━━

🌟 *Private VIP Base Access*
📦 Super high quality private accounts
👥 Same accounts as all VIP members
🔒 Exclusive VIP-only stock
💎 Priority support

━━━━━━━━━━━━━━━━━━━━
💰 *Price:* {currency_symbol} *{vip_price_display:,.0f}*
━━━━━━━━━━━━━━━━━━━━

💵 Your Balance: *{user['balance']:.2f} {user['currency']}*
"""
        
        keyboard = [
            [InlineKeyboardButton(f"👑 Buy Private VIP - {currency_symbol} {vip_price_display:,.0f}", callback_data="buy_vip_membership")],
            [InlineKeyboardButton("🔙 Back to Menu", callback_data="back_to_menu")]
        ]
        
        await update.message.reply_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')
        return
    
    # User is VIP member
    joined_at = vip_member.get('joined_at', 'N/A')[:10] if vip_member else 'N/A'
    
    # Get settings for VIP daily limit
    settings = await get_settings()
    vip_daily_limit = settings.get('vip_daily_limit', 5)
    
    # Check if VIP base has distribution for today
    vip_distribution = await db.vip_distributions.find_one({"date": today}, {"_id": 0})
    accounts_available = len(vip_distribution.get('accounts', [])) if vip_distribution else 0
    
    # Check if already collected today
    last_claim = await db.private_vip_claims.find_one({
        "user_telegram_id": telegram_id
    }, sort=[("claimed_at", -1)])
    
    can_collect = True
    next_collect_time = None
    if last_claim:
        last_claim_time = datetime.fromisoformat(last_claim['claimed_at'].replace('Z', '+00:00'))
        time_since_claim = datetime.now(timezone.utc) - last_claim_time
        if time_since_claim.total_seconds() < 24 * 3600:
            can_collect = False
            next_collect_time = last_claim_time + timedelta(hours=24)
    
    text = f"""
👑 *VIP MEMBERSHIP PANEL*

╔══════════════════════════╗
║    ✨ *EXCLUSIVE VIP* ✨    ║
╚══════════════════════════╝

📅 Member Since: *{joined_at}*
📦 Daily Accounts: *{vip_daily_limit}*
🎯 Today's Stock: *{accounts_available}* accounts

━━━━━━━━━━━━━━━━━━━━
"""
    
    keyboard = []
    if accounts_available > 0:
        if can_collect:
            text += "\n✅ _Accounts ready! Click to collect._\n"
            keyboard.append([InlineKeyboardButton("📥 Collect VIP Accounts", callback_data="vip_collect")])
        else:
            hours_left = int((next_collect_time - datetime.now(timezone.utc)).total_seconds() / 3600)
            mins_left = int(((next_collect_time - datetime.now(timezone.utc)).total_seconds() % 3600) / 60)
            text += f"""
✅ _Already collected today!_
⏰ _Next: {hours_left}h {mins_left}m_
"""
    else:
        text += "\n⏳ _Waiting for daily distribution..._\n"
    
    keyboard.append([InlineKeyboardButton("🔙 Back to Menu", callback_data="back_to_menu")])
    
    await update.message.reply_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')


async def process_vip_purchase(query, telegram_id, context):
    """Show contact admin message for VIP purchase"""
    logger.info(f"VIP purchase button clicked by {telegram_id}")
    
    settings = await get_settings()
    vip_price_bdt = settings.get('vip_membership_price', 10000)
    
    # Check if already VIP
    existing_vip = await db.private_base.find_one({
        "$or": [{"telegram_id": telegram_id}, {"telegram_id": str(telegram_id)}, {"telegram_id": int(telegram_id)}]
    })
    
    logger.info(f"Existing VIP check result: {existing_vip}")
    
    if existing_vip:
        await query.message.reply_text(
            "👑 You're already a Private VIP Base member!",
            reply_markup=get_main_keyboard()
        )
        return
    
    text = f"""
👑 *PRIVATE VIP BASE*

━━━━━━━━━━━━━━━━━━━━
✨ *Exclusive Membership*
━━━━━━━━━━━━━━━━━━━━

🌟 Super High Quality Private Accounts
📦 Daily premium accounts
🔒 Exclusive VIP-only stock
💎 Priority support

━━━━━━━━━━━━━━━━━━━━
💰 *Price:* ৳ *{vip_price_bdt:,}* BDT
━━━━━━━━━━━━━━━━━━━━

📞 *To Purchase VIP Membership:*

Contact Admin: @OGM010

━━━━━━━━━━━━━━━━━━━━
_Send your Telegram ID to admin_
_Your ID:_ `{telegram_id}`
━━━━━━━━━━━━━━━━━━━━
"""
    
    keyboard = [
        [InlineKeyboardButton("📞 Contact Admin", url="https://t.me/OGM010")],
        [InlineKeyboardButton("🔙 Back", callback_data="back_to_menu")]
    ]
    
    await query.message.reply_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')
    logger.info(f"VIP contact message sent to {telegram_id}")


async def collect_private_vip_accounts(query, telegram_id, context):
    """Collect VIP member's daily accounts - ALL VIP members get SAME accounts"""
    today = datetime.now(timezone.utc).strftime('%Y-%m-%d')
    
    # Verify user is VIP member (handle both int and string telegram_id)
    vip_member = await db.private_base.find_one({
        "$or": [{"telegram_id": telegram_id}, {"telegram_id": str(telegram_id)}]
    }, {"_id": 0})
    if not vip_member:
        await query.message.reply_text(
            "❌ You're not a VIP member!",
            reply_markup=get_main_keyboard()
        )
        return
    
    # Check if already collected today
    last_claim = await db.private_vip_claims.find_one({
        "user_telegram_id": telegram_id
    }, sort=[("claimed_at", -1)])
    
    if last_claim:
        last_claim_time = datetime.fromisoformat(last_claim['claimed_at'].replace('Z', '+00:00'))
        time_since_claim = datetime.now(timezone.utc) - last_claim_time
        if time_since_claim.total_seconds() < 24 * 3600:
            hours_left = int((24 * 3600 - time_since_claim.total_seconds()) / 3600)
            mins_left = int(((24 * 3600 - time_since_claim.total_seconds()) % 3600) / 60)
            
            await query.message.reply_text(
                f"""
⏰ *Already Collected Today!*

━━━━━━━━━━━━━━━━━━━━
You've already collected your VIP accounts.

🕐 *Next collection in:* {hours_left}h {mins_left}m

Come back later! 👑
━━━━━━━━━━━━━━━━━━━━
""",
                reply_markup=get_main_keyboard(),
                parse_mode='Markdown'
            )
            return
    
    settings = await get_settings()
    vip_daily_limit = settings.get('vip_daily_limit', 5)
    
    # Check if VIP distribution exists for today (same accounts for all VIP members)
    vip_distribution = await db.vip_distributions.find_one({"date": today}, {"_id": 0})
    
    if not vip_distribution:
        # First VIP member collecting today - create distribution
        # Get random accounts from cloud stock
        pipeline = [
            {"$match": {"distributed": {"$ne": True}}},
            {"$sample": {"size": vip_daily_limit}},
            {"$project": {"_id": 0}}
        ]
        
        accounts = await db.cloud_stock.aggregate(pipeline).to_list(vip_daily_limit)
        
        if not accounts:
            await query.message.reply_text(
                """
📦 *No Accounts Available*

━━━━━━━━━━━━━━━━━━━━
Cloud Stock is empty!

Please wait for admin to upload accounts.
━━━━━━━━━━━━━━━━━━━━
""",
                reply_markup=get_main_keyboard(),
                parse_mode='Markdown'
            )
            return
        
        # Mark accounts as distributed to VIP base
        for acc in accounts:
            await db.cloud_stock.update_one(
                {"id": acc['id']},
                {"$set": {
                    "distributed": True,
                    "distributed_to": "vip_base",
                    "distributed_date": today
                }}
            )
        
        # Save VIP distribution for today
        await db.vip_distributions.insert_one({
            "id": generate_id(),
            "date": today,
            "accounts": accounts,
            "account_ids": [acc['id'] for acc in accounts],
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        
        vip_distribution = {"accounts": accounts}
    
    # Get accounts from distribution
    accounts = vip_distribution.get('accounts', [])
    
    if not accounts:
        await query.message.reply_text(
            "❌ No accounts available for VIP today.",
            reply_markup=get_main_keyboard()
        )
        return
    
    # Validate accounts with progress
    progress_msg = await query.message.reply_text(
        f"🔄 *Preparing your VIP accounts...*\n\n"
        f"📦 Accounts: {len(accounts)}",
        parse_mode='Markdown'
    )
    
    all_accounts = []
    valid_count = 0
    invalid_count = 0
    validations = {}
    total_credits = 0
    
    for i, acc in enumerate(accounts):
        try:
            file_content = base64.b64decode(acc['file_content'])
            cookie_text = file_content.decode('utf-8', errors='replace')
            
            validation = await validate_cookie_for_purchase(cookie_text)
            validations[acc['id']] = validation
            all_accounts.append(acc)
            
            if validation['valid']:
                valid_count += 1
                total_credits += validation.get('credits', 0)
            else:
                invalid_count += 1
        except Exception as e:
            logger.error(f"Error validating VIP account: {e}")
            all_accounts.append(acc)
            validations[acc['id']] = {'valid': False, 'error': str(e)[:30]}
            invalid_count += 1
    
    # Delete progress message
    try:
        await progress_msg.delete()
    except:
        pass
    
    # Record VIP claim
    await db.private_vip_claims.insert_one({
        "id": generate_id(),
        "user_telegram_id": telegram_id,
        "date": today,
        "accounts_count": len(all_accounts),
        "account_ids": [acc['id'] for acc in all_accounts],
        "valid_count": valid_count,
        "invalid_count": invalid_count,
        "claimed_at": datetime.now(timezone.utc).isoformat()
    })
    
    # Get user info for invoice
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    username = user.get('username', 'VIP Member') if user else 'VIP Member'
    
    # Generate invoice number
    invoice_num = generate_id()[:8].upper()
    
    # Beautiful attractive invoice message
    invoice_text = f"""
✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨

       👑 𝐏𝐑𝐈𝐕𝐀𝐓𝐄 𝐕𝐈𝐏 𝐁𝐀𝐒𝐄 👑
       
✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨

┏━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃     🎫 𝐃𝐀𝐈𝐋𝐘 𝐂𝐎𝐋𝐋𝐄𝐂𝐓𝐈𝐎𝐍     ┃
┗━━━━━━━━━━━━━━━━━━━━━━━━━┛

📋 𝐈𝐍𝐕𝐎𝐈𝐂𝐄: #{invoice_num}
📅 𝐃𝐚𝐭𝐞: {today}
⏰ 𝐓𝐢𝐦𝐞: {datetime.now(timezone.utc).strftime('%H:%M')} UTC

━━━━━━━━━━━━━━━━━━━━━━━━━

👤 𝐕𝐈𝐏 𝐌𝐞𝐦𝐛𝐞𝐫: @{username}
🆔 𝐈𝐃: {telegram_id}

━━━━━━━━━━━━━━━━━━━━━━━━━

📦 𝐓𝐎𝐃𝐀𝐘'𝐒 𝐃𝐄𝐋𝐈𝐕𝐄𝐑𝐘

   ┌─────────────────────┐
   │  ✅ Valid:    {valid_count:>3}     │
   │  ❌ Invalid:  {invalid_count:>3}     │
   │  💎 Credits: {total_credits:>7,} │
   └─────────────────────┘

━━━━━━━━━━━━━━━━━━━━━━━━━

🎁 𝐀𝐂𝐂𝐎𝐔𝐍𝐓𝐒 𝐈𝐍𝐂𝐋𝐔𝐃𝐄𝐃:
"""
    
    # Add account summaries with better formatting
    for i, acc in enumerate(all_accounts[:5], 1):
        val = validations.get(acc['id'], {})
        status = "✅" if val.get('valid') else "❌"
        email = acc.get('email', 'N/A')[:25]
        acc_credits = val.get('credits', 0)
        invoice_text += f"""
   {status} 𝐀𝐜𝐜𝐨𝐮𝐧𝐭 #{i}
      📧 {email}
      💎 {acc_credits:,} credits
"""
    
    if len(all_accounts) > 5:
        invoice_text += f"\n   📌 ...𝐚𝐧𝐝 {len(all_accounts) - 5} 𝐦𝐨𝐫𝐞 𝐚𝐜𝐜𝐨𝐮𝐧𝐭𝐬"
    
    invoice_text += f"""

━━━━━━━━━━━━━━━━━━━━━━━━━

⏰ 𝐍𝐞𝐱𝐭 𝐂𝐨𝐥𝐥𝐞𝐜𝐭𝐢𝐨𝐧: 24 𝐡𝐨𝐮𝐫𝐬

━━━━━━━━━━━━━━━━━━━━━━━━━

       🔐 𝐄𝐗𝐂𝐋𝐔𝐒𝐈𝐕𝐄 𝐕𝐈𝐏 𝐎𝐍𝐋𝐘 🔐
       
    𝐓𝐡𝐚𝐧𝐤 𝐲𝐨𝐮 𝐟𝐨𝐫 𝐛𝐞𝐢𝐧𝐠 𝐚 𝐕𝐈𝐏! 💎

✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨

📨 𝐂𝐨𝐨𝐤𝐢𝐞 𝐟𝐢𝐥𝐞𝐬 𝐢𝐧𝐜𝐨𝐦𝐢𝐧𝐠...
"""
    
    await query.message.reply_text(invoice_text, reply_markup=get_main_keyboard(), parse_mode='Markdown')
    
    # Send accounts with beautiful capture message
    import io
    for idx, acc in enumerate(all_accounts, 1):
        try:
            file_content = base64.b64decode(acc['file_content'])
            file_buffer = io.BytesIO(file_content)
            file_buffer.name = acc.get('filename', f"VIP_Account_{idx}.txt")
            
            validation = validations.get(acc['id'], {})
            
            # Beautiful capture message for each file
            if validation.get('valid'):
                capture_msg = f"""
✨✨✨✨✨✨✨✨✨✨✨✨✨✨

   👑 𝐕𝐈𝐏 𝐀𝐂𝐂𝐎𝐔𝐍𝐓 #{idx} 👑

✨✨✨✨✨✨✨✨✨✨✨✨✨✨

┏━━━━━━━━━━━━━━━━━━━━━┓
┃  ✅ 𝐒𝐓𝐀𝐓𝐔𝐒: 𝐀𝐂𝐓𝐈𝐕𝐄   ┃
┗━━━━━━━━━━━━━━━━━━━━━┛

👤 𝐔𝐬𝐞𝐫: {validation.get('username', 'N/A')}
📧 𝐄𝐦𝐚𝐢𝐥: {validation.get('email', 'N/A')}

━━━━━━━━━━━━━━━━━━━━━

🎯 𝐏𝐥𝐚𝐧: {validation.get('plan', 'Premium')}
💎 𝐂𝐫𝐞𝐝𝐢𝐭𝐬: {validation.get('credits', 0):,}/{validation.get('credits_total', 0):,}
📅 𝐁𝐢𝐥𝐥𝐢𝐧𝐠: {validation.get('next_billing', 'N/A')}

━━━━━━━━━━━━━━━━━━━━━

🔐 𝐄𝐗𝐂𝐋𝐔𝐒𝐈𝐕𝐄 𝐕𝐈𝐏 𝐀𝐂𝐂𝐎𝐔𝐍𝐓

✨✨✨✨✨✨✨✨✨✨✨✨✨✨
"""
            else:
                capture_msg = f"""
⚠️⚠️⚠️⚠️⚠️⚠️⚠️⚠️⚠️⚠️⚠️⚠️

   ⚠️ 𝐀𝐂𝐂𝐎𝐔𝐍𝐓 #{idx} ⚠️

━━━━━━━━━━━━━━━━━━━━━

❌ 𝐒𝐭𝐚𝐭𝐮𝐬: {validation.get('error', 'May be expired')}
📧 𝐄𝐦𝐚𝐢𝐥: {acc.get('email', 'N/A')}
🎯 𝐏𝐥𝐚𝐧: {acc.get('plan', 'N/A')}

━━━━━━━━━━━━━━━━━━━━━

𝐓𝐫𝐲 𝐭𝐡𝐞 𝐜𝐨𝐨𝐤𝐢𝐞.
𝐂𝐨𝐧𝐭𝐚𝐜𝐭 𝐬𝐮𝐩𝐩𝐨𝐫𝐭 𝐢𝐟 𝐧𝐨𝐭 𝐰𝐨𝐫𝐤𝐢𝐧𝐠.

⚠️⚠️⚠️⚠️⚠️⚠️⚠️⚠️⚠️⚠️⚠️⚠️
"""
            
            await context.bot.send_document(
                chat_id=query.message.chat_id,
                document=file_buffer,
                caption=capture_msg
            )
        except Exception as e:
            logger.error(f"Failed to send VIP account: {e}")
    
    # Notify admin
    try:
        admin_id = os.environ.get('ADMIN_TELEGRAM_ID', '1517013110')
        
        admin_notification = f"""
👑 *VIP COLLECTION*

━━━━━━━━━━━━━━━━━━━━
👤 @{username} (`{telegram_id}`)
📅 {today}
━━━━━━━━━━━━━━━━━━━━
📦 Accounts: *{len(all_accounts)}*
✅ Valid: *{valid_count}*
💎 Credits: *{format_credits(total_credits)}*
━━━━━━━━━━━━━━━━━━━━
"""
        
        await context.bot.send_message(
            chat_id=admin_id,
            text=admin_notification,
            parse_mode='Markdown'
        )
    except Exception as e:
        logger.error(f"Failed to send VIP admin notification: {e}")


async def collect_membership_accounts(query, telegram_id, context):
    """Collect daily membership accounts"""
    membership = await get_user_membership(telegram_id)
    
    if not membership:
        await query.message.reply_text(
            "❌ You don't have an active membership!",
            reply_markup=get_main_keyboard()
        )
        return
    
    # Check if membership is on hold
    if membership.get('on_hold', False):
        duo_amount = membership.get('duo_amount', 0)
        await query.message.reply_text(
            f"""
⏸️ *Membership On Hold*

━━━━━━━━━━━━━━━━━━━━
Your membership is currently on hold due to pending payment.

💰 Amount Due: *৳{duo_amount:.0f}*

━━━━━━━━━━━━━━━━━━━━
Please complete your payment to continue collecting accounts.

Click "💰 Deposit" to make payment.
""",
            reply_markup=get_main_keyboard(),
            parse_mode='Markdown'
        )
        return
    
    # Check if already collected today
    today = datetime.now(timezone.utc).strftime('%Y-%m-%d')
    last_claim = await db.membership_claims.find_one({
        "$or": [
            {"user_telegram_id": telegram_id},
            {"user_telegram_id": str(telegram_id)}
        ]
    }, sort=[("claimed_at", -1)])
    
    # Check for active bonus
    active_bonus = await db.bonuses.find_one({
        "date": today
    }, sort=[("created_at", -1)])
    
    # Check if user is admin
    admin_id = int(os.environ.get('ADMIN_TELEGRAM_ID', '1517013110'))
    is_admin = (telegram_id == admin_id or telegram_id == str(admin_id))
    
    # Check if already claimed bonus today (skip for admin)
    bonus_claim = None
    if not is_admin:
        bonus_claim = await db.bonus_claims.find_one({
            "$or": [
                {"user_telegram_id": telegram_id},
                {"user_telegram_id": str(telegram_id)}
            ],
            "date": today
        })
    
    is_bonus_collection = False
    bonus_amount = 0
    already_collected_today = False
    
    # Check if already collected regular accounts today
    if last_claim:
        last_claim_time = datetime.fromisoformat(last_claim['claimed_at'].replace('Z', '+00:00'))
        time_since_claim = datetime.now(timezone.utc) - last_claim_time
        if time_since_claim.total_seconds() < 24 * 3600:
            already_collected_today = True
    
    # Determine what type of collection this is
    if already_collected_today:
        # Already collected regular accounts today
        # Admin can always collect bonus if active, normal users need bonus_claim check
        if active_bonus and (is_admin or not bonus_claim):
            # Bonus available and (admin OR not claimed yet) - allow bonus collection
            is_bonus_collection = True
            bonus_amount = active_bonus.get('amount', 0)
        else:
            # No bonus available or already claimed (for non-admin)
            if last_claim:
                last_claim_time = datetime.fromisoformat(last_claim['claimed_at'].replace('Z', '+00:00'))
                time_since_claim = datetime.now(timezone.utc) - last_claim_time
                hours_left = int((24 * 3600 - time_since_claim.total_seconds()) / 3600)
                mins_left = int(((24 * 3600 - time_since_claim.total_seconds()) % 3600) / 60)
            else:
                hours_left = 24
                mins_left = 0
            
            # Show different message if bonus already claimed
            if bonus_claim:
                extra_msg = "\n\n✅ _You've already claimed today's bonus!_"
            else:
                extra_msg = ""
            
            await query.message.reply_text(
                f"""
⏰ *Already Collected Today!*

━━━━━━━━━━━━━━━━━━━━
You've already collected your daily accounts.

🕐 *Next collection in:* {hours_left}h {mins_left}m

Come back later! 😊{extra_msg}
━━━━━━━━━━━━━━━━━━━━
""",
                reply_markup=get_main_keyboard(),
                parse_mode='Markdown'
            )
            return
    else:
        # Haven't collected regular accounts today
        # Check if trying to claim bonus without regular claim first
        if bonus_claim:
            # Already claimed bonus but not regular - this shouldn't happen normally
            # Allow regular collection
            pass
    
    settings = await get_settings()
    daily_limit = settings.get('daily_accounts_limit', 5)
    logger.info(f"[Membership] Daily limit from settings: {daily_limit}")
    
    # If bonus collection, use bonus amount instead
    if is_bonus_collection:
        daily_limit = bonus_amount
        logger.info(f"[Membership] Bonus collection, using amount: {daily_limit}")
    
    base_id = membership['base_id']
    
    # Get today's date for distribution
    today = datetime.now(timezone.utc).strftime('%Y-%m-%d')
    
    # For bonus collection, we need different accounts from regular distribution
    if is_bonus_collection:
        # Get fresh random accounts for bonus from cloud_stock
        pipeline = [
            {"$match": {"sold": False}},
            {"$sample": {"size": daily_limit}},
            {"$project": {"_id": 0}}
        ]
        
        accounts = await db.cloud_stock.aggregate(pipeline).to_list(daily_limit)
        
        if not accounts:
            await query.message.reply_text(
                "❌ No cloud stock available for bonus!",
                reply_markup=get_main_keyboard()
            )
            return
    else:
        # Check if this base already has accounts distributed today
        base_distribution = await db.base_distributions.find_one({
            "base_id": base_id,
            "distribution_date": today
        })
        
        if base_distribution:
            # Base already has accounts for today - give same accounts to this member
            accounts = base_distribution.get('accounts', [])
            logger.info(f"Using existing distribution for base {base_id}: {len(accounts)} accounts")
        else:
            # No distribution yet - create new distribution for this base
            # Get random accounts from cloud_stock (mix of high and low credits)
            pipeline = [
                {"$match": {"sold": False}},
                {"$sample": {"size": daily_limit * 3}},  # Get more for better mix
                {"$project": {"_id": 0}}
            ]
            
            all_available = await db.cloud_stock.aggregate(pipeline).to_list(daily_limit * 3)
            
            if not all_available:
                await query.message.reply_text(
                    """
📦 *No Accounts Available*

━━━━━━━━━━━━━━━━━━━━
Stock is currently empty!

Please wait for admin to upload new accounts or contact support.
━━━━━━━━━━━━━━━━━━━━
""",
                    reply_markup=get_main_keyboard(),
                    parse_mode='Markdown'
                )
                return
            
            # Sort by credits to mix high and low
            all_available.sort(key=lambda x: x.get('credits', 0))
            
            # Select accounts - mix high and low credits
            accounts = []
            if len(all_available) <= daily_limit:
                accounts = all_available
            else:
                # Take some from high, some from low, some from middle
                high_credit = all_available[-len(all_available)//3:]  # Top 1/3
                low_credit = all_available[:len(all_available)//3]    # Bottom 1/3
                mid_credit = all_available[len(all_available)//3:-len(all_available)//3]  # Middle
                
                # Randomly pick from each group
                import random
                random.shuffle(high_credit)
                random.shuffle(low_credit)
                random.shuffle(mid_credit)
                
                # Mix them up - prioritize variety
                mixed = []
                sources = [high_credit, mid_credit, low_credit]
                idx = 0
                while len(mixed) < daily_limit and any(sources):
                    source = sources[idx % 3]
                    if source:
                        mixed.append(source.pop())
                    idx += 1
                    # Remove empty sources
                    sources = [s for s in sources if s]
                
                accounts = mixed[:daily_limit]
            
            if not accounts:
                await query.message.reply_text(
                    "❌ No accounts available for distribution today.",
                    reply_markup=get_main_keyboard()
                )
                return
            
            # Mark accounts as distributed to this base (not sold yet - base members share)
            for acc in accounts:
                await db.cloud_stock.update_one(
                    {"id": acc['id']},
                    {"$set": {
                        "distributed_to_base": base_id,
                        "distribution_date": today
                    }}
                )
            
            # Save base distribution record
            await db.base_distributions.insert_one({
                "id": generate_id(),
                "base_id": base_id,
                "distribution_date": today,
                "accounts": accounts,
                "account_ids": [acc['id'] for acc in accounts],
                "created_at": datetime.now(timezone.utc).isoformat()
            })
            
            logger.info(f"Created new distribution for base {base_id}: {len(accounts)} accounts")
    
    if not accounts:
        await query.message.reply_text(
            "❌ No accounts available for collection today.",
            reply_markup=get_main_keyboard()
        )
        return
    
    # Send accounts WITHOUT validation - each with a "Check Account" button
    import io
    
    # Calculate total credits from stored data
    total_credits = sum(acc.get('credits', 0) for acc in accounts)
    
    # Show summary first
    success_text = f"""
✅ *Accounts Ready for Collection!*

━━━━━━━━━━━━━━━━━━━━
📦 Total Accounts: *{len(accounts)}*
💎 Total Credits: *{format_credits(total_credits)}*
🏷️ Base: *#{base_id}*
📅 Date: *{today}*
━━━━━━━━━━━━━━━━━━━━

📤 Sending your accounts...
Each account has a *Check Account* button to verify status.

⏰ Next collection in *24 hours*
"""
    
    await query.message.reply_text(success_text, reply_markup=get_main_keyboard(), parse_mode='Markdown')
    
    logger.info(f"[Membership] Sending {len(accounts)} accounts to user {telegram_id} without pre-validation")
    
    # Send each account with inline check button
    for acc in accounts:
        try:
            file_content = base64.b64decode(acc['file_content'])
            file_buffer = io.BytesIO(file_content)
            file_buffer.name = acc.get('filename', f"{acc.get('plan', 'Freepik')}.txt")
            
            # Initial caption - unchecked status (simple format)
            caption = f"""
🍪 *Account Delivered*
⏳ Status: *Unchecked*

_Click the Check Account button to verify account status._
"""
            
            # Inline button to check account
            keyboard = InlineKeyboardMarkup([
                [InlineKeyboardButton("🔍 Check Account", callback_data=f"check_acc_{acc['id']}")]
            ])
            
            await context.bot.send_document(
                chat_id=query.message.chat_id,
                document=file_buffer,
                caption=caption,
                parse_mode='Markdown',
                reply_markup=keyboard
            )
            await asyncio.sleep(0.3)  # Small delay between sends
        except Exception as e:
            logger.error(f"Failed to send membership account: {e}")
    
    # Record this member's claim
    if is_bonus_collection:
        # Record bonus claim
        await db.bonus_claims.insert_one({
            "id": generate_id(),
            "user_telegram_id": telegram_id,
            "date": today,
            "accounts_count": len(accounts),
            "account_ids": [acc['id'] for acc in accounts],
            "claimed_at": datetime.now(timezone.utc).isoformat()
        })
    else:
        # Record regular claim
        await db.membership_claims.insert_one({
            "id": generate_id(),
            "user_telegram_id": telegram_id,
            "base_id": base_id,
            "accounts_count": len(accounts),
            "account_ids": [acc['id'] for acc in accounts],
            "claimed_at": datetime.now(timezone.utc).isoformat()
        })


async def handle_check_account_callback(query, data, context):
    """Handle the Check Account button callback for membership accounts"""
    import asyncio
    
    account_id = data.replace("check_acc_", "")
    
    # Show checking status in popup
    await query.answer("🔄 Checking account...", show_alert=False)
    
    # Update caption to show "Checking..." status
    try:
        checking_caption = """
🍪 *Account Delivered*
⏳ Status: *Checking...*

_Please wait while we verify the account._
"""
        await query.message.edit_caption(
            caption=checking_caption,
            parse_mode='Markdown',
            reply_markup=None  # Remove button while checking
        )
    except Exception as e:
        logger.error(f"Error updating to checking status: {e}")
    
    try:
        # Find the account in cloud_stock
        account = await db.cloud_stock.find_one({"id": account_id}, {"_id": 0})
        
        if not account:
            # Try regular stock
            account = await db.stock.find_one({"id": account_id}, {"_id": 0})
        
        if not account:
            await query.message.edit_caption(
                caption="❌ Account not found in database!",
                parse_mode='Markdown'
            )
            return
        
        # Get the cookie content and validate
        file_content = base64.b64decode(account['file_content'])
        cookie_text = file_content.decode('utf-8', errors='replace')
        
        # Validate the cookie (with retry)
        validation = await validate_cookie_for_purchase(cookie_text, retry_count=2)
        
        # Build the updated caption based on validation result
        if validation['valid']:
            # Valid account - show full capture details
            country_flags = {
                "US": "🇺🇸", "GB": "🇬🇧", "CA": "🇨🇦", "AU": "🇦🇺", "DE": "🇩🇪", "FR": "🇫🇷",
                "ES": "🇪🇸", "IT": "🇮🇹", "BR": "🇧🇷", "MX": "🇲🇽", "IN": "🇮🇳", "JP": "🇯🇵",
                "KR": "🇰🇷", "TR": "🇹🇷", "NL": "🇳🇱", "PL": "🇵🇱", "TH": "🇹🇭", "VN": "🇻🇳",
                "PH": "🇵🇭", "ID": "🇮🇩", "MY": "🇲🇾", "SG": "🇸🇬", "AE": "🇦🇪", "SA": "🇸🇦"
            }
            
            country_code = validation.get('country', 'N/A')
            country_flag = country_flags.get(country_code.upper() if country_code else '', '🌍')
            
            credits = validation.get('credits', account.get('credits', 0))
            credits_total = validation.get('credits_total', 0)
            if credits_total > 0:
                credits_str = f"{credits:,}/{credits_total:,}"
            else:
                credits_str = f"{credits:,}"
            
            # Payment info
            payment_info = ""
            payment_brand = validation.get('payment_brand', 'N/A')
            card_last4 = validation.get('card_last4', '')
            if payment_brand and payment_brand != 'N/A':
                if card_last4:
                    payment_info = f"💳 Payment: {payment_brand} ****{card_last4}"
                else:
                    payment_info = f"💳 Payment: {payment_brand}"
            
            new_caption = f"""
✅ *Status: ACTIVE*

👤 User: *{validation.get('username', 'N/A')}*
📧 Email: `{validation.get('email', account.get('email', 'N/A'))}`
🎯 Plan: *{validation.get('plan', account.get('plan', 'N/A'))}*
{country_flag} Country: *{country_code}*
━━━━━━━━━━━━━━━━━━━━
💎 Credits: *{credits_str}*
📅 Next Billing: *{validation.get('next_billing', 'N/A')}*
{payment_info}
━━━━━━━━━━━━━━━━━━━━
✅ *Verified Premium Account*
"""
        else:
            # Invalid account
            new_caption = f"""
⚠️ *Invalid/Expired Account*

━━━━━━━━━━━━━━━━━━━━
📧 Email: `{account.get('email', 'N/A')}`
🎯 Plan: *{account.get('plan', 'N/A')}*
💎 Credits: *{format_credits(account.get('credits', 0))}*
━━━━━━━━━━━━━━━━━━━━
❌ Status: _{validation.get('error', 'Unknown error')}_

_Please try the cookie manually. It may work with manual login._
"""
        
        # Update the message caption (remove the check button)
        try:
            await query.message.edit_caption(
                caption=new_caption,
                parse_mode='Markdown',
                reply_markup=None  # Remove the check button after checking
            )
        except Exception as e:
            logger.error(f"Error updating caption: {e}")
            await query.answer(f"✅ Check complete! Status: {'Valid' if validation['valid'] else 'Invalid'}", show_alert=True)
        
    except Exception as e:
        logger.error(f"Error checking account {account_id}: {e}")
        await query.answer(f"❌ Error: {str(e)[:50]}", show_alert=True)


# ============== SELLER PRODUCT APPROVAL HANDLERS ==============

async def handle_product_approval_telegram(query, product_id: str, approved: bool):
    """Handle product approval/rejection from Telegram"""
    try:
        product = await db.seller_products.find_one({"id": product_id})
        if not product:
            await query.answer("❌ Product not found!", show_alert=True)
            return
        
        if product.get("approval_status") != "pending":
            await query.answer("⚠️ Product already processed!", show_alert=True)
            return
        
        if approved:
            # Approve the product
            await db.seller_products.update_one(
                {"id": product_id},
                {"$set": {
                    "is_active": True,
                    "approval_status": "approved",
                    "approved_at": datetime.now(timezone.utc).isoformat()
                }}
            )
            
            # If there's a pending category, approve it
            if product.get("pending_category"):
                existing = await db.store_categories.find_one({
                    "name": {"$regex": f"^{product['pending_category']}$", "$options": "i"}
                })
                if not existing:
                    cat_id = generate_id()
                    slug = re.sub(r'[^a-zA-Z0-9]+', '-', product['pending_category'].lower()).strip('-')
                    await db.store_categories.insert_one({
                        "id": cat_id,
                        "name": product['pending_category'],
                        "slug": slug,
                        "description": f"Category suggested by {product.get('shop_name', 'seller')}",
                        "icon": "tag",
                        "color": "emerald",
                        "is_active": True,
                        "order": 99,
                        "created_at": datetime.now(timezone.utc).isoformat()
                    })
                
                await db.pending_categories.update_one(
                    {"name": product['pending_category'], "status": "pending"},
                    {"$set": {"status": "approved", "approved_at": datetime.now(timezone.utc).isoformat()}}
                )
            
            # Update the message
            await query.message.edit_text(
                f"✅ *Product Approved!*\n\n"
                f"📦 {product['name']}\n"
                f"🏪 Seller: {product['shop_name']}\n"
                f"💰 Price: ৳{product['price']}\n\n"
                f"_Product is now live on the store._",
                parse_mode='Markdown'
            )
            
            # Notify seller if they have telegram
            try:
                seller = await db.sellers.find_one({"id": product['seller_id']})
                if seller:
                    seller_user = await db.users.find_one({"id": seller['user_id']})
                    if not seller_user:
                        seller_user = await db.store_users.find_one({"id": seller['user_id']})
                    
                    if seller_user and seller_user.get('telegram_id'):
                        admin_bot = get_bot()
                        if admin_bot:
                            await admin_bot.send_message(
                                chat_id=seller_user['telegram_id'],
                                text=f"✅ *Product Approved!*\n\n"
                                     f"Your product *{product['name']}* has been approved and is now live!\n\n"
                                     f"🔗 Store: /s/{seller['shop_slug']}",
                                parse_mode='Markdown'
                            )
            except Exception as e:
                logger.error(f"Failed to notify seller: {e}")
            
            await query.answer("✅ Product approved!", show_alert=True)
        
    except Exception as e:
        logger.error(f"Error approving product: {e}")
        await query.answer(f"❌ Error: {str(e)[:50]}", show_alert=True)


async def handle_product_rejection_telegram(product_id: str, reason: str, query=None):
    """Handle product rejection from Telegram"""
    try:
        product = await db.seller_products.find_one({"id": product_id})
        if not product:
            return False
        
        await db.seller_products.update_one(
            {"id": product_id},
            {"$set": {
                "is_active": False,
                "approval_status": "rejected",
                "rejection_reason": reason,
                "rejected_at": datetime.now(timezone.utc).isoformat()
            }}
        )
        
        # Reject the pending category too
        if product.get("pending_category"):
            await db.pending_categories.update_one(
                {"name": product['pending_category'], "status": "pending"},
                {"$set": {"status": "rejected", "rejected_at": datetime.now(timezone.utc).isoformat()}}
            )
        
        # Notify seller if they have telegram
        try:
            seller = await db.sellers.find_one({"id": product['seller_id']})
            if seller:
                seller_user = await db.users.find_one({"id": seller['user_id']})
                if not seller_user:
                    seller_user = await db.store_users.find_one({"id": seller['user_id']})
                
                if seller_user and seller_user.get('telegram_id'):
                    admin_bot = get_bot()
                    if admin_bot:
                        reason_text = f"\n\n📝 Reason: {reason}" if reason else ""
                        await admin_bot.send_message(
                            chat_id=seller_user['telegram_id'],
                            text=f"❌ *Product Rejected*\n\n"
                                 f"Your product *{product['name']}* was not approved.{reason_text}\n\n"
                                 f"Please review and resubmit if needed.",
                            parse_mode='Markdown'
                        )
        except Exception as e:
            logger.error(f"Failed to notify seller: {e}")
        
        return True
        
    except Exception as e:
        logger.error(f"Error rejecting product: {e}")
        return False


# ============== ADMIN BOT PANEL HANDLERS ==============

async def handle_admin_callback(query, telegram_id, data, context):
    """Handle admin panel callbacks"""
    
    if data == "admin_close":
        await query.message.edit_text("👋 Admin panel closed.")
        return
    
    elif data == "admin_users":
        await show_admin_users_menu(query, context)
    
    elif data == "admin_balance":
        await show_admin_balance_menu(query, context)
    
    elif data == "admin_membership":
        await show_admin_membership_menu(query, context)
    
    elif data == "admin_manage_bases":
        await show_admin_bases_menu(query, context)
    
    elif data == "admin_private_base":
        await show_private_base_menu(query, context)
    
    elif data == "admin_add_private_member":
        context.user_data['admin_action'] = 'add_private_member'
        await query.message.reply_text("👑 *Add Private VIP Member*\n\nEnter Telegram ID:", parse_mode='Markdown')
    
    elif data.startswith("admin_remove_private_"):
        user_id = data.replace("admin_remove_private_", "")
        await remove_private_member(query, user_id)
    
    elif data == "admin_set_vip_limit":
        context.user_data['admin_action'] = 'set_vip_limit'
        await query.message.reply_text("📦 *Set VIP Daily Limit*\n\nEnter number of accounts per VIP member per day:", parse_mode='Markdown')
    
    elif data == "admin_set_vip_price":
        context.user_data['admin_action'] = 'set_vip_price'
        await query.message.reply_text("💰 *Set VIP Price*\n\nEnter VIP membership price in BDT:", parse_mode='Markdown')
    
    elif data == "admin_list_private_members":
        await show_all_vip_members(query, context)
    
    elif data.startswith("admin_view_base_"):
        base_id = int(data.replace("admin_view_base_", ""))
        await show_base_members(query, context, base_id)
    
    elif data.startswith("admin_move_member_"):
        parts = data.replace("admin_move_member_", "").split("_")
        user_id = parts[0]
        context.user_data['admin_action'] = 'move_member'
        context.user_data['move_member_id'] = user_id
        await query.message.reply_text(f"🔄 *Move Member*\n\nEnter new base number for user `{user_id}`:\n\n_(e.g., 1, 2, 3...)_", parse_mode='Markdown')
    
    elif data.startswith("admin_remove_member_"):
        user_id = data.replace("admin_remove_member_", "")
        await remove_member_from_base(query, user_id)
    
    elif data == "admin_stock":
        await show_admin_stock_menu(query, context)
    
    elif data == "admin_broadcast":
        await start_broadcast(query, context)
    
    elif data == "admin_stats":
        await show_admin_stats(query)
    
    elif data == "admin_settings":
        await show_admin_settings_menu(query, context)
    
    elif data == "admin_back":
        await show_admin_main_menu(query)
    
    # User management actions
    elif data == "admin_search_user":
        context.user_data['admin_action'] = 'search_user'
        await query.message.reply_text("🔍 *Search User*\n\nEnter Telegram ID or @username:", parse_mode='Markdown')
    
    elif data == "admin_list_users":
        await list_all_users(query)
    
    elif data == "admin_list_resellers":
        await list_resellers(query)
    
    elif data == "admin_toggle_reseller":
        context.user_data['admin_action'] = 'toggle_reseller'
        await query.message.reply_text("🏪 *Toggle Reseller*\n\nEnter user's Telegram ID:", parse_mode='Markdown')
    
    # Balance actions
    elif data == "admin_add_balance":
        context.user_data['admin_action'] = 'add_balance'
        await query.message.reply_text("➕ *Add Balance*\n\nFormat: `user_id amount`\nExample: `1234567890 500`", parse_mode='Markdown')
    
    elif data == "admin_remove_balance":
        context.user_data['admin_action'] = 'remove_balance'
        await query.message.reply_text("➖ *Remove Balance*\n\nFormat: `user_id amount`\nExample: `1234567890 200`", parse_mode='Markdown')
    
    elif data == "admin_set_balance":
        context.user_data['admin_action'] = 'set_balance'
        await query.message.reply_text("💵 *Set Balance*\n\nFormat: `user_id amount`\nExample: `1234567890 1000`", parse_mode='Markdown')
    
    # Membership actions
    elif data == "admin_give_membership":
        context.user_data['admin_action'] = 'give_membership'
        await query.message.reply_text(
            "🎫 *Give Membership (Duo Plan)*\n\n"
            "Format: `user_id days amount repay_days`\n\n"
            "Example: `1234567890 7 3000 3`\n"
            "_(7 days access, ৳3000 due, pay within 3 days)_\n\n"
            "Or for FREE: `user_id days 0 0`",
            parse_mode='Markdown'
        )
    
    elif data == "admin_remove_membership":
        context.user_data['admin_action'] = 'remove_membership'
        await query.message.reply_text("❌ *Remove Membership*\n\nEnter user's Telegram ID:", parse_mode='Markdown')
    
    elif data == "admin_list_members":
        await list_members(query)
    
    elif data == "admin_hold_membership":
        context.user_data['admin_action'] = 'hold_membership'
        await query.message.reply_text("⏸️ *Hold/Unhold Membership*\n\nEnter user's Telegram ID:", parse_mode='Markdown')
    
    # Support & Payment management
    elif data == "admin_support":
        await show_admin_support_menu(query, context)
    
    elif data == "admin_payment":
        await show_admin_payment_menu(query, context)
    
    elif data == "admin_set_telegram":
        context.user_data['admin_action'] = 'set_telegram_support'
        await query.message.reply_text("📱 *Set Telegram Support*\n\nEnter username (without @):", parse_mode='Markdown')
    
    elif data == "admin_set_whatsapp":
        context.user_data['admin_action'] = 'set_whatsapp_support'
        await query.message.reply_text("📞 *Set WhatsApp*\n\nEnter phone number:", parse_mode='Markdown')
    
    elif data == "admin_set_facebook":
        context.user_data['admin_action'] = 'set_facebook_support'
        await query.message.reply_text("📘 *Set Facebook*\n\nEnter Facebook page/profile link:", parse_mode='Markdown')
    
    elif data == "admin_set_deposit_agent":
        context.user_data['admin_action'] = 'set_deposit_agent'
        await query.message.reply_text("💰 *Set Deposit Agent*\n\nEnter the Telegram username (without @) for deposit payments:\n\n_Users will be redirected to this agent for deposits._", parse_mode='Markdown')
    
    elif data == "admin_add_payment":
        context.user_data['admin_action'] = 'add_payment_method'
        await query.message.reply_text("💳 *Add Payment Method*\n\nFormat: `name|number`\n\nExample: `bKash Personal|01712345678`", parse_mode='Markdown')
    
    elif data == "admin_list_payments":
        await list_payment_methods(query)
    
    elif data.startswith("admin_remove_payment_"):
        index = int(data.split("_")[3])
        await remove_payment_method(query, index)
    
    # Stock actions
    elif data == "admin_check_stock":
        await check_stock_status(query)
    
    elif data == "admin_set_price":
        await show_stock_list_for_pricing(query, context, 0)
    
    elif data.startswith("admin_stock_page_"):
        page = int(data.split("_")[3])
        await show_stock_list_for_pricing(query, context, page)
    
    elif data.startswith("admin_price_"):
        stock_id = data.replace("admin_price_", "")
        context.user_data['admin_action'] = 'set_stock_price'
        context.user_data['admin_stock_id'] = stock_id
        stock = await db.stock.find_one({"id": stock_id}, {"_id": 0, "file_content": 0})
        if stock:
            current_price = stock.get('custom_price_bdt', 'Auto')
            await query.message.reply_text(
                f"💲 *Set Price*\n\n📧 {stock.get('email', 'N/A')}\n💎 {stock.get('credits', 0):,} credits\n📋 {stock.get('plan', 'N/A')}\n💰 Current: *{current_price}*\n\nEnter new price in BDT:",
                parse_mode='Markdown'
            )
    
    elif data == "admin_cloud_stock":
        await check_cloud_stock(query)
    
    # Broadcast actions
    elif data == "admin_broadcast_all":
        context.user_data['admin_action'] = 'broadcast_all'
        await query.message.reply_text("📢 *Broadcast to ALL Users*\n\nType your message:", parse_mode='Markdown')
    
    elif data == "admin_broadcast_members":
        context.user_data['admin_action'] = 'broadcast_members'
        await query.message.reply_text("📢 *Broadcast to Members*\n\nType your message:", parse_mode='Markdown')
    
    # Settings actions
    elif data == "admin_set_daily_limit":
        context.user_data['admin_action'] = 'set_daily_limit'
        await query.message.reply_text("📦 *Set Daily Limit*\n\nEnter number (e.g., `5`):", parse_mode='Markdown')
    
    elif data == "admin_set_exchange":
        context.user_data['admin_action'] = 'set_exchange'
        await query.message.reply_text("💱 *Set Exchange Rate*\n\nEnter rate (e.g., `120`):", parse_mode='Markdown')

async def show_admin_main_menu(query):
    """Show main admin menu"""
    total_users = await db.users.count_documents({})
    total_stock = await db.stock.count_documents({"sold": False})
    pending_deposits = await db.deposits.count_documents({"status": "pending"})
    active_members = await db.memberships.count_documents({"is_active": True})
    
    text = f"""
🔐 *ADMIN CONTROL PANEL*

📊 *Quick Stats:*
👥 Users: *{total_users}* | 📦 Stock: *{total_stock}*
💰 Pending: *{pending_deposits}* | 🎫 Members: *{active_members}*

Select an option:
"""
    await query.message.edit_text(text, reply_markup=get_admin_keyboard(), parse_mode='Markdown')

async def show_admin_users_menu(query, context):
    keyboard = [
        [InlineKeyboardButton("🔍 Search User", callback_data="admin_search_user")],
        [InlineKeyboardButton("📋 List Users", callback_data="admin_list_users")],
        [InlineKeyboardButton("🏪 List Resellers", callback_data="admin_list_resellers")],
        [InlineKeyboardButton("🔄 Toggle Reseller", callback_data="admin_toggle_reseller")],
        [InlineKeyboardButton("🔙 Back", callback_data="admin_back")]
    ]
    await query.message.edit_text("👥 *User Management*", reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def show_admin_balance_menu(query, context):
    keyboard = [
        [InlineKeyboardButton("➕ Add Balance", callback_data="admin_add_balance")],
        [InlineKeyboardButton("➖ Remove Balance", callback_data="admin_remove_balance")],
        [InlineKeyboardButton("💵 Set Balance", callback_data="admin_set_balance")],
        [InlineKeyboardButton("🔙 Back", callback_data="admin_back")]
    ]
    await query.message.edit_text("💰 *Balance Management*", reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def show_admin_membership_menu(query, context):
    keyboard = [
        [InlineKeyboardButton("🎁 Give Membership (Duo)", callback_data="admin_give_membership")],
        [InlineKeyboardButton("⏸️ Hold/Unhold", callback_data="admin_hold_membership")],
        [InlineKeyboardButton("❌ Remove Membership", callback_data="admin_remove_membership")],
        [InlineKeyboardButton("📋 List Members", callback_data="admin_list_members")],
        [InlineKeyboardButton("🏷️ Manage Bases", callback_data="admin_manage_bases")],
        [InlineKeyboardButton("👑 Private VIP Base", callback_data="admin_private_base")],
        [InlineKeyboardButton("🔙 Back", callback_data="admin_back")]
    ]
    await query.message.edit_text("🎫 *Membership Management*\n\n_Duo = Pay Later Plan_", reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')


async def show_private_base_menu(query, context):
    """Show Private VIP Base management menu"""
    # Get private base members
    private_members = await db.private_base.find({}, {"_id": 0}).to_list(100)
    
    # Get settings for VIP daily limit and price
    settings = await get_settings()
    vip_daily_limit = settings.get('vip_daily_limit', 5)
    vip_price = settings.get('vip_membership_price', 10000)
    
    # Get available cloud stock count
    available_stock = await db.cloud_stock.count_documents({"distributed": {"$ne": True}})
    
    # Check today's VIP distribution
    today = datetime.now(timezone.utc).strftime('%Y-%m-%d')
    vip_dist = await db.vip_distributions.find_one({"date": today}, {"_id": 0})
    today_accounts = len(vip_dist.get('accounts', [])) if vip_dist else 0
    
    text = f"""
👑 *PRIVATE VIP BASE*

━━━━━━━━━━━━━━━━━━━━
📊 *Stats:*
• Members: *{len(private_members)}*
• Daily Limit: *{vip_daily_limit}* accounts
• Price: *৳{vip_price:,}*
• Cloud Stock: *{available_stock}*
• Today's Dist: *{today_accounts}* accounts
━━━━━━━━━━━━━━━━━━━━

"""
    
    if private_members:
        text += "*Members:*\n"
        for i, member in enumerate(private_members[:10], 1):
            user = await db.users.find_one({"telegram_id": member['telegram_id']}, {"_id": 0})
            username = user.get('username', 'Unknown') if user else 'Unknown'
            added_by = "💰" if member.get('added_by') == 'purchase' else "👤"
            text += f"{i}. {added_by} @{username} (`{member['telegram_id']}`)\n"
        if len(private_members) > 10:
            text += f"_...and {len(private_members) - 10} more_\n"
        text += "\n_💰 = Purchased, 👤 = Added by admin_"
    else:
        text += "_No VIP members yet._\n"
    
    keyboard = [
        [InlineKeyboardButton("➕ Add Member", callback_data="admin_add_private_member")],
        [InlineKeyboardButton(f"📦 Daily Limit ({vip_daily_limit})", callback_data="admin_set_vip_limit"),
         InlineKeyboardButton(f"💰 Price (৳{vip_price:,})", callback_data="admin_set_vip_price")],
        [InlineKeyboardButton("👥 View All Members", callback_data="admin_list_private_members")],
        [InlineKeyboardButton("🔙 Back", callback_data="admin_membership")]
    ]
    
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')


async def remove_private_member(query, user_id):
    """Remove user from private base"""
    try:
        # Try both int and string versions
        user_id_int = int(user_id)
        user_id_str = str(user_id)
        
        # Try to delete with both formats
        result = await db.private_base.delete_one({
            "$or": [
                {"telegram_id": user_id_int},
                {"telegram_id": user_id_str}
            ]
        })
        
        if result.deleted_count > 0:
            await query.message.reply_text(f"✅ User `{user_id}` removed from Private VIP Base.", parse_mode='Markdown')
        else:
            await query.message.reply_text(f"❌ User `{user_id}` not found in Private Base.", parse_mode='Markdown')
    except Exception as e:
        await query.message.reply_text(f"❌ Error: {str(e)}")


async def show_all_vip_members(query, context):
    """Show all VIP members with remove buttons"""
    private_members = await db.private_base.find({}, {"_id": 0}).to_list(100)
    
    if not private_members:
        keyboard = [[InlineKeyboardButton("🔙 Back", callback_data="admin_private_base")]]
        await query.message.edit_text(
            "👑 *VIP Members*\n\n_No VIP members yet._",
            reply_markup=InlineKeyboardMarkup(keyboard),
            parse_mode='Markdown'
        )
        return
    
    text = f"""
👑 *ALL VIP MEMBERS*

━━━━━━━━━━━━━━━━━━━━
Total: *{len(private_members)}* members
━━━━━━━━━━━━━━━━━━━━

"""
    
    keyboard = []
    for member in private_members:
        user = await db.users.find_one({"telegram_id": member['telegram_id']}, {"_id": 0})
        username = user.get('username', 'Unknown') if user else 'Unknown'
        added_by = "💰" if member.get('added_by') == 'purchase' else "👤"
        joined = member.get('joined_at', 'N/A')[:10]
        
        text += f"{added_by} @{username} - `{member['telegram_id']}`\n   └─ Joined: {joined}\n\n"
        
        keyboard.append([
            InlineKeyboardButton(f"❌ Remove @{username}", callback_data=f"admin_remove_private_{member['telegram_id']}")
        ])
    
    keyboard.append([InlineKeyboardButton("🔙 Back", callback_data="admin_private_base")])
    
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')


async def show_admin_bases_menu(query, context):
    """Show all bases with member counts"""
    # Get all active memberships grouped by base
    pipeline = [
        {"$match": {"is_active": True}},
        {"$group": {"_id": "$base_id", "count": {"$sum": 1}}},
        {"$sort": {"_id": 1}}
    ]
    
    bases = await db.memberships.aggregate(pipeline).to_list(100)
    
    if not bases:
        keyboard = [[InlineKeyboardButton("🔙 Back", callback_data="admin_membership")]]
        await query.message.edit_text(
            "🏷️ *Base Management*\n\n_No active bases found._",
            reply_markup=InlineKeyboardMarkup(keyboard),
            parse_mode='Markdown'
        )
        return
    
    text = """
🏷️ *BASE MANAGEMENT*

━━━━━━━━━━━━━━━━━━━━
Select a base to view members:
━━━━━━━━━━━━━━━━━━━━

"""
    
    keyboard = []
    for base in bases:
        base_id = base['_id'] or 1
        count = base['count']
        keyboard.append([InlineKeyboardButton(f"🏷️ Base #{base_id} ({count} members)", callback_data=f"admin_view_base_{base_id}")])
        text += f"• *Base #{base_id}:* {count} members\n"
    
    keyboard.append([InlineKeyboardButton("🔙 Back", callback_data="admin_membership")])
    
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')


async def show_base_members(query, context, base_id):
    """Show all members in a specific base"""
    members = await db.memberships.find({"base_id": base_id, "is_active": True}, {"_id": 0}).to_list(100)
    
    if not members:
        keyboard = [[InlineKeyboardButton("🔙 Back", callback_data="admin_manage_bases")]]
        await query.message.edit_text(
            f"🏷️ *Base #{base_id}*\n\n_No members in this base._",
            reply_markup=InlineKeyboardMarkup(keyboard),
            parse_mode='Markdown'
        )
        return
    
    text = f"""
🏷️ *BASE #{base_id} MEMBERS*

━━━━━━━━━━━━━━━━━━━━
Total Members: *{len(members)}*
━━━━━━━━━━━━━━━━━━━━

"""
    
    keyboard = []
    for member in members:
        user_id = member['user_telegram_id']
        user = await db.users.find_one({"telegram_id": user_id}, {"_id": 0})
        username = user.get('username', 'N/A') if user else 'N/A'
        username_safe = username.replace('_', '\\_')
        
        days_left = 0
        if member.get('end_date'):
            end_date = datetime.fromisoformat(member['end_date'].replace('Z', '+00:00'))
            days_left = max(0, (end_date - datetime.now(timezone.utc)).days)
        
        text += f"• @{username_safe} (`{user_id}`) - {days_left}d left\n"
        
        keyboard.append([
            InlineKeyboardButton(f"🔄 Move @{username[:10]}", callback_data=f"admin_move_member_{user_id}"),
            InlineKeyboardButton(f"❌ Remove", callback_data=f"admin_remove_member_{user_id}")
        ])
    
    keyboard.append([InlineKeyboardButton("🔙 Back", callback_data="admin_manage_bases")])
    
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')


async def remove_member_from_base(query, user_id):
    """Remove a member from their base and cancel membership"""
    membership = await db.memberships.find_one({"user_telegram_id": user_id, "is_active": True})
    
    if not membership:
        await query.answer("❌ Member not found!", show_alert=True)
        return
    
    base_id = membership.get('base_id', 0)
    
    # Deactivate membership
    await db.memberships.update_one(
        {"user_telegram_id": user_id, "is_active": True},
        {"$set": {
            "is_active": False,
            "cancelled_at": datetime.now(timezone.utc).isoformat(),
            "cancelled_reason": "Removed by admin"
        }}
    )
    
    # Notify user
    try:
        await bot.send_message(
            chat_id=int(user_id),
            text=f"""
⚠️ *Membership Update*

━━━━━━━━━━━━━━━━━━━━
Your membership has been *cancelled* by admin.

If you have any questions, please contact support.
━━━━━━━━━━━━━━━━━━━━
""",
            parse_mode='Markdown'
        )
    except Exception as e:
        logger.error(f"Failed to notify user about membership cancellation: {e}")
    
    await query.answer(f"✅ Removed user {user_id} from Base #{base_id}", show_alert=True)
    
    # Refresh base view
    await show_base_members(query, None, base_id)


async def move_member_to_base(user_id, new_base_id):
    """Move a member to a different base"""
    membership = await db.memberships.find_one({"user_telegram_id": user_id, "is_active": True})
    
    if not membership:
        return False, "Member not found"
    
    old_base_id = membership.get('base_id', 0)
    
    # Update membership with new base
    await db.memberships.update_one(
        {"user_telegram_id": user_id, "is_active": True},
        {"$set": {"base_id": new_base_id}}
    )
    
    # Notify user
    try:
        await bot.send_message(
            chat_id=int(user_id),
            text=f"""
🔄 *Base Update*

━━━━━━━━━━━━━━━━━━━━
You have been moved to a new base!

🏷️ Old Base: *#{old_base_id}*
🏷️ New Base: *#{new_base_id}*

Your membership continues as normal.
━━━━━━━━━━━━━━━━━━━━
""",
            parse_mode='Markdown'
        )
    except Exception as e:
        logger.error(f"Failed to notify user about base change: {e}")
    
    return True, f"Moved from Base #{old_base_id} to Base #{new_base_id}"

async def show_admin_stock_menu(query, context):
    keyboard = [
        [InlineKeyboardButton("📊 Check Stock", callback_data="admin_check_stock")],
        [InlineKeyboardButton("💲 Set Custom Price", callback_data="admin_set_price")],
        [InlineKeyboardButton("☁️ Cloud Stock", callback_data="admin_cloud_stock")],
        [InlineKeyboardButton("🔙 Back", callback_data="admin_back")]
    ]
    await query.message.edit_text("📦 *Stock Management*", reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def start_broadcast(query, context):
    keyboard = [
        [InlineKeyboardButton("📢 All Users", callback_data="admin_broadcast_all")],
        [InlineKeyboardButton("🎫 Members Only", callback_data="admin_broadcast_members")],
        [InlineKeyboardButton("🔙 Back", callback_data="admin_back")]
    ]
    await query.message.edit_text("📢 *Broadcast Message*\n\nSelect audience:", reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def show_admin_stats(query):
    total_users = await db.users.count_documents({})
    resellers = await db.users.count_documents({"is_reseller": True})
    available = await db.stock.count_documents({"sold": False})
    sold = await db.stock.count_documents({"sold": True})
    cloud = await db.cloud_stock.count_documents({})
    members = await db.memberships.count_documents({"is_active": True})
    bases = await db.bases.count_documents({})
    pending = await db.deposits.count_documents({"status": "pending"})
    
    text = f"""
📊 *STATISTICS*

👥 *Users:* {total_users} (Resellers: {resellers})
🎫 *Members:* {members} (Bases: {bases})
📦 *Stock:* {available} available, {sold} sold
☁️ *Cloud:* {cloud}
💰 *Pending Deposits:* {pending}
"""
    keyboard = [[InlineKeyboardButton("🔙 Back", callback_data="admin_back")]]
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def show_stock_list_for_pricing(query, context, page=0):
    """Show stock items as buttons for pricing"""
    per_page = 8
    
    # Get all available stock sorted by credits
    all_stock = await db.stock.find({"sold": False}, {"_id": 0, "file_content": 0}).sort("credits", -1).to_list(1000)
    
    total_items = len(all_stock)
    total_pages = (total_items + per_page - 1) // per_page
    
    if total_items == 0:
        keyboard = [[InlineKeyboardButton("🔙 Back", callback_data="admin_stock")]]
        await query.message.edit_text("📦 No stock available.", reply_markup=InlineKeyboardMarkup(keyboard))
        return
    
    # Get items for current page
    start = page * per_page
    end = start + per_page
    page_items = all_stock[start:end]
    
    # Get product pricing for calculating auto prices
    product = await db.products.find_one({"active": True}, {"_id": 0})
    if not product:
        product = {"price_per_100k_premium": 300, "price_per_100k_premium_plus": 350}
    
    keyboard = []
    for item in page_items:
        credits_k = item['credits'] // 1000
        
        # Check if custom price set
        if item.get('custom_price_bdt'):
            price_display = f"৳{item['custom_price_bdt']:.0f} ✏️"
        else:
            auto_price = get_item_price(item, product)
            price_display = f"৳{auto_price:.0f}"
        
        # Button text: Plan | Credits | Price
        btn_text = f"{item['plan'][:10]} | {credits_k}k | {price_display}"
        keyboard.append([InlineKeyboardButton(btn_text, callback_data=f"admin_price_{item['id']}")])
    
    # Pagination
    nav_buttons = []
    if page > 0:
        nav_buttons.append(InlineKeyboardButton("⬅️ Prev", callback_data=f"admin_stock_page_{page-1}"))
    nav_buttons.append(InlineKeyboardButton(f"{page+1}/{total_pages}", callback_data="ignore"))
    if page < total_pages - 1:
        nav_buttons.append(InlineKeyboardButton("Next ➡️", callback_data=f"admin_stock_page_{page+1}"))
    
    if nav_buttons:
        keyboard.append(nav_buttons)
    
    keyboard.append([InlineKeyboardButton("🔙 Back", callback_data="admin_stock")])
    
    text = f"""
💲 *Set Stock Price*

📦 Total: *{total_items}* accounts
📄 Page: *{page+1}/{total_pages}*

Tap an account to set custom price:
_(✏️ = custom price set)_
"""
    
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def show_admin_support_menu(query, context):
    """Show support info management menu"""
    settings = await get_settings()
    channels = settings.get('support_channels', {})
    
    tg = channels.get('telegram', {})
    wa = channels.get('whatsapp', {})
    fb = channels.get('facebook', {})
    deposit_agent = settings.get('deposit_agent_username', 'Not set')
    
    keyboard = [
        [InlineKeyboardButton("📱 Set Telegram", callback_data="admin_set_telegram")],
        [InlineKeyboardButton("📞 Set WhatsApp", callback_data="admin_set_whatsapp")],
        [InlineKeyboardButton("📘 Set Facebook", callback_data="admin_set_facebook")],
        [InlineKeyboardButton("💰 Set Deposit Agent", callback_data="admin_set_deposit_agent")],
        [InlineKeyboardButton("🔙 Back", callback_data="admin_back")]
    ]
    
    # Escape underscores in telegram username for Markdown
    tg_username_safe = (tg.get('username') or 'Not set').replace('_', '\\_')
    deposit_agent_safe = (deposit_agent or 'Not set').replace('_', '\\_')
    
    text = f"""
🆘 *Support & Agent Information*

━━━━━━━━━━━━━━━━━━━━
📱 *Telegram:* @{tg_username_safe}
{'✅ Enabled' if tg.get('enabled') else '❌ Disabled'}

📞 *WhatsApp:* {wa.get('number', 'Not set')}
{'✅ Enabled' if wa.get('enabled') else '❌ Disabled'}

📘 *Facebook:* {fb.get('link', 'Not set')[:30]}
{'✅ Enabled' if fb.get('enabled') else '❌ Disabled'}

━━━━━━━━━━━━━━━━━━━━
💰 *Deposit Agent:* @{deposit_agent_safe}
_(Users will be redirected here for deposits)_
━━━━━━━━━━━━━━━━━━━━
"""
    
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def show_admin_payment_menu(query, context):
    """Show payment methods management menu"""
    settings = await get_settings()
    methods = settings.get('payment_methods', [])
    
    keyboard = [
        [InlineKeyboardButton("➕ Add Payment Method", callback_data="admin_add_payment")],
        [InlineKeyboardButton("📋 View & Remove", callback_data="admin_list_payments")],
        [InlineKeyboardButton("🔙 Back", callback_data="admin_back")]
    ]
    
    text = f"""
💳 *Payment Methods*

━━━━━━━━━━━━━━━━━━━━
Total: *{len(methods)}* methods
━━━━━━━━━━━━━━━━━━━━

"""
    for i, m in enumerate(methods[:5]):
        status = "✅" if m.get('active', True) else "❌"
        text += f"{status} {m.get('name', 'N/A')}\n"
    
    if len(methods) > 5:
        text += f"\n_...and {len(methods) - 5} more_"
    
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def list_payment_methods(query):
    """List all payment methods with remove buttons"""
    settings = await get_settings()
    methods = settings.get('payment_methods', [])
    
    keyboard = []
    for i, m in enumerate(methods):
        name = m.get('name', 'N/A')[:15]
        keyboard.append([
            InlineKeyboardButton(f"❌ {name}", callback_data=f"admin_remove_payment_{i}")
        ])
    
    keyboard.append([InlineKeyboardButton("🔙 Back", callback_data="admin_payment")])
    
    text = "💳 *Payment Methods*\n\nTap to remove:"
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def remove_payment_method(query, index):
    """Remove a payment method by index"""
    settings = await get_settings()
    methods = settings.get('payment_methods', [])
    
    if 0 <= index < len(methods):
        removed = methods.pop(index)
        await db.settings.update_one(
            {"type": "global"},
            {"$set": {"payment_methods": methods}}
        )
        await query.answer(f"✅ Removed {removed.get('name')}", show_alert=True)
        await list_payment_methods(query)
    else:
        await query.answer("❌ Method not found", show_alert=True)

async def show_admin_settings_menu(query, context):
    settings = await get_settings()
    keyboard = [
        [InlineKeyboardButton("📦 Daily Limit", callback_data="admin_set_daily_limit")],
        [InlineKeyboardButton("💱 Exchange Rate", callback_data="admin_set_exchange")],
        [InlineKeyboardButton("🔙 Back", callback_data="admin_back")]
    ]
    text = f"""
⚙️ *Settings*

📦 Daily Limit: *{settings.get('daily_accounts_limit', 5)}*
💱 Exchange: *{settings.get('exchange_rate', 120)}* BDT/USD
🏪 Reseller: *৳{settings.get('reseller_price_per_account', 150)}*
"""
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def list_all_users(query):
    users = await db.users.find({}, {"_id": 0}).to_list(30)
    text = "👥 *Users (Last 30)*\n\n"
    for u in users:
        u_safe = (u.get('username') or 'N/A').replace('_', '\\_')
        text += f"• `{u['telegram_id']}` @{u_safe} - {u['balance']:.0f} {u['currency']}\n"
    keyboard = [[InlineKeyboardButton("🔙 Back", callback_data="admin_users")]]
    await query.message.edit_text(text or "No users", reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def list_resellers(query):
    resellers = await db.users.find({"is_reseller": True}, {"_id": 0}).to_list(50)
    text = "🏪 *Resellers*\n\n"
    for r in resellers:
        r_safe = (r.get('username') or 'N/A').replace('_', '\\_')
        text += f"• `{r['telegram_id']}` @{r_safe}\n"
    if not resellers:
        text = "No resellers found."
    keyboard = [[InlineKeyboardButton("🔙 Back", callback_data="admin_users")]]
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def list_members(query):
    members = await db.memberships.find({"is_active": True}, {"_id": 0}).to_list(50)
    text = "🎫 *Active Members*\n\n"
    for m in members:
        # Payment status
        duo_amount = m.get('duo_amount', 0)
        payment_status = m.get('payment_status', 'paid')
        on_hold = m.get('on_hold', False)
        
        if on_hold:
            status_icon = "⏸️"
        elif payment_status == 'pending':
            status_icon = "💳"
        else:
            status_icon = "✅"
        
        due_info = f" | ৳{duo_amount}" if duo_amount > 0 else ""
        text += f"{status_icon} `{m['user_telegram_id']}` B#{m.get('base_id', 1)}{due_info}\n"
    
    if not members:
        text = "No active members."
    
    text += "\n_✅=Paid 💳=Pending ⏸️=On Hold_"
    keyboard = [[InlineKeyboardButton("🔙 Back", callback_data="admin_membership")]]
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def check_stock_status(query):
    available = await db.stock.count_documents({"sold": False})
    sold = await db.stock.count_documents({"sold": True})
    plans = await db.stock.aggregate([{"$match": {"sold": False}}, {"$group": {"_id": "$plan", "count": {"$sum": 1}}}]).to_list(20)
    text = f"📦 *Stock*\n\nAvailable: *{available}* | Sold: *{sold}*\n\n"
    for p in plans:
        text += f"• {p['_id']}: *{p['count']}*\n"
    keyboard = [[InlineKeyboardButton("🔙 Back", callback_data="admin_stock")]]
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def check_cloud_stock(query):
    total = await db.cloud_stock.count_documents({})
    distributed = await db.cloud_stock.count_documents({"distributed": True})
    text = f"☁️ *Cloud Stock*\n\nTotal: *{total}*\nDistributed: *{distributed}*\nPending: *{total - distributed}*"
    keyboard = [[InlineKeyboardButton("🔙 Back", callback_data="admin_stock")]]
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def handle_admin_text_input(update, context, text, telegram_id):
    """Handle admin text inputs"""
    action = context.user_data.get('admin_action')
    if not action:
        return False
    
    context.user_data.pop('admin_action', None)
    
    try:
        # Handle seller product rejection with reason
        if action == 'reject_seller_product':
            product_id = context.user_data.pop('reject_product_id', None)
            if product_id:
                product = await db.seller_products.find_one({"id": product_id})
                if product:
                    success = await handle_product_rejection_telegram(product_id, text)
                    if success:
                        await update.message.reply_text(
                            f"❌ *Product Rejected*\n\n"
                            f"📦 {product['name']}\n"
                            f"🏪 Seller: {product['shop_name']}\n"
                            f"📝 Reason: {text}\n\n"
                            f"_Seller has been notified._",
                            parse_mode='Markdown'
                        )
                    else:
                        await update.message.reply_text("❌ Failed to reject product.")
                else:
                    await update.message.reply_text("❌ Product not found or already processed.")
            return True
        
        # Handle reseller rejection with reason
        if action == 'reject_reseller':
            applicant_id = context.user_data.pop('reject_reseller_id', None)
            if applicant_id:
                result = await handle_reseller_approval(
                    query=None, 
                    data=f"reseller_reject_{applicant_id}", 
                    approved=False, 
                    context=context, 
                    rejection_reason=text
                )
                if result:
                    await update.message.reply_text(
                        f"""
❌ *Reseller Rejected*

━━━━━━━━━━━━━━━━━━━━
👤 *User:* @{result['username']}
🆔 *ID:* `{result['applicant_id']}`

🔗 *Platform:* {result['platform']}

📝 *Reason:* _{result['reason']}_

❌ Status: REJECTED
━━━━━━━━━━━━━━━━━━━━
""",
                        parse_mode='Markdown'
                    )
                else:
                    await update.message.reply_text("❌ Application not found or already processed.")
            return True
        
        if action == 'search_user':
            search = text.replace('@', '')
            user = await db.users.find_one({"$or": [{"telegram_id": search}, {"username": {"$regex": search, "$options": "i"}}]}, {"_id": 0})
            if user:
                membership = await get_user_membership(user['telegram_id'])
                username_safe = (user.get('username') or 'N/A').replace('_', '\\_')
                text = f"👤 *User Found*\n\n🆔 `{user['telegram_id']}`\n👤 @{username_safe}\n💰 {user['balance']:.2f} {user['currency']}\n🏪 Reseller: {'✅' if user.get('is_reseller') else '❌'}\n🎫 Member: {'✅' if membership else '❌'}"
            else:
                text = "❌ User not found."
            await update.message.reply_text(text, parse_mode='Markdown')
        
        elif action == 'add_balance':
            parts = text.split()
            user_id, amount = parts[0], float(parts[1])
            await db.users.update_one({"telegram_id": user_id}, {"$inc": {"balance": amount}})
            await update.message.reply_text(f"✅ Added *{amount}* to `{user_id}`", parse_mode='Markdown')
            try:
                await bot.send_message(int(user_id), f"💰 +{amount} added to your balance!")
            except: pass
        
        elif action == 'remove_balance':
            parts = text.split()
            user_id, amount = parts[0], float(parts[1])
            await db.users.update_one({"telegram_id": user_id}, {"$inc": {"balance": -amount}})
            await update.message.reply_text(f"✅ Removed *{amount}* from `{user_id}`", parse_mode='Markdown')
        
        elif action == 'set_balance':
            parts = text.split()
            user_id, amount = parts[0], float(parts[1])
            await db.users.update_one({"telegram_id": user_id}, {"$set": {"balance": amount}})
            await update.message.reply_text(f"✅ Set balance to *{amount}* for `{user_id}`", parse_mode='Markdown')
        
        elif action == 'give_membership':
            parts = text.split()
            if len(parts) < 2:
                await update.message.reply_text("❌ Invalid format. Use: `user_id days amount repay_days`", parse_mode='Markdown')
                return True
            
            user_id = parts[0]
            days = int(parts[1])
            duo_amount = float(parts[2]) if len(parts) > 2 else 0
            repay_days = int(parts[3]) if len(parts) > 3 else 0
            
            user = await db.users.find_one({"telegram_id": user_id}, {"_id": 0})
            if not user:
                await update.message.reply_text("❌ User not found.")
                return True
            
            # Check for existing active membership
            existing = await get_user_membership(user_id)
            if existing:
                days_left = 0
                if existing.get('end_date'):
                    try:
                        end_date = datetime.fromisoformat(existing['end_date'].replace('Z', '+00:00'))
                        days_left = max(0, (end_date - datetime.now(timezone.utc)).days)
                    except:
                        pass
                
                await update.message.reply_text(
                    f"❌ *User already has active membership!*\n\n"
                    f"👤 `{user_id}`\n"
                    f"📋 Plan: {existing.get('plan', 'N/A')}\n"
                    f"🏷️ Base: #{existing.get('base_id', 1)}\n"
                    f"⏳ Days Left: {days_left}\n\n"
                    f"_Remove their membership first to give a new one._",
                    parse_mode='Markdown'
                )
                return True
            
            # Assign to base and create new membership
            base_id = await assign_user_to_base(user_id)
            repay_deadline = (datetime.now(timezone.utc) + timedelta(days=repay_days)).isoformat() if repay_days > 0 else None
            
            await db.memberships.insert_one({
                "id": generate_id(), 
                "user_telegram_id": user_id, 
                "username": user.get('username'),
                "base_id": base_id, 
                "plan": f"{days} Days",
                "start_date": datetime.now(timezone.utc).isoformat(),
                "end_date": (datetime.now(timezone.utc) + timedelta(days=days)).isoformat(),
                "duo_amount": duo_amount,
                "repay_days": repay_days,
                "repay_deadline": repay_deadline,
                "payment_status": "pending" if duo_amount > 0 else "paid",
                "on_hold": False,
                "is_active": True, 
                "created_at": datetime.now(timezone.utc).isoformat()
            })
            
            await update.message.reply_text(
                f"✅ Membership given!\n\n👤 `{user_id}`\n📅 {days} days\n💰 Due: ৳{duo_amount:.0f}\n⏰ Pay in: {repay_days} days\n🏷️ Base #{base_id}",
                parse_mode='Markdown'
            )
            
            # Send beautiful activation message and invoice to user
            settings = await get_settings()
            daily_limit = settings.get('daily_accounts_limit', 5)
            
            if duo_amount > 0:
                # Duo plan - send invoice
                repay_date = (datetime.now(timezone.utc) + timedelta(days=repay_days)).strftime('%d %B %Y')
                
                invoice_msg = f"""
🎉 *MEMBERSHIP ACTIVATED!*

━━━━━━━━━━━━━━━━━━━━
✨ *Welcome to Premium Club!*
━━━━━━━━━━━━━━━━━━━━

🎫 *Your Membership Details:*
━━━━━━━━━━━━━━━━━━━━
📅 Duration: *{days} Days*
🏷️ Base: *#{base_id}*
📦 Upto 5 to 15 accounts daily from membership
━━━━━━━━━━━━━━━━━━━━

💳 *PAYMENT INVOICE*
━━━━━━━━━━━━━━━━━━━━
💰 Amount Due: *৳{duo_amount:.0f}*
📅 Pay Before: *{repay_date}*
⏰ Days to Pay: *{repay_days} days*
━━━━━━━━━━━━━━━━━━━━

⚠️ *Important:*
Your membership will be put *ON HOLD* if payment is not received by the due date.

💰 To pay, click "💰 Deposit" and deposit ৳{duo_amount:.0f}

━━━━━━━━━━━━━━━━━━━━
Enjoy your membership! 🚀
Click "🎫 Membership" to collect daily accounts!
"""
            else:
                # Free membership
                invoice_msg = f"""
🎉 *MEMBERSHIP ACTIVATED!*

━━━━━━━━━━━━━━━━━━━━
✨ *Welcome to Premium Club!*
━━━━━━━━━━━━━━━━━━━━

🎫 *Your Membership Details:*
━━━━━━━━━━━━━━━━━━━━
📅 Duration: *{days} Days*
🏷️ Base: *#{base_id}*
📦 Upto 5 to 15 accounts daily from membership
💳 Status: *✅ PAID*
━━━━━━━━━━━━━━━━━━━━

🎁 This is a complimentary membership!

━━━━━━━━━━━━━━━━━━━━
Enjoy your membership! 🚀
Click "🎫 Membership" to collect daily accounts!
"""
            
            try:
                await bot.send_message(int(user_id), invoice_msg, parse_mode='Markdown')
            except Exception as e:
                logger.error(f"Failed to send membership message: {e}")
        
        elif action == 'remove_membership':
            user_id = text.strip()
            result = await db.memberships.update_one({"user_telegram_id": user_id, "is_active": True}, {"$set": {"is_active": False}})
            await update.message.reply_text(f"✅ Removed membership from `{user_id}`" if result.modified_count else "❌ No membership found", parse_mode='Markdown')
        
        elif action == 'hold_membership':
            user_id = text.strip()
            membership = await db.memberships.find_one({"user_telegram_id": user_id, "is_active": True}, {"_id": 0})
            
            if not membership:
                await update.message.reply_text("❌ No active membership found.", parse_mode='Markdown')
                return True
            
            new_status = not membership.get('on_hold', False)
            await db.memberships.update_one(
                {"user_telegram_id": user_id, "is_active": True},
                {"$set": {"on_hold": new_status}}
            )
            
            status_text = "⏸️ ON HOLD" if new_status else "▶️ ACTIVE"
            await update.message.reply_text(f"✅ Membership for `{user_id}` is now *{status_text}*", parse_mode='Markdown')
            
            # Notify user
            try:
                if new_status:
                    msg = "⏸️ *Membership On Hold*\n\nYour membership has been put on hold due to pending payment.\n\nPlease complete your payment to continue."
                else:
                    msg = "▶️ *Membership Activated*\n\nYour membership is now active again!\n\nClick '🎫 Membership' to collect your daily accounts."
                await bot.send_message(int(user_id), msg, parse_mode='Markdown')
            except:
                pass
        
        elif action == 'set_telegram_support':
            username = text.strip().replace('@', '')
            await db.settings.update_one(
                {"type": "global"},
                {"$set": {"support_channels.telegram": {"enabled": True, "username": username}}},
                upsert=True
            )
            username_safe = username.replace('_', '\\_')
            await update.message.reply_text(f"✅ Telegram support set to *@{username_safe}*", parse_mode='Markdown')
        
        elif action == 'set_whatsapp_support':
            number = text.strip()
            await db.settings.update_one(
                {"type": "global"},
                {"$set": {"support_channels.whatsapp": {"enabled": True, "number": number}}},
                upsert=True
            )
            await update.message.reply_text(f"✅ WhatsApp set to *{number}*", parse_mode='Markdown')
        
        elif action == 'set_facebook_support':
            link = text.strip()
            await db.settings.update_one(
                {"type": "global"},
                {"$set": {"support_channels.facebook": {"enabled": True, "link": link}}},
                upsert=True
            )
            await update.message.reply_text(f"✅ Facebook set to *{link}*", parse_mode='Markdown')
        
        elif action == 'set_deposit_agent':
            username = text.strip().replace('@', '')
            await db.settings.update_one(
                {"type": "global"},
                {"$set": {"deposit_agent_username": username}},
                upsert=True
            )
            username_safe = username.replace('_', '\\_')
            await update.message.reply_text(f"✅ Deposit Agent set to *@{username_safe}*\n\n_Users will now be redirected to this agent for deposits._", parse_mode='Markdown')
        
        elif action == 'add_private_member':
            user_id = text.strip()
            # Check if user exists
            user = await db.users.find_one({"telegram_id": user_id}, {"_id": 0})
            if not user:
                await update.message.reply_text(f"❌ User `{user_id}` not found. They need to /start the bot first.", parse_mode='Markdown')
                return True
            
            # Check if already in private base
            existing = await db.private_base.find_one({"telegram_id": user_id})
            if existing:
                await update.message.reply_text(f"⚠️ User `{user_id}` is already in Private VIP Base.", parse_mode='Markdown')
                return True
            
            # Add to private base
            await db.private_base.insert_one({
                "telegram_id": user_id,
                "added_at": datetime.now(timezone.utc).isoformat(),
                "added_by": telegram_id
            })
            
            username_safe = (user.get('username') or 'N/A').replace('_', '\\_')
            await update.message.reply_text(
                f"✅ *Added to Private VIP Base*\n\n"
                f"👤 @{username_safe}\n"
                f"🆔 `{user_id}`",
                parse_mode='Markdown'
            )
            
            # Notify user
            try:
                await bot.send_message(
                    int(user_id),
                    "👑 *Welcome to Private VIP Base!*\n\n"
                    "You now have access to exclusive premium accounts.\n\n"
                    "Click '🎫 Membership' to collect your accounts!",
                    parse_mode='Markdown'
                )
            except:
                pass
        
        elif action == 'set_vip_limit':
            try:
                vip_limit = int(text.strip())
                if vip_limit <= 0:
                    await update.message.reply_text("❌ Enter a valid number (e.g., 5)", parse_mode='Markdown')
                    return True
                
                # Save VIP daily limit to settings
                await db.settings.update_one(
                    {"type": "global"},
                    {"$set": {"vip_daily_limit": vip_limit}},
                    upsert=True
                )
                
                await update.message.reply_text(
                    f"✅ *VIP Daily Limit Updated!*\n\n"
                    f"📦 New Limit: *{vip_limit}* accounts/day per VIP member\n\n"
                    f"_All VIP members get {vip_limit} same accounts daily._",
                    parse_mode='Markdown'
                )
            except ValueError:
                await update.message.reply_text("❌ Invalid number. Enter e.g., 5", parse_mode='Markdown')
        
        elif action == 'set_vip_price':
            try:
                vip_price = int(text.strip())
                if vip_price <= 0:
                    await update.message.reply_text("❌ Enter a valid price (e.g., 10000)", parse_mode='Markdown')
                    return True
                
                # Save VIP price to settings
                await db.settings.update_one(
                    {"type": "global"},
                    {"$set": {"vip_membership_price": vip_price}},
                    upsert=True
                )
                
                await update.message.reply_text(
                    f"✅ *VIP Price Updated!*\n\n"
                    f"💰 New Price: *৳{vip_price:,}* BDT\n\n"
                    f"_Users can now buy VIP membership at this price._",
                    parse_mode='Markdown'
                )
            except ValueError:
                await update.message.reply_text("❌ Invalid number. Enter e.g., 10000", parse_mode='Markdown')
        
        elif action == 'add_payment_method':
            if '|' not in text:
                await update.message.reply_text("❌ Invalid format. Use: `name|number`", parse_mode='Markdown')
                return True
            
            parts = text.split('|')
            name = parts[0].strip()
            number = parts[1].strip()
            
            settings = await get_settings()
            methods = settings.get('payment_methods', [])
            methods.append({
                "name": name,
                "number": number,
                "active": True
            })
            
            await db.settings.update_one(
                {"type": "global"},
                {"$set": {"payment_methods": methods}},
                upsert=True
            )
            await update.message.reply_text(f"✅ Added payment method:\n*{name}*\n`{number}`", parse_mode='Markdown')
        
        elif action == 'set_stock_price':
            # Get stock_id from context if set (from button click)
            stock_id = context.user_data.pop('admin_stock_id', None)
            
            if stock_id:
                # Direct price input for specific stock
                try:
                    price = float(text.strip())
                    if price <= 0:
                        # Remove custom price
                        await db.stock.update_one({"id": stock_id}, {"$unset": {"custom_price_bdt": ""}})
                        await update.message.reply_text("✅ Custom price removed (using auto price)", parse_mode='Markdown')
                    else:
                        await db.stock.update_one({"id": stock_id}, {"$set": {"custom_price_bdt": price}})
                        await update.message.reply_text(f"✅ Price set to *৳{price:.0f}*", parse_mode='Markdown')
                except:
                    await update.message.reply_text("❌ Invalid price. Enter a number.", parse_mode='Markdown')
            else:
                # Legacy format: stock_id price
                if text.lower() == 'list':
                    stocks = await db.stock.find({"sold": False}, {"_id": 0, "file_content": 0}).to_list(15)
                    result = "📦 *Stock*\n\n" + "\n".join([f"• `{s['id'][:12]}` {s.get('email', '')[:15]} {s['credits']:,}" for s in stocks])
                    await update.message.reply_text(result, parse_mode='Markdown')
                    return True
                parts = text.split()
                stock_id, price = parts[0], float(parts[1])
                await db.stock.update_one({"id": {"$regex": f"^{stock_id}"}}, {"$set": {"custom_price_bdt": price}})
                await update.message.reply_text(f"✅ Set price *৳{price}* for `{stock_id}`", parse_mode='Markdown')
        
        elif action == 'broadcast_all':
            users = await db.users.find({}, {"telegram_id": 1}).to_list(10000)
            sent, failed = 0, 0
            await update.message.reply_text(f"📢 Broadcasting to {len(users)} users...")
            for u in users:
                try:
                    await bot.send_message(int(u['telegram_id']), text, parse_mode='Markdown')
                    sent += 1
                except: failed += 1
            await update.message.reply_text(f"✅ Done! Sent: {sent}, Failed: {failed}")
        
        elif action == 'broadcast_members':
            members = await db.memberships.find({"is_active": True}, {"user_telegram_id": 1}).to_list(1000)
            sent, failed = 0, 0
            await update.message.reply_text(f"📢 Broadcasting to {len(members)} members...")
            for m in members:
                try:
                    await bot.send_message(int(m['user_telegram_id']), text, parse_mode='Markdown')
                    sent += 1
                except: failed += 1
            await update.message.reply_text(f"✅ Done! Sent: {sent}, Failed: {failed}")
        
        elif action == 'set_daily_limit':
            await db.settings.update_one({"type": "global"}, {"$set": {"daily_accounts_limit": int(text)}}, upsert=True)
            await update.message.reply_text(f"✅ Daily limit set to *{text}*", parse_mode='Markdown')
        
        elif action == 'set_exchange':
            await db.settings.update_one({"type": "global"}, {"$set": {"exchange_rate": float(text)}}, upsert=True)
            await update.message.reply_text(f"✅ Exchange rate set to *{text}*", parse_mode='Markdown')
        
        elif action == 'toggle_reseller':
            user = await db.users.find_one({"telegram_id": text.strip()}, {"_id": 0})
            if not user:
                await update.message.reply_text("❌ User not found.")
                return True
            new_status = not user.get('is_reseller', False)
            await db.users.update_one({"telegram_id": text.strip()}, {"$set": {"is_reseller": new_status}})
            await update.message.reply_text(f"✅ `{text}` is now {'✅ Reseller' if new_status else '❌ Not Reseller'}", parse_mode='Markdown')
        
        elif action == 'move_member':
            member_id = context.user_data.pop('move_member_id', None)
            if not member_id:
                await update.message.reply_text("❌ No member selected.")
                return True
            
            try:
                new_base = int(text.strip())
                if new_base < 1:
                    raise ValueError("Base must be positive")
                
                success, message = await move_member_to_base(member_id, new_base)
                if success:
                    await update.message.reply_text(f"✅ {message}", parse_mode='Markdown')
                else:
                    await update.message.reply_text(f"❌ {message}")
            except ValueError:
                await update.message.reply_text("❌ Please enter a valid base number (e.g., 1, 2, 3...)")
        
        return True
    except Exception as e:
        await update.message.reply_text(f"❌ Error: {e}")
        return True

# ============== API ROUTES ==============

print("[BOOT] Creating FastAPI app...", file=sys.stderr, flush=True)
app = FastAPI()
api_router = APIRouter(prefix="/api")
security = HTTPBasic()
print("[BOOT] FastAPI app created successfully", file=sys.stderr, flush=True)

async def verify_admin(credentials: HTTPBasicCredentials = Depends(security)):
    settings = await get_settings()
    stored_hash = settings.get('admin_password_hash', hash_password('@OGM010b'))
    if hash_password(credentials.password) != stored_hash:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    return True

# Public routes
@api_router.get("/")
async def root():
    return {"message": "Premium AI Store API", "status": "running"}

@api_router.post("/admin/login")
async def admin_login(login_data: AdminLogin):
    settings = await get_settings()
    stored_hash = settings.get('admin_password_hash', hash_password('@OGM010b'))
    if hash_password(login_data.password) != stored_hash:
        raise HTTPException(status_code=401, detail="Invalid password")
    return {"success": True, "message": "Login successful"}

# Dashboard stats
@api_router.get("/admin/stats")
async def get_stats():
    total_users = await db.users.count_documents({})
    total_stock = await db.stock.count_documents({"sold": False})
    sold_stock = await db.stock.count_documents({"sold": True})
    pending_deposits = await db.deposits.count_documents({"status": "pending"})
    open_tickets = await db.support_tickets.count_documents({"status": "open"})
    total_resellers = await db.users.count_documents({"is_reseller": True})
    
    # Calculate total revenue
    purchases = await db.purchases.find({}, {"_id": 0, "price": 1, "currency": 1}).to_list(1000)
    total_revenue_bdt = sum(p['price'] for p in purchases if p.get('currency') == 'BDT')
    total_revenue_usd = sum(p['price'] for p in purchases if p.get('currency') == 'USD')
    
    return {
        "total_users": total_users,
        "total_stock": total_stock,
        "sold_stock": sold_stock,
        "pending_deposits": pending_deposits,
        "open_tickets": open_tickets,
        "total_resellers": total_resellers,
        "total_revenue_bdt": total_revenue_bdt,
        "total_revenue_usd": total_revenue_usd
    }

# Stock management
@api_router.get("/admin/stock")
async def get_stock(sort_by: str = "price_high"):
    """Get stock with pricing, sorted by price"""
    stock = await db.stock.find({}, {"_id": 0, "file_content": 0}).to_list(1000)
    
    # Get product pricing
    product = await db.products.find_one({"active": True}, {"_id": 0})
    if not product:
        product = {
            "price_per_100k_premium": 300,
            "price_per_100k_premium_plus": 350,
            "price_per_100k_pro": 350,
            "price_per_100k_team": 350
        }
    
    settings = await get_settings()
    exchange_rate = settings.get('exchange_rate', 120)
    default_warranty = product.get('download_warranty_days', 30)
    
    # Add pricing to each stock item
    for item in stock:
        # Check if item has custom price override
        if item.get('custom_price_bdt'):
            price_bdt = item['custom_price_bdt']
            item['has_custom_price'] = True
        else:
            price_bdt = calculate_price(item['credits'], item['plan'], product)
            item['has_custom_price'] = False
        
        item['price_bdt'] = price_bdt
        item['price_usd'] = round(price_bdt / exchange_rate, 2)
        item['calculated_price_bdt'] = calculate_price(item['credits'], item['plan'], product)
        
        # Add warranty info
        if item.get('custom_warranty_days'):
            item['warranty_days'] = item['custom_warranty_days']
            item['has_custom_warranty'] = True
        else:
            item['warranty_days'] = default_warranty
            item['has_custom_warranty'] = False
    
    # Sort by price
    if sort_by == "price_high":
        stock.sort(key=lambda x: x['price_bdt'], reverse=True)
    elif sort_by == "price_low":
        stock.sort(key=lambda x: x['price_bdt'])
    elif sort_by == "credits_high":
        stock.sort(key=lambda x: x['credits'], reverse=True)
    elif sort_by == "credits_low":
        stock.sort(key=lambda x: x['credits'])
    
    return stock

@api_router.put("/admin/stock/{stock_id}/price")
async def update_stock_price(stock_id: str, price_data: dict):
    """Update custom price and/or warranty for a stock item"""
    custom_price = price_data.get('custom_price_bdt')
    custom_warranty = price_data.get('custom_warranty_days')
    
    update_ops = {}
    unset_ops = {}
    
    # Handle price update
    if custom_price is not None and custom_price > 0:
        update_ops["custom_price_bdt"] = float(custom_price)
    elif custom_price is not None:
        unset_ops["custom_price_bdt"] = ""
    
    # Handle warranty update
    if custom_warranty is not None and custom_warranty > 0:
        update_ops["custom_warranty_days"] = int(custom_warranty)
    elif custom_warranty is not None:
        unset_ops["custom_warranty_days"] = ""
    
    # Build update query
    update_query = {}
    if update_ops:
        update_query["$set"] = update_ops
    if unset_ops:
        update_query["$unset"] = unset_ops
    
    if not update_query:
        return {"success": True, "message": "No changes made"}
    
    result = await db.stock.update_one({"id": stock_id}, update_query)
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Stock item not found")
    
    return {"success": True, "message": "Stock item updated successfully"}

async def validate_cookie_fast(cookie_content: str) -> dict:
    """
    Fast cookie validation using requests in thread pool.
    Returns: {'valid': True/False, 'is_premium': True/False, 'error': str}
    """
    import requests
    import asyncio
    
    result = {'valid': False, 'is_premium': False, 'error': None}
    
    try:
        # Parse cookies
        cookies = parse_cookie_content(cookie_content)
        
        logger.info(f"Parsed {len(cookies) if cookies else 0} cookies")
        
        if not cookies:
            result['error'] = 'Could not parse cookies'
            logger.info(f"Validation failed: {result['error']}")
            return result
        
        # Check for GR_TOKEN
        cookie_str = '; '.join([f"{k}={v}" for k, v in cookies.items()])
        if 'GR_TOKEN' not in cookie_str and 'GR_REFRESH' not in cookie_str:
            result['error'] = 'Missing GR_TOKEN and GR_REFRESH'
            logger.info(f"Validation failed: {result['error']}, cookies: {list(cookies.keys())}")
            return result
        
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
            'Accept': 'application/json, text/plain, */*',
            'referer': 'https://www.magnific.com/user/my-subscriptions'
        }
        
        # Check session in thread
        def check_session():
            return magnific_get(
                "https://www.magnific.com/api/user/session",
                cookies=cookies,
                headers=headers,
                timeout=10
            )
        
        session_resp = await asyncio.to_thread(check_session)
        
        logger.info(f"Session API status: {session_resp.status_code}")
        
        if session_resp.status_code != 200:
            result['error'] = f'Invalid (status {session_resp.status_code})'
            logger.info(f"Validation failed: {result['error']}")
            return result
        
        response_text = session_resp.text.strip()
        if not response_text:
            result['error'] = 'Empty response - invalid cookie'
            logger.info(f"Validation failed: {result['error']}")
            return result
        
        try:
            session_data = session_resp.json()
            logger.info(f"Session data keys: {list(session_data.keys())}")
        except Exception as json_err:
            result['error'] = 'Invalid API response'
            logger.info(f"Validation failed: {result['error']}, json error: {json_err}")
            return result
        
        data = session_data.get('data', session_data)
        is_premium = data.get('premium', False)
        
        logger.info(f"Premium status: {is_premium}")
        
        result['is_premium'] = is_premium
        
        if not is_premium:
            result['error'] = 'Not premium'
            logger.info(f"Validation failed: {result['error']}")
            return result
        
        result['valid'] = True
        logger.info(f"Validation SUCCESS - cookie is valid and premium")
        return result
        
    except Exception as e:
        result['error'] = str(e)[:30]
        logger.error(f"Validation exception: {e}")
        return result


async def validate_cookies_batch(cookie_items: list) -> list:
    """
    Validate multiple cookies in parallel using asyncio.gather.
    Each item should be a dict with 'content' key containing the cookie text.
    Returns list of validation results with same indices.
    """
    import asyncio
    
    # Create validation tasks for all items
    tasks = []
    for item in cookie_items:
        cookie_text = item.get('content', '')
        tasks.append(validate_cookie_fast(cookie_text))
    
    # Run all validations in parallel (max 10 concurrent)
    semaphore = asyncio.Semaphore(10)
    
    async def validate_with_semaphore(task):
        async with semaphore:
            return await task
    
    results = await asyncio.gather(*[validate_with_semaphore(t) for t in tasks], return_exceptions=True)
    
    # Convert exceptions to error results
    final_results = []
    for r in results:
        if isinstance(r, Exception):
            final_results.append({'valid': False, 'is_premium': False, 'error': str(r)[:30]})
        else:
            final_results.append(r)
    
    return final_results


@api_router.post("/admin/stock/upload")
async def upload_stock(
    files: List[UploadFile] = File(...),
    product_id: str = Form(default="freepik"),
    check_validity: bool = Form(default=True)
):
    import zipfile
    import io
    import asyncio
    
    uploaded = []
    errors = []
    skipped_invalid = []
    
    # First, collect all files to validate
    files_to_process = []
    
    for file in files:
        content = await file.read()
        filename = file.filename
        
        # Handle ZIP files
        if filename.lower().endswith('.zip'):
            try:
                zip_buffer = io.BytesIO(content)
                with zipfile.ZipFile(zip_buffer, 'r') as zip_file:
                    for zip_info in zip_file.infolist():
                        if zip_info.is_dir() or zip_info.filename.startswith('__') or zip_info.filename.startswith('.'):
                            continue
                        
                        inner_filename = zip_info.filename
                        if '/' in inner_filename:
                            inner_filename = inner_filename.split('/')[-1]
                        
                        if not inner_filename.lower().endswith('.txt'):
                            continue
                        
                        try:
                            inner_content = zip_file.read(zip_info.filename)
                            parsed = parse_filename(inner_filename)
                            
                            files_to_process.append({
                                'filename': inner_filename,
                                'content': inner_content.decode('utf-8', errors='replace'),
                                'content_bytes': inner_content,
                                'parsed': parsed,
                                'source': filename
                            })
                        except Exception as e:
                            errors.append({"filename": inner_filename, "error": str(e)})
            except zipfile.BadZipFile:
                errors.append({"filename": filename, "error": "Invalid ZIP file"})
        else:
            parsed = parse_filename(filename)
            files_to_process.append({
                'filename': filename,
                'content': content.decode('utf-8', errors='replace'),
                'content_bytes': content,
                'parsed': parsed,
                'source': None
            })
    
    # Validate all cookies in parallel if validation is enabled
    if check_validity and files_to_process:
        logger.info(f"Validating {len(files_to_process)} cookies in parallel...")
        
        validation_results = await validate_cookies_batch(files_to_process)
        
        # Process results
        for i, file_info in enumerate(files_to_process):
            validation = validation_results[i]
            
            if validation['valid']:
                # Cookie is valid - add to stock
                stock_item = {
                    "id": generate_id(),
                    "product_id": product_id,
                    "filename": file_info['filename'],
                    "email": file_info['parsed']["email"],
                    "credits": file_info['parsed']["credits"],
                    "plan": file_info['parsed']["plan"],
                    "file_content": base64.b64encode(file_info['content_bytes']).decode(),
                    "sold": False,
                    "download_count": 0,
                    "validated": True,
                    "created_at": datetime.now(timezone.utc).isoformat()
                }
                
                await db.stock.insert_one(stock_item)
                uploaded.append({
                    "filename": file_info['filename'],
                    "credits": file_info['parsed']["credits"],
                    "plan": file_info['parsed']["plan"],
                    "source": file_info['source']
                })
            else:
                # Cookie is invalid - skip
                skipped_invalid.append({
                    "filename": file_info['filename'],
                    "reason": validation['error']
                })
        
        logger.info(f"Validation complete: {len(uploaded)} valid, {len(skipped_invalid)} invalid")
    else:
        # No validation - add all files directly
        for file_info in files_to_process:
            stock_item = {
                "id": generate_id(),
                "product_id": product_id,
                "filename": file_info['filename'],
                "email": file_info['parsed']["email"],
                "credits": file_info['parsed']["credits"],
                "plan": file_info['parsed']["plan"],
                "file_content": base64.b64encode(file_info['content_bytes']).decode(),
                "sold": False,
                "download_count": 0,
                "validated": False,
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            
            await db.stock.insert_one(stock_item)
            uploaded.append({
                "filename": file_info['filename'],
                "credits": file_info['parsed']["credits"],
                "plan": file_info['parsed']["plan"],
                "source": file_info['source']
            })
    
    return {
        "success": True,
        "uploaded": len(uploaded),
        "items": uploaded,
        "skipped_invalid": skipped_invalid if skipped_invalid else None,
        "errors": errors if errors else None
    }


@api_router.delete("/admin/stock/{stock_id}")
async def delete_stock(stock_id: str):
    result = await db.stock.delete_one({"id": stock_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Stock item not found")
    return {"success": True}

# ============== CLOUD UPLOAD (MEMBERSHIP) ==============

@api_router.get("/admin/cloud-stock")
async def get_cloud_stock():
    """Get cloud stock for membership distribution"""
    stock = await db.cloud_stock.find({}, {"_id": 0, "file_content": 0}).to_list(1000)
    return stock

@api_router.post("/admin/cloud-stock/upload")
async def upload_cloud_stock(
    files: List[UploadFile] = File(...)
):
    """Upload cookies for membership cloud distribution"""
    import zipfile
    import io
    
    uploaded = []
    errors = []
    
    for file in files:
        content = await file.read()
        filename = file.filename
        
        # Handle ZIP files
        if filename.lower().endswith('.zip'):
            try:
                zip_buffer = io.BytesIO(content)
                with zipfile.ZipFile(zip_buffer, 'r') as zip_file:
                    for zip_info in zip_file.infolist():
                        if zip_info.is_dir() or zip_info.filename.startswith('__') or zip_info.filename.startswith('.'):
                            continue
                        
                        inner_filename = zip_info.filename
                        if '/' in inner_filename:
                            inner_filename = inner_filename.split('/')[-1]
                        
                        if not inner_filename.lower().endswith('.txt'):
                            continue
                        
                        try:
                            inner_content = zip_file.read(zip_info.filename)
                            parsed = parse_filename(inner_filename)
                            
                            stock_item = {
                                "id": generate_id(),
                                "filename": inner_filename,
                                "email": parsed["email"],
                                "credits": parsed["credits"],
                                "plan": parsed["plan"],
                                "file_content": base64.b64encode(inner_content).decode(),
                                "distributed": False,
                                "base_id": None,
                                "distribution_date": None,
                                "created_at": datetime.now(timezone.utc).isoformat()
                            }
                            
                            await db.cloud_stock.insert_one(stock_item)
                            uploaded.append({
                                "filename": inner_filename,
                                "credits": parsed["credits"],
                                "plan": parsed["plan"]
                            })
                        except Exception as e:
                            errors.append({"filename": inner_filename, "error": str(e)})
            except zipfile.BadZipFile:
                errors.append({"filename": filename, "error": "Invalid ZIP file"})
        else:
            # Handle regular files
            parsed = parse_filename(filename)
            
            stock_item = {
                "id": generate_id(),
                "filename": filename,
                "email": parsed["email"],
                "credits": parsed["credits"],
                "plan": parsed["plan"],
                "file_content": base64.b64encode(content).decode(),
                "distributed": False,
                "base_id": None,
                "distribution_date": None,
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            
            await db.cloud_stock.insert_one(stock_item)
            uploaded.append({"filename": filename, "credits": parsed["credits"], "plan": parsed["plan"]})
    
    return {
        "success": True,
        "uploaded": len(uploaded),
        "items": uploaded,
        "errors": errors if errors else None
    }

@api_router.delete("/admin/cloud-stock/{stock_id}")
async def delete_cloud_stock(stock_id: str):
    result = await db.cloud_stock.delete_one({"id": stock_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Cloud stock item not found")
    return {"success": True}

@api_router.post("/admin/cloud-stock/distribute")
async def distribute_cloud_stock():
    """Distribute undistributed stock to all bases"""
    settings = await get_settings()
    daily_limit = settings.get('daily_accounts_limit', 5)
    today = datetime.now(timezone.utc).strftime('%Y-%m-%d')
    
    # Get all bases
    bases = await db.bases.find({}).to_list(100)
    
    if not bases:
        return {"success": False, "message": "No bases found"}
    
    # Get undistributed stock
    undistributed = await db.cloud_stock.find({"distributed": False}, {"_id": 0}).to_list(1000)
    
    if not undistributed:
        return {"success": False, "message": "No undistributed stock"}
    
    distributed_count = 0
    
    # Distribute to each base
    for base in bases:
        base_id = base['base_id']
        
        # Get stock for this base today
        existing = await db.cloud_stock.count_documents({
            "base_id": base_id,
            "distribution_date": today
        })
        
        needed = daily_limit - existing
        if needed <= 0:
            continue
        
        # Assign accounts to this base
        for i, acc in enumerate(undistributed[:needed]):
            await db.cloud_stock.update_one(
                {"id": acc['id']},
                {"$set": {
                    "base_id": base_id,
                    "distributed": True,
                    "distribution_date": today
                }}
            )
            distributed_count += 1
        
        undistributed = undistributed[needed:]
        if not undistributed:
            break
    
    return {
        "success": True,
        "distributed": distributed_count,
        "bases_count": len(bases)
    }

@api_router.get("/admin/memberships")
async def get_memberships():
    """Get all memberships"""
    memberships = await db.memberships.find({}, {"_id": 0}).to_list(1000)
    return memberships

@api_router.get("/admin/bases")
async def get_bases():
    """Get all bases with member counts"""
    # Get all active memberships grouped by base
    pipeline = [
        {"$match": {"is_active": True}},
        {"$group": {"_id": "$base_id", "count": {"$sum": 1}, "members": {"$push": "$$ROOT"}}},
        {"$sort": {"_id": 1}}
    ]
    
    bases_data = await db.memberships.aggregate(pipeline).to_list(100)
    
    settings = await get_settings()
    max_per_base = settings.get('max_members_per_base', 5)
    
    bases = []
    for base in bases_data:
        base_id = base['_id'] or 1
        members_list = []
        
        for member in base.get('members', []):
            user = await db.users.find_one({"telegram_id": member['user_telegram_id']}, {"_id": 0})
            
            days_left = 0
            if member.get('end_date'):
                try:
                    end_date = datetime.fromisoformat(member['end_date'].replace('Z', '+00:00'))
                    days_left = max(0, (end_date - datetime.now(timezone.utc)).days)
                except:
                    pass
            
            members_list.append({
                "telegram_id": member['user_telegram_id'],
                "username": user.get('username', 'N/A') if user else 'N/A',
                "plan": member.get('plan', 'N/A'),
                "days_left": days_left,
                "on_hold": member.get('on_hold', False),
                "base_id": base_id
            })
        
        bases.append({
            "base_id": base_id,
            "member_count": base['count'],
            "max_members": max_per_base,
            "members": members_list
        })
    
    return bases

@api_router.post("/admin/bases/move-member")
async def move_member_api(data: dict):
    """Move a member to a different base"""
    user_id = data.get('user_id')
    new_base_id = data.get('new_base_id')
    
    if not user_id or not new_base_id:
        raise HTTPException(status_code=400, detail="user_id and new_base_id required")
    
    membership = await db.memberships.find_one({"user_telegram_id": str(user_id), "is_active": True})
    
    if not membership:
        raise HTTPException(status_code=404, detail="Member not found")
    
    old_base_id = membership.get('base_id', 0)
    
    # Update membership with new base
    await db.memberships.update_one(
        {"user_telegram_id": str(user_id), "is_active": True},
        {"$set": {"base_id": int(new_base_id)}}
    )
    
    # Notify user
    try:
        await bot.send_message(
            chat_id=int(user_id),
            text=f"""
🔄 *Base Update*

━━━━━━━━━━━━━━━━━━━━
You have been moved to a new base!

🏷️ Old Base: *#{old_base_id}*
🏷️ New Base: *#{new_base_id}*

Your membership continues as normal.
━━━━━━━━━━━━━━━━━━━━
""",
            parse_mode='Markdown'
        )
    except Exception as e:
        logger.error(f"Failed to notify user about base change: {e}")
    
    return {"success": True, "message": f"Moved from Base #{old_base_id} to Base #{new_base_id}"}

@api_router.post("/admin/bases/remove-member")
async def remove_member_api(data: dict):
    """Remove a member from base and cancel membership"""
    user_id = data.get('user_id')
    
    if not user_id:
        raise HTTPException(status_code=400, detail="user_id required")
    
    membership = await db.memberships.find_one({"user_telegram_id": str(user_id), "is_active": True})
    
    if not membership:
        raise HTTPException(status_code=404, detail="Member not found")
    
    base_id = membership.get('base_id', 0)
    
    # Deactivate membership
    await db.memberships.update_one(
        {"user_telegram_id": str(user_id), "is_active": True},
        {"$set": {
            "is_active": False,
            "cancelled_at": datetime.now(timezone.utc).isoformat(),
            "cancelled_reason": "Removed by admin"
        }}
    )
    
    # Notify user
    try:
        await bot.send_message(
            chat_id=int(user_id),
            text=f"""
⚠️ *Membership Update*

━━━━━━━━━━━━━━━━━━━━
Your membership has been *cancelled* by admin.

If you have any questions, please contact support.
━━━━━━━━━━━━━━━━━━━━
""",
            parse_mode='Markdown'
        )
    except Exception as e:
        logger.error(f"Failed to notify user about membership cancellation: {e}")
    
    return {"success": True, "message": f"Removed user {user_id} from Base #{base_id}"}

@api_router.put("/admin/membership-settings")
async def update_membership_settings(data: dict):
    """Update membership settings"""
    update_dict = {}
    
    if 'daily_accounts_limit' in data:
        update_dict['daily_accounts_limit'] = int(data['daily_accounts_limit'])
    
    if 'max_members_per_base' in data:
        update_dict['max_members_per_base'] = int(data['max_members_per_base'])
    
    if 'membership_prices' in data:
        update_dict['membership_prices'] = data['membership_prices']
    
    if update_dict:
        await db.settings.update_one(
            {"type": "global"},
            {"$set": update_dict},
            upsert=True
        )
    
    return {"success": True}

# Product management
@api_router.get("/admin/products")
async def get_products():
    products = await db.products.find({}, {"_id": 0}).to_list(100)
    if not products:
        # Create default product
        default_product = {
            "id": generate_id(),
            "name": "Freepik Premium",
            "description": "Premium Freepik cookies with AI credits",
            "price_per_100k_premium": 300.0,
            "price_per_100k_premium_plus": 350.0,
            "price_per_100k_pro": 350.0,
            "price_per_100k_team": 350.0,
            "price_essential_monthly": 499.0,
            "reseller_price_per_account": 150.0,
            "download_warranty_days": 30,
            "ai_credit_warranty_hours": 24,
            "reseller_warranty_hours": 18,
            "active": True,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.products.insert_one(default_product)
        return [default_product]
    return products

@api_router.post("/admin/products")
async def create_product(product: ProductCreate):
    product_dict = product.model_dump()
    product_dict["id"] = generate_id()
    product_dict["created_at"] = datetime.now(timezone.utc).isoformat()
    await db.products.insert_one(product_dict)
    return {"success": True, "id": product_dict["id"]}

@api_router.put("/admin/products/{product_id}")
async def update_product(product_id: str, product: ProductCreate):
    result = await db.products.update_one(
        {"id": product_id},
        {"$set": product.model_dump()}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Product not found")
    return {"success": True}

# Update product pricing with currency sync
@api_router.put("/admin/products/{product_id}/pricing")
async def update_product_pricing(
    product_id: str,
    price_type: str,
    price_bdt: Optional[float] = None,
    price_usd: Optional[float] = None
):
    """Update product pricing - auto-syncs between BDT and USD"""
    settings = await get_settings()
    exchange_rate = settings.get('exchange_rate', 120)
    
    # Calculate the other currency
    if price_bdt is not None:
        final_price_bdt = price_bdt
        final_price_usd = round(price_bdt / exchange_rate, 2)
    elif price_usd is not None:
        final_price_bdt = round(price_usd * exchange_rate, 2)
        final_price_usd = price_usd
    else:
        raise HTTPException(status_code=400, detail="Either price_bdt or price_usd must be provided")
    
    # Update the appropriate pricing field
    update_field = f"price_per_100k_{price_type}"
    
    result = await db.products.update_one(
        {"id": product_id},
        {"$set": {update_field: final_price_bdt}}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Product not found")
    
    return {
        "success": True,
        "price_bdt": final_price_bdt,
        "price_usd": final_price_usd
    }

# User management
@api_router.get("/admin/users")
async def get_users():
    users = await db.users.find({}, {"_id": 0}).to_list(1000)
    return users

@api_router.put("/admin/users/{telegram_id}/balance")
async def update_user_balance(telegram_id: str, balance: float):
    result = await db.users.update_one(
        {"telegram_id": telegram_id},
        {"$set": {"balance": balance}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"success": True}

@api_router.put("/admin/users/{telegram_id}/reseller")
async def update_user_reseller_status(telegram_id: str, is_reseller: bool):
    """Approve or revoke reseller status"""
    result = await db.users.update_one(
        {"telegram_id": telegram_id},
        {"$set": {"is_reseller": is_reseller}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"success": True}

# Deposit management
@api_router.get("/admin/deposits")
async def get_deposits():
    deposits = await db.deposits.find({}, {"_id": 0, "screenshot_base64": 0}).to_list(1000)
    return deposits

@api_router.get("/admin/deposits/{deposit_id}/screenshot")
async def get_deposit_screenshot(deposit_id: str):
    deposit = await db.deposits.find_one({"id": deposit_id}, {"_id": 0})
    if not deposit:
        raise HTTPException(status_code=404, detail="Deposit not found")
    return {"screenshot": deposit.get("screenshot_base64")}

@api_router.post("/admin/deposits/{deposit_id}/approve")
async def approve_deposit(deposit_id: str):
    deposit = await db.deposits.find_one({"id": deposit_id}, {"_id": 0})
    if not deposit:
        raise HTTPException(status_code=404, detail="Deposit not found")
    
    await db.deposits.update_one(
        {"id": deposit_id},
        {"$set": {"status": "approved", "processed_at": datetime.now(timezone.utc).isoformat()}}
    )
    
    await db.users.update_one(
        {"telegram_id": deposit['user_telegram_id']},
        {"$inc": {"balance": deposit['amount']}}
    )
    
    # Notify user via Telegram
    try:
        await bot.send_message(
            chat_id=int(deposit['user_telegram_id']),
            text=f"✅ Your deposit of {deposit['amount']:.2f} {deposit['currency']} has been approved!\n\nYour balance has been updated. 🎉"
        )
    except:
        pass
    
    return {"success": True}

@api_router.post("/admin/deposits/{deposit_id}/reject")
async def reject_deposit(deposit_id: str):
    deposit = await db.deposits.find_one({"id": deposit_id}, {"_id": 0})
    if not deposit:
        raise HTTPException(status_code=404, detail="Deposit not found")
    
    await db.deposits.update_one(
        {"id": deposit_id},
        {"$set": {"status": "rejected", "processed_at": datetime.now(timezone.utc).isoformat()}}
    )
    
    try:
        await bot.send_message(
            chat_id=int(deposit['user_telegram_id']),
            text=f"❌ Your deposit request of {deposit['amount']:.2f} {deposit['currency']} has been rejected.\n\nPlease contact support if you believe this is an error."
        )
    except:
        pass
    
    return {"success": True}

# Store Deposit management (Web deposits)
@api_router.get("/admin/store-deposits")
async def get_store_deposits():
    """Get all store deposit requests"""
    deposits = await db.store_deposits.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return deposits

@api_router.post("/admin/store-deposits/{deposit_id}/approve")
async def approve_store_deposit(deposit_id: str):
    """Approve a store deposit request"""
    deposit = await db.store_deposits.find_one({"id": deposit_id}, {"_id": 0})
    if not deposit:
        raise HTTPException(status_code=404, detail="Deposit not found")
    
    if deposit.get('status') == 'approved':
        raise HTTPException(status_code=400, detail="Deposit already approved")
    
    user_id = deposit['user_id']
    amount = deposit['amount']
    
    logger.info(f"[DEPOSIT APPROVE] Approving deposit {deposit_id} for user {user_id}, amount {amount}")
    
    # Update deposit status
    await db.store_deposits.update_one(
        {"id": deposit_id},
        {"$set": {
            "status": "approved", 
            "processed_at": datetime.now(timezone.utc).isoformat()
        }}
    )
    
    # Add balance to store user - use both id and email as fallback
    result = await db.store_users.update_one(
        {"id": user_id},
        {"$inc": {"balance": amount}}
    )
    
    logger.info(f"[DEPOSIT APPROVE] Update result: matched={result.matched_count}, modified={result.modified_count}")
    
    # If no match by id, try by email
    if result.matched_count == 0:
        user_email = deposit.get('user_email')
        if user_email:
            logger.info(f"[DEPOSIT APPROVE] Trying by email: {user_email}")
            result = await db.store_users.update_one(
                {"email": user_email},
                {"$inc": {"balance": amount}}
            )
            logger.info(f"[DEPOSIT APPROVE] Email update result: matched={result.matched_count}, modified={result.modified_count}")
    
    # Notify admin via Telegram
    try:
        admin_id = os.environ.get('ADMIN_TELEGRAM_ID', '1517013110')
        await bot.send_message(
            chat_id=admin_id,
            text=f"✅ *Store Deposit Approved*\n\n"
                 f"User: {deposit.get('user_name', 'N/A')}\n"
                 f"Email: {deposit.get('user_email', 'N/A')}\n"
                 f"Amount: ৳{deposit['amount']}\n"
                 f"TXN ID: `{deposit.get('transaction_id')}`",
            parse_mode='Markdown'
        )
    except Exception as e:
        logger.error(f"Failed to send approval notification: {e}")
    
    # Send email notification to user
    user_email = deposit.get('user_email')
    if user_email:
        try:
            settings = await get_settings()
            shop_name = settings.get('shop_name', 'Ai Bazaar')
            shop_logo = settings.get('shop_logo', '')
            
            email_html = get_transaction_email_template(
                title="Your deposit has been approved and added to your wallet!",
                user_name=deposit.get('user_name', 'Customer'),
                amount=amount,
                transaction_type="deposit",
                details={
                    "Payment Method": deposit.get('payment_method', 'N/A'),
                    "Transaction ID": deposit.get('transaction_id', 'N/A'),
                    "Status": "✅ Approved",
                    "Date": datetime.now(timezone.utc).strftime("%B %d, %Y at %I:%M %p")
                },
                shop_name=shop_name,
                shop_logo=shop_logo
            )
            send_email(user_email, f"✅ Deposit Approved - {shop_name}", email_html)
            logger.info(f"[DEPOSIT APPROVE] Email sent to {user_email}")
        except Exception as e:
            logger.error(f"Failed to send approval email: {e}")
    
    return {"success": True, "message": "Deposit approved", "matched": result.matched_count, "modified": result.modified_count}

@api_router.post("/admin/store-deposits/{deposit_id}/reject")
async def reject_store_deposit(deposit_id: str):
    """Reject a store deposit request"""
    deposit = await db.store_deposits.find_one({"id": deposit_id}, {"_id": 0})
    if not deposit:
        raise HTTPException(status_code=404, detail="Deposit not found")
    
    if deposit.get('status') == 'rejected':
        raise HTTPException(status_code=400, detail="Deposit already rejected")
    
    # Update deposit status
    await db.store_deposits.update_one(
        {"id": deposit_id},
        {"$set": {
            "status": "rejected", 
            "processed_at": datetime.now(timezone.utc).isoformat()
        }}
    )
    
    # Notify admin via Telegram
    try:
        admin_id = os.environ.get('ADMIN_TELEGRAM_ID', '1517013110')
        await bot.send_message(
            chat_id=admin_id,
            text=f"❌ *Store Deposit Rejected*\n\n"
                 f"User: {deposit.get('user_name', 'N/A')}\n"
                 f"Amount: ৳{deposit['amount']}\n"
                 f"TXN ID: `{deposit.get('transaction_id')}`",
            parse_mode='Markdown'
        )
    except Exception as e:
        logger.error(f"Failed to send rejection notification: {e}")
    
    return {"success": True, "message": "Deposit rejected"}

# Support tickets
@api_router.get("/admin/tickets")
async def get_tickets():
    tickets = await db.support_tickets.find({}, {"_id": 0}).to_list(1000)
    return tickets

@api_router.post("/admin/tickets/{ticket_id}/reply")
async def reply_ticket(ticket_id: str, reply: str = Form(...)):
    ticket = await db.support_tickets.find_one({"id": ticket_id}, {"_id": 0})
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    
    await db.support_tickets.update_one(
        {"id": ticket_id},
        {"$set": {"admin_reply": reply, "status": "resolved"}}
    )
    
    try:
        await bot.send_message(
            chat_id=int(ticket['user_telegram_id']),
            text=f"📩 *Support Reply*\n\nRegarding your ticket ({ticket_id[:8]}):\n\n{reply}",
            parse_mode='Markdown'
        )
    except:
        pass
    
    return {"success": True}

# ============== ZINIPAY INTEGRATION ==============

async def create_zinipay_payment(amount: float, user_telegram_id: str, username: str = ""):
    """Create a ZiniPay payment and return payment URL"""
    import requests
    import uuid
    
    if not ZINIPAY_API_KEY:
        return None, "ZiniPay not configured"
    
    # Generate unique invoice ID
    invoice_id = str(uuid.uuid4())
    
    # Get the base URL for webhooks - prefer custom domain from settings
    settings = await get_settings()
    custom_domain = settings.get('custom_domain', '')
    
    if custom_domain:
        # Use custom domain (e.g., https://aibazaar.store)
        base_url = custom_domain.rstrip('/')
        if not base_url.startswith('http'):
            base_url = f"https://{base_url}"
    else:
        # Fallback to environment variable
        base_url = os.environ.get('REACT_APP_BACKEND_URL', 'https://credential-delivery.preview.emergentagent.com')
    
    logger.info(f"[ZiniPay] Using base URL: {base_url}")
    
    payload = {
        "amount": str(amount),
        "redirect_url": f"{base_url}/api/zinipay/success?invoice_id={invoice_id}",
        "cancel_url": f"{base_url}/api/zinipay/cancel?invoice_id={invoice_id}",
        "webhook_url": f"{base_url}/api/zinipay/webhook",
        "cus_name": username or f"User_{user_telegram_id}",
        "cus_email": f"user_{user_telegram_id}@telegram.bot",
        "metadata": {
            "telegram_id": str(user_telegram_id),
            "invoice_id": invoice_id,
            "amount": amount
        }
    }
    
    headers = {
        "zini-api-key": ZINIPAY_API_KEY,
        "Content-Type": "application/json"
    }
    
    try:
        response = requests.post(ZINIPAY_CREATE_URL, json=payload, headers=headers, timeout=30)
        data = response.json()
        
        logger.info(f"[ZiniPay] Create payment response: {data}")
        
        if data.get('status') == True:
            # Store pending payment in database
            await db.zinipay_payments.insert_one({
                "invoice_id": invoice_id,
                "telegram_id": str(user_telegram_id),
                "amount": amount,
                "status": "pending",
                "payment_url": data.get('payment_url'),
                "created_at": datetime.now(timezone.utc).isoformat()
            })
            
            return data.get('payment_url'), None
        else:
            return None, data.get('message', 'Failed to create payment')
    except Exception as e:
        logger.error(f"[ZiniPay] Error creating payment: {e}")
        return None, str(e)

async def verify_zinipay_payment(invoice_id: str):
    """Verify a ZiniPay payment status"""
    import requests
    
    if not ZINIPAY_API_KEY:
        return None, "ZiniPay not configured"
    
    payload = {
        "invoiceId": invoice_id,
        "apiKey": ZINIPAY_API_KEY
    }
    
    headers = {
        "zini-api-key": ZINIPAY_API_KEY,
        "Content-Type": "application/json"
    }
    
    try:
        response = requests.post(ZINIPAY_VERIFY_URL, json=payload, headers=headers, timeout=30)
        data = response.json()
        
        logger.info(f"[ZiniPay] Verify payment response: {data}")
        return data, None
    except Exception as e:
        logger.error(f"[ZiniPay] Error verifying payment: {e}")
        return None, str(e)

@api_router.post("/zinipay/webhook")
async def zinipay_webhook(request: Request):
    """Handle ZiniPay webhook for payment completion"""
    try:
        data = await request.json()
        logger.info(f"[ZiniPay Webhook] Received: {data}")
        
        invoice_id = data.get('invoiceId') or data.get('invoice_id')
        status = data.get('status', '').upper()
        transaction_id = data.get('transaction_id', '')
        payment_method = data.get('paymentMethod', 'Unknown')
        
        if not invoice_id:
            # Try to extract from metadata
            metadata = data.get('metadata', {})
            if isinstance(metadata, str):
                metadata = json.loads(metadata)
            invoice_id = metadata.get('invoice_id')
        
        if not invoice_id:
            logger.error("[ZiniPay Webhook] No invoice_id found")
            return {"status": "error", "message": "No invoice_id"}
        
        # Find pending payment
        payment = await db.zinipay_payments.find_one({"invoice_id": invoice_id})
        
        if not payment:
            logger.error(f"[ZiniPay Webhook] Payment not found: {invoice_id}")
            return {"status": "error", "message": "Payment not found"}
        
        if payment.get('status') == 'completed':
            logger.info(f"[ZiniPay Webhook] Payment already completed: {invoice_id}")
            return {"status": "ok", "message": "Already processed"}
        
        # Check if payment is successful
        if status in ['COMPLETED', 'SUCCESS', 'PAID']:
            telegram_id = payment.get('telegram_id')
            amount = payment.get('amount', 0)
            
            # Update user balance
            result = await db.users.update_one(
                {"telegram_id": telegram_id},
                {"$inc": {"balance": amount}}
            )
            
            # Update payment status
            await db.zinipay_payments.update_one(
                {"invoice_id": invoice_id},
                {"$set": {
                    "status": "completed",
                    "transaction_id": transaction_id,
                    "payment_method": payment_method,
                    "completed_at": datetime.now(timezone.utc).isoformat()
                }}
            )
            
            # Record deposit transaction
            await db.transactions.insert_one({
                "id": generate_id(),
                "telegram_id": telegram_id,
                "type": "deposit",
                "amount": amount,
                "currency": "BDT",
                "method": f"Mobile Payment ({payment_method})",
                "status": "completed",
                "transaction_id": transaction_id,
                "created_at": datetime.now(timezone.utc).isoformat()
            })
            
            # Notify user via Telegram
            try:
                user = await db.users.find_one({"telegram_id": telegram_id})
                new_balance = user.get('balance', 0) if user else amount
                
                await bot.send_message(
                    chat_id=int(telegram_id),
                    text=f"""
✅ *Payment Successful!*

━━━━━━━━━━━━━━━━━━━━
💰 Amount: *৳{amount:.2f}*
💳 Method: *{payment_method}*
🧾 Transaction: `{transaction_id}`
━━━━━━━━━━━━━━━━━━━━
💵 New Balance: *৳{new_balance:.2f}*
━━━━━━━━━━━━━━━━━━━━

Thank you for your deposit! 🎉
""",
                    parse_mode='Markdown'
                )
            except Exception as e:
                logger.error(f"[ZiniPay] Failed to notify user: {e}")
            
            logger.info(f"[ZiniPay Webhook] Payment completed: {invoice_id}, User: {telegram_id}, Amount: {amount}")
            return {"status": "ok", "message": "Payment processed"}
        else:
            # Payment failed or cancelled
            await db.zinipay_payments.update_one(
                {"invoice_id": invoice_id},
                {"$set": {"status": "failed", "failed_at": datetime.now(timezone.utc).isoformat()}}
            )
            return {"status": "ok", "message": "Payment status updated"}
            
    except Exception as e:
        logger.error(f"[ZiniPay Webhook] Error: {e}")
        return {"status": "error", "message": str(e)}

@api_router.get("/zinipay/success")
async def zinipay_success(invoice_id: str = None):
    """Handle ZiniPay success redirect"""
    if invoice_id:
        # Verify payment
        payment = await db.zinipay_payments.find_one({"invoice_id": invoice_id})
        if payment:
            return HTMLResponse(content=f"""
            <html>
            <head>
                <title>Payment Successful</title>
                <style>
                    body {{ font-family: Arial, sans-serif; text-align: center; padding: 50px; background: #1a1a2e; color: white; }}
                    .success {{ color: #00ff88; font-size: 24px; }}
                    .info {{ margin: 20px 0; }}
                </style>
            </head>
            <body>
                <h1 class="success">✅ Payment Successful!</h1>
                <div class="info">
                    <p>Amount: ৳{payment.get('amount', 0):.2f}</p>
                    <p>Your balance has been updated.</p>
                    <p>Please return to Telegram to continue.</p>
                </div>
                <a href="https://t.me/" style="color: #00aaff;">Return to Telegram</a>
            </body>
            </html>
            """)
    
    return HTMLResponse(content="<h1>Payment processed. Return to Telegram.</h1>")

@api_router.get("/zinipay/cancel")
async def zinipay_cancel(invoice_id: str = None):
    """Handle ZiniPay cancel redirect"""
    if invoice_id:
        await db.zinipay_payments.update_one(
            {"invoice_id": invoice_id},
            {"$set": {"status": "cancelled", "cancelled_at": datetime.now(timezone.utc).isoformat()}}
        )
    
    return HTMLResponse(content="""
    <html>
    <head>
        <title>Payment Cancelled</title>
        <style>
            body { font-family: Arial, sans-serif; text-align: center; padding: 50px; background: #1a1a2e; color: white; }
            .cancelled { color: #ff6b6b; font-size: 24px; }
        </style>
    </head>
    <body>
        <h1 class="cancelled">❌ Payment Cancelled</h1>
        <p>Your payment was cancelled. No amount was deducted.</p>
        <a href="https://t.me/" style="color: #00aaff;">Return to Telegram</a>
    </body>
    </html>
    """)

# Settings
@api_router.get("/admin/settings")
async def get_settings_api():
    settings = await get_settings()
    settings.pop('admin_password_hash', None)
    
    # Add current tokens (masked for display)
    settings['bot_token'] = TELEGRAM_BOT_TOKEN or ""
    settings['cryptopay_token'] = CRYPTOPAY_API_TOKEN or ""
    
    return settings

# Public settings (for frontend - no sensitive data)
@api_router.get("/settings/public")
async def get_public_settings():
    """Get public settings for frontend (no sensitive data)"""
    settings = await get_settings()
    return {
        "shop_name": settings.get("shop_name", "Ai Bazaar"),
        "shop_logo": settings.get("shop_logo", ""),
        "shop_tagline": settings.get("shop_tagline", ""),
        "support_channels": settings.get("support_channels", {}),
        "social_groups": settings.get("social_groups", {}),
        "deposit_agent_username": settings.get("deposit_agent_username", "OGM010")
    }

@api_router.put("/admin/settings")
async def update_settings(settings_update: SettingsUpdate):
    update_dict = {}
    
    if settings_update.exchange_rate is not None:
        update_dict["exchange_rate"] = settings_update.exchange_rate
    
    if settings_update.payment_methods is not None:
        update_dict["payment_methods"] = settings_update.payment_methods
    
    if settings_update.reseller_price_per_account is not None:
        update_dict["reseller_price_per_account"] = settings_update.reseller_price_per_account
    
    if settings_update.download_cookies_price is not None:
        update_dict["download_cookies_price"] = settings_update.download_cookies_price
    
    if settings_update.reseller_discount_percent is not None:
        update_dict["reseller_discount_percent"] = settings_update.reseller_discount_percent
    
    if settings_update.support_channels is not None:
        update_dict["support_channels"] = settings_update.support_channels
    
    if settings_update.welcome_message is not None:
        update_dict["welcome_message"] = settings_update.welcome_message
    
    if settings_update.terms_reseller is not None:
        update_dict["terms_reseller"] = settings_update.terms_reseller
    
    if settings_update.terms_ai_credit is not None:
        update_dict["terms_ai_credit"] = settings_update.terms_ai_credit
    
    if settings_update.terms_download is not None:
        update_dict["terms_download"] = settings_update.terms_download
    
    if settings_update.deposit_agent_username is not None:
        update_dict["deposit_agent_username"] = settings_update.deposit_agent_username
    
    if settings_update.admin_password:
        update_dict["admin_password_hash"] = hash_password(settings_update.admin_password)
    
    # Handle bot token update - store in settings and update .env
    bot_restart_needed = False
    if settings_update.bot_token and settings_update.bot_token.strip():
        update_dict["bot_token"] = settings_update.bot_token.strip()
        # Update .env file
        env_path = ROOT_DIR / '.env'
        env_content = env_path.read_text()
        if 'TELEGRAM_BOT_TOKEN=' in env_content:
            import re
            env_content = re.sub(r'TELEGRAM_BOT_TOKEN=.*', f'TELEGRAM_BOT_TOKEN="{settings_update.bot_token.strip()}"', env_content)
        else:
            env_content += f'\nTELEGRAM_BOT_TOKEN="{settings_update.bot_token.strip()}"'
        env_path.write_text(env_content)
        bot_restart_needed = True
        logger.info("Bot token updated in .env")
    
    # Handle CryptoPay token update
    if settings_update.cryptopay_token and settings_update.cryptopay_token.strip():
        update_dict["cryptopay_token"] = settings_update.cryptopay_token.strip()
        # Update .env file
        env_path = ROOT_DIR / '.env'
        env_content = env_path.read_text()
        if 'CRYPTOPAY_API_TOKEN=' in env_content:
            import re
            env_content = re.sub(r'CRYPTOPAY_API_TOKEN=.*', f'CRYPTOPAY_API_TOKEN={settings_update.cryptopay_token.strip()}', env_content)
        else:
            env_content += f'\nCRYPTOPAY_API_TOKEN={settings_update.cryptopay_token.strip()}'
        env_path.write_text(env_content)
        logger.info("CryptoPay token updated in .env")
    
    # Website checkout validation settings
    if settings_update.skip_cookie_validation is not None:
        update_dict["skip_cookie_validation"] = settings_update.skip_cookie_validation
    
    if settings_update.auto_swap_invalid_cookies is not None:
        update_dict["auto_swap_invalid_cookies"] = settings_update.auto_swap_invalid_cookies
    
    # Freepik settings
    if settings_update.freepik_api_key is not None:
        update_dict["freepik_api_key"] = settings_update.freepik_api_key
    
    if settings_update.freepik_download_price is not None:
        update_dict["freepik_download_price"] = settings_update.freepik_download_price
    
    if settings_update.freepik_free_enabled is not None:
        update_dict["freepik_free_enabled"] = settings_update.freepik_free_enabled
    
    if settings_update.freepik_free_daily_limit is not None:
        update_dict["freepik_free_daily_limit"] = settings_update.freepik_free_daily_limit
    
    if settings_update.shop_name is not None:
        update_dict["shop_name"] = settings_update.shop_name
    
    if settings_update.shop_logo is not None:
        update_dict["shop_logo"] = settings_update.shop_logo
    
    # Social group links
    if settings_update.social_groups is not None:
        update_dict["social_groups"] = settings_update.social_groups
    
    # Custom domain for payment callbacks
    if settings_update.custom_domain is not None:
        update_dict["custom_domain"] = settings_update.custom_domain
    
    # Web payment methods (separate from bot)
    if settings_update.web_payment_methods is not None:
        update_dict["web_payment_methods"] = settings_update.web_payment_methods
    
    if update_dict:
        await db.settings.update_one(
            {"type": "global"},
            {"$set": update_dict},
            upsert=True
        )
    
    return {"success": True, "bot_restart_needed": bot_restart_needed}

# Purchases
@api_router.get("/admin/purchases")
async def get_purchases():
    purchases = await db.purchases.find({}, {"_id": 0}).to_list(1000)
    return purchases

# Bot status
@api_router.get("/bot/status")
async def get_bot_status():
    global telegram_app
    try:
        # Use telegram_app if available (it has the correct token)
        if telegram_app and telegram_app.bot:
            bot_info = await telegram_app.bot.get_me()
            return {
                "running": True,
                "username": bot_info.username,
                "name": bot_info.first_name
            }
        else:
            return {"running": False, "error": "Bot not started"}
    except Exception as e:
        return {"running": False, "error": str(e)}

# ============== STORE API ENDPOINTS ==============

# Store Auth Models
class StoreUserCreate(BaseModel):
    name: str
    email: str
    password: str

class StoreUserLogin(BaseModel):
    email: str
    password: str

class EmailVerificationRequest(BaseModel):
    email: str
    code: str

class ForgotPasswordRequest(BaseModel):
    email: str

class ResetPasswordRequest(BaseModel):
    email: str
    code: str
    new_password: str

class StoreCheckout(BaseModel):
    user_id: str
    items: List[dict]
    payment_method: str
    total: float
    folder_id: Optional[str] = None  # For product folder purchases

class StoreProductCreate(BaseModel):
    name: str
    description: Optional[str] = ""
    category: str = "ai-tools"
    price: float
    original_price: Optional[float] = None
    delivery_content: Optional[str] = ""
    delivery_type: str = "credentials"
    image_url: Optional[str] = ""
    stock_quantity: int = 1
    is_active: bool = True
    featured: bool = False
    has_variants: bool = False
    variants: List[dict] = []

# ============== ADMIN STORE PRODUCT MANAGEMENT ==============

@api_router.get("/admin/store-products")
async def get_admin_store_products():
    """Get all store products for admin management"""
    products = await db.store_products.find({}, {"_id": 0}).to_list(500)
    return {"products": products}

@api_router.post("/admin/store-products")
async def create_store_product(product: StoreProductCreate):
    """Create a new store product"""
    product_id = generate_id()
    product_data = {
        "id": product_id,
        **product.model_dump(),
        "sold_count": 0,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    await db.store_products.insert_one(product_data)
    return {"success": True, "product": {k: v for k, v in product_data.items() if k != "_id"}}

@api_router.put("/admin/store-products/{product_id}")
async def update_store_product(product_id: str, product: StoreProductCreate):
    """Update an existing store product"""
    update_data = {
        **product.model_dump(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    result = await db.store_products.update_one(
        {"id": product_id},
        {"$set": update_data}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Product not found")
    return {"success": True}

@api_router.delete("/admin/store-products/{product_id}")
async def delete_store_product(product_id: str):
    """Delete a store product"""
    result = await db.store_products.delete_one({"id": product_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Product not found")
    return {"success": True}

# ============== IMAGE UPLOAD ==============

@api_router.post("/admin/upload-image")
async def upload_product_image(file: UploadFile = File(...)):
    """Upload a product image and return the URL"""
    # Validate file type
    allowed_types = ["image/jpeg", "image/png", "image/webp", "image/gif"]
    if file.content_type not in allowed_types:
        raise HTTPException(status_code=400, detail="Invalid file type. Allowed: JPG, PNG, WebP, GIF")
    
    # Generate unique filename
    ext = file.filename.split(".")[-1] if "." in file.filename else "jpg"
    filename = f"{generate_id()}.{ext}"
    
    # Save file
    upload_dir = Path(__file__).parent / "uploads" / "products"
    upload_dir.mkdir(parents=True, exist_ok=True)
    file_path = upload_dir / filename
    
    with open(file_path, "wb") as f:
        content = await file.read()
        f.write(content)
    
    # Return the URL path
    image_url = f"/api/uploads/products/{filename}"
    return {"success": True, "image_url": image_url, "filename": filename}

@api_router.post("/admin/upload-logo")
async def upload_shop_logo(file: UploadFile = File(...)):
    """Upload shop logo and return the URL"""
    # Validate file type
    allowed_types = ["image/jpeg", "image/png", "image/webp", "image/gif"]
    if file.content_type not in allowed_types:
        raise HTTPException(status_code=400, detail="Invalid file type. Allowed: JPG, PNG, WebP, GIF")
    
    # Generate unique filename
    ext = file.filename.split(".")[-1] if "." in file.filename else "png"
    filename = f"shop_logo_{generate_id()}.{ext}"
    
    # Save file
    upload_dir = Path(__file__).parent / "uploads" / "logos"
    upload_dir.mkdir(parents=True, exist_ok=True)
    file_path = upload_dir / filename
    
    with open(file_path, "wb") as f:
        content = await file.read()
        f.write(content)
    
    # Return the URL path
    logo_url = f"/api/uploads/logos/{filename}"
    return {"success": True, "url": logo_url, "filename": filename}

@api_router.get("/uploads/logos/{filename}")
async def serve_logo_image(filename: str):
    """Serve uploaded logo images"""
    from fastapi.responses import FileResponse
    file_path = Path(__file__).parent / "uploads" / "logos" / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Image not found")
    return FileResponse(file_path)

@api_router.get("/uploads/products/{filename}")
async def serve_product_image(filename: str):
    """Serve uploaded product images"""
    from fastapi.responses import FileResponse
    file_path = Path(__file__).parent / "uploads" / "products" / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Image not found")
    return FileResponse(file_path)

@api_router.get("/uploads/sliders/{filename}")
async def serve_slider_image(filename: str):
    """Serve uploaded slider images"""
    from fastapi.responses import FileResponse
    file_path = Path(__file__).parent / "uploads" / "sliders" / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Image not found")
    return FileResponse(file_path)

# ============== CSV BULK IMPORT ==============

@api_router.post("/admin/store-products/bulk-import")
async def bulk_import_products(file: UploadFile = File(...)):
    """
    Bulk import products from CSV file.
    CSV format: name,description,category,price,original_price,delivery_content,delivery_type,stock_quantity,is_active,featured
    """
    import csv
    import io
    
    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="Please upload a CSV file")
    
    content = await file.read()
    decoded = content.decode('utf-8')
    
    # Parse CSV
    reader = csv.DictReader(io.StringIO(decoded))
    
    created_count = 0
    errors = []
    
    for row_num, row in enumerate(reader, start=2):  # Start at 2 (row 1 is header)
        try:
            # Validate required fields
            if not row.get('name') or not row.get('price'):
                errors.append(f"Row {row_num}: Missing required fields (name, price)")
                continue
            
            product_id = generate_id()
            product_data = {
                "id": product_id,
                "name": row.get('name', '').strip(),
                "description": row.get('description', '').strip(),
                "category": row.get('category', 'ai-tools').strip().lower().replace(' ', '-'),
                "price": float(row.get('price', 0)),
                "original_price": float(row.get('original_price')) if row.get('original_price') else None,
                "delivery_content": row.get('delivery_content', '').strip(),
                "delivery_type": row.get('delivery_type', 'credentials').strip(),
                "image_url": row.get('image_url', '').strip(),
                "stock_quantity": int(row.get('stock_quantity', 1)) if row.get('stock_quantity') else 1,
                "is_active": row.get('is_active', 'true').lower() in ['true', '1', 'yes'],
                "featured": row.get('featured', 'false').lower() in ['true', '1', 'yes'],
                "sold_count": 0,
                "created_at": datetime.now(timezone.utc).isoformat(),
                "updated_at": datetime.now(timezone.utc).isoformat()
            }
            
            await db.store_products.insert_one(product_data)
            created_count += 1
            
        except Exception as e:
            errors.append(f"Row {row_num}: {str(e)}")
    
    return {
        "success": True,
        "created_count": created_count,
        "errors": errors,
        "message": f"Successfully imported {created_count} products" + (f" with {len(errors)} errors" if errors else "")
    }

@api_router.get("/admin/store-products/csv-template")
async def get_csv_template():
    """Download CSV template for bulk import"""
    from fastapi.responses import Response
    
    template = """name,description,category,price,original_price,delivery_content,delivery_type,stock_quantity,is_active,featured
Netflix Premium 1 Month,Premium Netflix account with 4K streaming,streaming,199,499,"Email: demo@netflix.com
Password: demo123",credentials,10,true,true
Spotify Premium 3 Months,Ad-free music streaming,streaming,249,399,Email: demo@spotify.com,credentials,15,true,false
NordVPN 1 Year,Fast & secure VPN service,vpn,599,999,Activation code will be sent,instructions,8,true,true
ChatGPT Plus 1 Month,GPT-4 access with faster responses,ai-tools,350,500,Login credentials,credentials,20,true,true"""
    
    return Response(
        content=template,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=products_template.csv"}
    )


# ============== STORE AUTH ENDPOINTS ==============

class TelegramLoginRequest(BaseModel):
    telegram_id: str

class GoogleLoginRequest(BaseModel):
    session_id: str

# Google OAuth Login
@api_router.post("/store/auth/google")
async def store_google_login(data: GoogleLoginRequest):
    """Login/Register with Google OAuth via Emergent Auth"""
    try:
        # Exchange session_id for user data from Emergent Auth
        async with httpx.AsyncClient() as client:
            response = await client.get(
                "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
                headers={"X-Session-ID": data.session_id}
            )
            
            if response.status_code != 200:
                raise HTTPException(status_code=401, detail="Invalid session")
            
            google_data = response.json()
    except Exception as e:
        logger.error(f"Google auth error: {e}")
        raise HTTPException(status_code=401, detail="Google authentication failed")
    
    email = google_data.get("email", "").lower()
    name = google_data.get("name", "")
    picture = google_data.get("picture", "")
    
    if not email:
        raise HTTPException(status_code=400, detail="Email not provided by Google")
    
    # Check if user exists
    existing_user = await db.store_users.find_one({"email": email})
    
    if existing_user:
        # Update existing user
        await db.store_users.update_one(
            {"email": email},
            {"$set": {
                "name": name or existing_user.get("name"),
                "picture": picture,
                "last_login": datetime.now(timezone.utc).isoformat(),
                "auth_provider": "google"
            }}
        )
        user = await db.store_users.find_one({"email": email}, {"_id": 0, "password_hash": 0})
    else:
        # Create new user
        user_id = generate_id()
        user = {
            "id": user_id,
            "name": name,
            "email": email,
            "picture": picture,
            "balance": 0.0,
            "purchases_count": 0,
            "auth_provider": "google",
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.store_users.insert_one(user)
    
    return {
        "success": True,
        "user": {
            "id": user.get("id"),
            "name": user.get("name"),
            "email": user.get("email"),
            "picture": user.get("picture"),
            "balance": user.get("balance", 0.0),
            "purchases_count": user.get("purchases_count", 0),
            "auth_provider": "google"
        }
    }

# Telegram ID Login
@api_router.post("/store/auth/telegram")
async def store_telegram_login(data: TelegramLoginRequest):
    """Login with Telegram User ID - verifies against bot users database"""
    telegram_id = data.telegram_id.strip()
    
    # Validate telegram_id is numeric
    if not telegram_id.isdigit():
        raise HTTPException(status_code=400, detail="Invalid Telegram ID format")
    
    # Look up user in bot's users collection (using telegram_id as string)
    bot_user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    
    if not bot_user:
        # Also try with integer
        bot_user = await db.users.find_one({"telegram_id": int(telegram_id)}, {"_id": 0})
    
    if not bot_user:
        raise HTTPException(
            status_code=404, 
            detail="User not found. Please start our Telegram bot first by sending /start command."
        )
    
    telegram_id_str = str(telegram_id)
    
    # Get user's purchase history from bot
    purchases = await db.purchases.find(
        {"$or": [{"user_id": telegram_id_str}, {"user_id": int(telegram_id)}, {"telegram_id": telegram_id_str}]},
        {"_id": 0}
    ).sort("purchased_at", -1).to_list(100)
    
    # Check if store_user exists for this telegram user
    existing_store_user = await db.store_users.find_one({"telegram_id": telegram_id_str})
    
    if existing_store_user:
        # Update with latest bot data
        await db.store_users.update_one(
            {"telegram_id": telegram_id_str},
            {"$set": {
                "name": bot_user.get("first_name", "") or bot_user.get("username", f"User {telegram_id}"),
                "telegram_username": bot_user.get("username"),
                "balance": bot_user.get("balance", 0.0),
                "last_login": datetime.now(timezone.utc).isoformat()
            }}
        )
        store_user = await db.store_users.find_one({"telegram_id": telegram_id_str}, {"_id": 0, "password_hash": 0})
    else:
        # Create new store user linked to telegram
        user_id = generate_id()
        full_name = bot_user.get("first_name", "") or bot_user.get("username", f"User {telegram_id}")
        store_user = {
            "id": user_id,
            "telegram_id": telegram_id_str,
            "telegram_username": bot_user.get("username"),
            "name": full_name,
            "balance": bot_user.get("balance", 0.0),
            "purchases_count": bot_user.get("total_purchases", len(purchases)),
            "auth_provider": "telegram",
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.store_users.insert_one(store_user)
    
    return {
        "success": True,
        "user": {
            "id": store_user.get("id"),
            "telegram_id": telegram_id_str,
            "telegram_username": bot_user.get("username"),
            "name": store_user.get("name"),
            "balance": bot_user.get("balance", 0.0),
            "purchases_count": bot_user.get("total_purchases", len(purchases)),
            "auth_provider": "telegram",
            "is_premium": bot_user.get("is_premium", False),
            "is_reseller": bot_user.get("is_reseller", False),
            "membership_type": bot_user.get("membership_type"),
            "currency": bot_user.get("currency", "BDT")
        }
    }

# Email Template Helper
def get_email_template(title: str, content: str, otp_code: str = None, shop_name: str = "Ai Bazaar", shop_logo: str = "", template_type: str = "default"):
    """Generate simple, mobile-friendly HTML email template for OTP and verification"""
    
    # Simple color scheme
    primary_color = "#10b981"
    if template_type == "reset":
        primary_color = "#ef4444"
    elif template_type == "info":
        primary_color = "#3b82f6"
    
    otp_section = ""
    if otp_code:
        otp_section = f"""
        <div style="background: {primary_color}; padding: 25px 15px; border-radius: 12px; text-align: center; margin: 25px 0;">
            <p style="color: rgba(255,255,255,0.9); font-size: 11px; margin: 0 0 12px 0; text-transform: uppercase; letter-spacing: 2px; font-weight: 600;">Verification Code</p>
            <div style="background: rgba(255,255,255,0.15); border-radius: 10px; padding: 12px 8px; display: inline-block;">
                <span style="color: #ffffff; font-size: 32px; letter-spacing: 8px; font-weight: 800; font-family: 'Courier New', monospace;">{otp_code}</span>
            </div>
            <p style="color: rgba(255,255,255,0.8); font-size: 11px; margin: 12px 0 0 0;">Expires in 1 hour</p>
        </div>
        """
    
    # Logo section - show image if available, otherwise show text logo
    logo_html = ""
    if shop_logo and shop_logo.startswith('http'):
        logo_html = f'<img src="{shop_logo}" alt="{shop_name}" style="width: 50px; height: 50px; border-radius: 12px; object-fit: cover; margin-bottom: 10px;">'
    
    return f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
    </head>
    <body style="margin: 0; padding: 0; background-color: #f3f4f6; font-family: Arial, sans-serif;">
        <div style="max-width: 500px; margin: 0 auto; padding: 20px 15px;">
            <div style="background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 2px 10px rgba(0, 0, 0, 0.08);">
                
                <!-- Header with Logo -->
                <div style="background: #1e293b; padding: 25px 20px; text-align: center;">
                    {logo_html}
                    <h1 style="color: #ffffff; font-size: 20px; margin: 0; font-weight: 700;">{shop_name}</h1>
                    <p style="color: rgba(255,255,255,0.6); font-size: 11px; margin: 5px 0 0 0;">Premium Digital Assets</p>
                </div>
                
                <!-- Content -->
                <div style="padding: 25px 20px;">
                    <h2 style="color: #1e293b; font-size: 18px; margin: 0 0 15px 0; font-weight: 600;">{title}</h2>
                    <div style="color: #64748b; font-size: 14px; line-height: 1.6;">{content}</div>
                    {otp_section}
                    <p style="color: #94a3b8; font-size: 12px; margin-top: 20px;">
                        If you didn't request this, please ignore this email.
                    </p>
                </div>
                
                <!-- Footer -->
                <div style="padding: 15px 20px; background: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center;">
                    <p style="color: #94a3b8; font-size: 11px; margin: 0;">
                        © 2024 {shop_name} • <a href="https://aibazaar.store" style="color: {primary_color}; text-decoration: none;">aibazaar.store</a>
                    </p>
                </div>
            </div>
        </div>
    </body>
    </html>
    """

def get_transaction_email_template(
    title: str,
    user_name: str,
    amount: float,
    transaction_type: str,
    details: dict,
    shop_name: str = "Ai Bazaar",
    shop_logo: str = ""
):
    """Generate beautiful transaction email template"""
    
    # Icon and color based on transaction type
    type_config = {
        "deposit": {"icon": "💰", "color": "#10b981", "gradient": "135deg, #10b981 0%, #059669 100%", "label": "Deposit Approved"},
        "purchase": {"icon": "🛒", "color": "#3b82f6", "gradient": "135deg, #3b82f6 0%, #2563eb 100%", "label": "Purchase Complete"},
        "refund": {"icon": "↩️", "color": "#f59e0b", "gradient": "135deg, #f59e0b 0%, #d97706 100%", "label": "Refund Processed"},
        "withdrawal": {"icon": "📤", "color": "#8b5cf6", "gradient": "135deg, #8b5cf6 0%, #7c3aed 100%", "label": "Withdrawal Complete"},
    }
    
    config = type_config.get(transaction_type, type_config["deposit"])
    
    # Build details rows
    details_html = ""
    for key, value in details.items():
        details_html += f"""
        <tr>
            <td style="padding: 12px 0; color: #64748b; font-size: 14px; border-bottom: 1px solid #f1f5f9;">{key}</td>
            <td style="padding: 12px 0; text-align: right; color: #1e293b; font-size: 14px; font-weight: 500; border-bottom: 1px solid #f1f5f9;">{value}</td>
        </tr>
        """
    
    logo_section = f'<img src="{shop_logo}" alt="{shop_name}" style="width: 50px; height: 50px; border-radius: 12px; object-fit: cover;">' if shop_logo and shop_logo.startswith('http') else f'''
    <div style="width: 50px; height: 50px; background: linear-gradient({config['gradient']}); border-radius: 12px; display: inline-flex; align-items: center; justify-content: center;">
        <span style="color: white; font-size: 20px; font-weight: 800;">AI</span>
    </div>
    '''
    
    return f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
    </head>
    <body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;">
        <div style="max-width: 600px; margin: 0 auto; padding: 40px 20px;">
            
            <div style="background: #ffffff; border-radius: 28px; overflow: hidden; box-shadow: 0 20px 60px rgba(0, 0, 0, 0.08);">
                
                <!-- Header -->
                <div style="background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); padding: 35px; text-align: center;">
                    {logo_section}
                    <h1 style="color: #ffffff; font-size: 22px; margin: 15px 0 0 0; font-weight: 700;">{shop_name}</h1>
                </div>
                
                <!-- Status Badge -->
                <div style="text-align: center; margin-top: -25px; position: relative; z-index: 10;">
                    <div style="display: inline-block; background: linear-gradient({config['gradient']}); color: white; padding: 14px 30px; border-radius: 50px; font-weight: 700; font-size: 15px; box-shadow: 0 8px 25px rgba(0,0,0,0.15);">
                        {config['icon']} {config['label']}
                    </div>
                </div>
                
                <!-- Content -->
                <div style="padding: 40px;">
                    <p style="color: #475569; font-size: 15px; margin: 0 0 25px 0; line-height: 1.6;">
                        Hello <strong style="color: #0f172a;">{user_name}</strong>,<br>
                        {title}
                    </p>
                    
                    <!-- Amount Display -->
                    <div style="background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%); border-radius: 20px; padding: 30px; text-align: center; margin: 25px 0; border: 1px solid #e2e8f0;">
                        <p style="color: #64748b; font-size: 13px; margin: 0 0 8px 0; text-transform: uppercase; letter-spacing: 1px;">Amount</p>
                        <h2 style="color: {config['color']}; font-size: 38px; margin: 0; font-weight: 800;">৳{amount:.2f}</h2>
                    </div>
                    
                    <!-- Transaction Details -->
                    <div style="background: #ffffff; border-radius: 16px; padding: 20px; border: 1px solid #e2e8f0;">
                        <h3 style="color: #0f172a; font-size: 14px; margin: 0 0 15px 0; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;">Transaction Details</h3>
                        <table style="width: 100%; border-collapse: collapse;">
                            {details_html}
                        </table>
                    </div>
                    
                    <!-- Help Section -->
                    <div style="background: #fffbeb; border-radius: 14px; padding: 18px; margin-top: 25px; border-left: 4px solid #f59e0b;">
                        <p style="color: #92400e; font-size: 13px; margin: 0; line-height: 1.6;">
                            💬 <strong>Need help?</strong> Contact us on WhatsApp: <a href="https://wa.me/8801618337868" style="color: #10b981; text-decoration: none; font-weight: 600;">+8801618337868</a>
                        </p>
                    </div>
                </div>
                
                <!-- Footer -->
                <div style="padding: 25px 40px; background: #0f172a; text-align: center;">
                    <p style="color: rgba(255,255,255,0.5); font-size: 11px; margin: 0;">
                        © 2024 {shop_name} • <a href="https://aibazaar.store" style="color: #10b981; text-decoration: none;">aibazaar.store</a>
                    </p>
                </div>
            </div>
        </div>
    </body>
    </html>
    """

# Store Auth
@api_router.post("/store/auth/register")
async def store_register(user_data: StoreUserCreate):
    # Check if email exists
    existing = await db.store_users.find_one({"email": user_data.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Generate verification code
    verification_code = ''.join([str(random.randint(0, 9)) for _ in range(6)])
    
    user_id = generate_id()
    user = {
        "id": user_id,
        "name": user_data.name,
        "email": user_data.email.lower(),
        "password_hash": hash_password(user_data.password),
        "balance": 0.0,
        "purchases_count": 0,
        "email_verified": False,
        "verification_code": verification_code,
        "verification_code_expires": (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat(),
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.store_users.insert_one(user)
    
    # Send verification email
    email_sent = False
    if BREVO_API_KEY or RESEND_API_KEY:
        try:
            settings = await get_settings()
            shop_name = settings.get('shop_name', 'Ai Bazaar')
            shop_logo = settings.get('shop_logo', '')
            
            email_html = get_email_template(
                title="Welcome to Ai Bazaar! 🎉",
                content=f"""
                    <p>Hi <strong>{user_data.name}</strong>,</p>
                    <p>Thank you for creating an account with us! To complete your registration and start exploring premium digital assets, please verify your email using the code below.</p>
                """,
                otp_code=verification_code,
                shop_name=shop_name,
                shop_logo=shop_logo,
                template_type="success"
            )
            
            send_email(user_data.email.lower(), f"🔐 Verify your email - {shop_name}", email_html)
            email_sent = True
            logger.info(f"Verification email sent to {user_data.email}")
        except Exception as e:
            logger.error(f"Failed to send verification email: {e}")
    
    return {
        "success": True,
        "email_sent": email_sent,
        "requires_verification": True,
        "user": {
            "id": user_id,
            "name": user_data.name,
            "email": user_data.email.lower(),
            "balance": 0.0,
            "purchases_count": 0,
            "email_verified": False,
            "created_at": user["created_at"]
        }
    }

@api_router.post("/store/auth/verify-email")
async def verify_email(data: EmailVerificationRequest):
    user = await db.store_users.find_one({"email": data.email.lower()})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    if user.get("email_verified"):
        return {"success": True, "message": "Email already verified"}
    
    stored_code = user.get("verification_code")
    expires = user.get("verification_code_expires")
    
    if not stored_code or stored_code != data.code:
        raise HTTPException(status_code=400, detail="Invalid verification code")
    
    if expires and datetime.fromisoformat(expires) < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Verification code expired")
    
    await db.store_users.update_one(
        {"email": data.email.lower()},
        {"$set": {"email_verified": True}, "$unset": {"verification_code": "", "verification_code_expires": ""}}
    )
    
    return {"success": True, "message": "Email verified successfully"}

@api_router.post("/store/auth/resend-verification")
async def resend_verification(data: ForgotPasswordRequest):
    user = await db.store_users.find_one({"email": data.email.lower()})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    if user.get("email_verified"):
        return {"success": True, "message": "Email already verified"}
    
    # Generate new code
    verification_code = ''.join([str(random.randint(0, 9)) for _ in range(6)])
    
    await db.store_users.update_one(
        {"email": data.email.lower()},
        {"$set": {
            "verification_code": verification_code,
            "verification_code_expires": (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat()
        }}
    )
    
    # Send email
    email_sent = False
    if BREVO_API_KEY or RESEND_API_KEY:
        try:
            settings = await get_settings()
            shop_name = settings.get('shop_name', 'Ai Bazaar')
            shop_logo = settings.get('shop_logo', '')
            
            email_html = get_email_template(
                title="New Verification Code 🔑",
                content=f"""
                    <p>Hi <strong>{user.get('name', 'there')}</strong>,</p>
                    <p>You requested a new verification code. Use the code below to verify your email address.</p>
                """,
                otp_code=verification_code,
                shop_name=shop_name,
                shop_logo=shop_logo,
                template_type="info"
            )
            
            send_email(data.email.lower(), f"🔐 Verify your email - {shop_name}", email_html)
            email_sent = True
        except Exception as e:
            logger.error(f"Failed to resend verification email: {e}")
    
    return {"success": True, "email_sent": email_sent}

@api_router.post("/store/auth/forgot-password")
async def forgot_password(data: ForgotPasswordRequest):
    user = await db.store_users.find_one({"email": data.email.lower()})
    if not user:
        # Don't reveal if email exists
        return {"success": True, "message": "If the email exists, a reset code has been sent"}
    
    # Generate reset code
    reset_code = ''.join([str(random.randint(0, 9)) for _ in range(6)])
    
    await db.store_users.update_one(
        {"email": data.email.lower()},
        {"$set": {
            "reset_code": reset_code,
            "reset_code_expires": (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat()
        }}
    )
    
    # Send email
    if BREVO_API_KEY or RESEND_API_KEY:
        try:
            settings = await get_settings()
            shop_name = settings.get('shop_name', 'Ai Bazaar')
            shop_logo = settings.get('shop_logo', '')
            
            email_html = get_email_template(
                title="Password Reset Request 🔒",
                content=f"""
                    <p>Hi <strong>{user.get('name', 'there')}</strong>,</p>
                    <p>We received a request to reset your password. Use the code below to create a new secure password.</p>
                    <p style="color: #64748b; font-size: 13px;">If you didn't request this, your account is still safe. Someone may have entered your email by mistake.</p>
                """,
                otp_code=reset_code,
                shop_name=shop_name,
                shop_logo=shop_logo,
                template_type="reset"
            )
            
            send_email(data.email.lower(), f"🔒 Reset your password - {shop_name}", email_html)
            logger.info(f"Password reset email sent to {data.email}")
        except Exception as e:
            logger.error(f"Failed to send reset email: {e}")
    
    return {"success": True, "message": "If the email exists, a reset code has been sent"}

@api_router.post("/store/auth/reset-password")
async def reset_password(data: ResetPasswordRequest):
    user = await db.store_users.find_one({"email": data.email.lower()})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    stored_code = user.get("reset_code")
    expires = user.get("reset_code_expires")
    
    if not stored_code or stored_code != data.code:
        raise HTTPException(status_code=400, detail="Invalid reset code")
    
    if expires and datetime.fromisoformat(expires) < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Reset code expired")
    
    # Update password
    await db.store_users.update_one(
        {"email": data.email.lower()},
        {
            "$set": {"password_hash": hash_password(data.new_password)},
            "$unset": {"reset_code": "", "reset_code_expires": ""}
        }
    )
    
    return {"success": True, "message": "Password reset successfully"}

@api_router.post("/store/auth/login")
async def store_login(credentials: StoreUserLogin):
    user = await db.store_users.find_one({"email": credentials.email.lower()})
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    if user.get("password_hash") != hash_password(credentials.password):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    # Check if email is verified
    if not user.get("email_verified", False):
        return {
            "success": False,
            "requires_verification": True,
            "message": "Please verify your email first"
        }
    
    return {
        "success": True,
        "user": {
            "id": user["id"],
            "name": user["name"],
            "email": user["email"],
            "balance": user.get("balance", 0.0),
            "purchases_count": user.get("purchases_count", 0),
            "email_verified": user.get("email_verified", False),
            "is_reseller": user.get("is_reseller", False),
            "created_at": user.get("created_at")
        }
    }

# Bot Purchases for Telegram Users
@api_router.get("/store/user/{telegram_id}/bot-purchases")
async def get_bot_purchases(telegram_id: str):
    """Get purchase history from Telegram bot for a user"""
    try:
        telegram_id_int = int(telegram_id)
    except ValueError:
        return {"purchases": []}
    
    purchases = await db.purchases.find(
        {"user_id": telegram_id_int},
        {"_id": 0}
    ).sort("purchased_at", -1).to_list(100)
    
    return {"purchases": purchases}


# Reseller Application
class ResellerApplication(BaseModel):
    name: str
    email: str
    phone: str
    telegram: Optional[str] = None
    platform_link: Optional[str] = None
    experience: Optional[str] = None
    reason: Optional[str] = None
    user_id: Optional[str] = None

@api_router.post("/reseller/apply")
async def apply_reseller(application: ResellerApplication):
    """Submit reseller application"""
    # Check if already applied
    existing = await db.reseller_applications.find_one({"email": application.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="You have already applied. We'll contact you soon.")
    
    app_data = {
        "id": generate_id(),
        "name": application.name,
        "email": application.email.lower(),
        "phone": application.phone,
        "telegram": application.telegram,
        "platform_link": application.platform_link,
        "experience": application.experience,
        "reason": application.reason,
        "user_id": application.user_id,
        "status": "pending",
        "applied_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.reseller_applications.insert_one(app_data)
    
    # Send notification email to admin if configured
    try:
        settings = await get_settings()
        shop_name = settings.get('shop_name', 'Ai Bazaar')
        admin_email = settings.get('admin_email', 'gokuxogm1@gmail.com')
        shop_logo = settings.get('shop_logo', '')
        
        email_html = get_email_template(
            title="🎯 New Reseller Application",
            content=f"""
                <p>A new reseller application has been submitted. Please review the details below:</p>
                
                <div style="background: #f8fafc; border-radius: 12px; padding: 20px; margin: 20px 0;">
                    <table style="width: 100%; border-collapse: collapse;">
                        <tr style="border-bottom: 1px solid #e2e8f0;">
                            <td style="padding: 12px 0; color: #64748b; font-weight: 500;">👤 Name</td>
                            <td style="padding: 12px 0; color: #1e293b; font-weight: 600;">{application.name}</td>
                        </tr>
                        <tr style="border-bottom: 1px solid #e2e8f0;">
                            <td style="padding: 12px 0; color: #64748b; font-weight: 500;">📧 Email</td>
                            <td style="padding: 12px 0; color: #1e293b;">{application.email}</td>
                        </tr>
                        <tr style="border-bottom: 1px solid #e2e8f0;">
                            <td style="padding: 12px 0; color: #64748b; font-weight: 500;">📱 Phone</td>
                            <td style="padding: 12px 0; color: #1e293b;">{application.phone}</td>
                        </tr>
                        <tr style="border-bottom: 1px solid #e2e8f0;">
                            <td style="padding: 12px 0; color: #64748b; font-weight: 500;">✈️ Telegram</td>
                            <td style="padding: 12px 0; color: #1e293b;">{application.telegram or 'N/A'}</td>
                        </tr>
                        <tr style="border-bottom: 1px solid #e2e8f0;">
                            <td style="padding: 12px 0; color: #64748b; font-weight: 500;">🔗 Platform</td>
                            <td style="padding: 12px 0;"><a href="{application.platform_link}" style="color: #10b981; text-decoration: none;">{application.platform_link or 'N/A'}</a></td>
                        </tr>
                        <tr style="border-bottom: 1px solid #e2e8f0;">
                            <td style="padding: 12px 0; color: #64748b; font-weight: 500;">📊 Experience</td>
                            <td style="padding: 12px 0; color: #1e293b;">{application.experience or 'N/A'}</td>
                        </tr>
                        <tr>
                            <td style="padding: 12px 0; color: #64748b; font-weight: 500;">💬 Reason</td>
                            <td style="padding: 12px 0; color: #1e293b;">{application.reason or 'N/A'}</td>
                        </tr>
                    </table>
                </div>
                
                <p style="text-align: center; margin-top: 20px;">
                    <a href="https://aibazaar.store/admin/resellers" style="display: inline-block; background: linear-gradient(135deg, #10b981 0%, #059669 100%); color: white; padding: 14px 30px; border-radius: 12px; text-decoration: none; font-weight: 600;">Review Application</a>
                </p>
            """,
            shop_name=shop_name,
            shop_logo=shop_logo,
            template_type="info"
        )
        send_email(admin_email, f"🎯 New Reseller Application - {shop_name}", email_html)
    except Exception as e:
        logger.error(f"Failed to send reseller notification: {e}")
    
    return {"success": True, "message": "Application submitted successfully"}

@api_router.get("/admin/reseller-applications")
async def get_reseller_applications():
    """Get all reseller applications (admin only)"""
    applications = await db.reseller_applications.find({}, {"_id": 0}).sort("applied_at", -1).to_list(100)
    return {"applications": applications}

@api_router.get("/admin/reseller-applications/count")
async def get_reseller_applications_count():
    """Get count of pending reseller applications"""
    count = await db.reseller_applications.count_documents({"status": "pending"})
    return {"count": count}

@api_router.put("/admin/reseller-applications/{app_id}")
async def update_reseller_application(app_id: str, status: str):
    """Update reseller application status (admin only)"""
    # First get the application to find the user
    application = await db.reseller_applications.find_one({"id": app_id})
    if not application:
        raise HTTPException(status_code=404, detail="Application not found")
    
    await db.reseller_applications.update_one(
        {"id": app_id},
        {"$set": {"status": status, "updated_at": datetime.now(timezone.utc).isoformat()}}
    )
    
    # If approved, set is_reseller on the user
    if status == "approved":
        user_id = application.get("user_id")
        if user_id:
            await db.store_users.update_one(
                {"id": user_id},
                {"$set": {"is_reseller": True}}
            )
    elif status == "rejected":
        user_id = application.get("user_id")
        if user_id:
            await db.store_users.update_one(
                {"id": user_id},
                {"$set": {"is_reseller": False}}
            )
    
    return {"success": True}

# Store Products
@api_router.get("/store/products")
async def get_store_products(category: str = None, sort: str = "newest", user_id: str = None):
    """Get products for shop page - same as homepage featured products + seller products"""
    products = []
    settings = await get_settings()
    
    # Check if user is an approved reseller
    is_reseller = False
    if user_id:
        user = await db.store_users.find_one({"id": user_id})
        if user and user.get("is_reseller", False):
            is_reseller = True
    
    # 1. Get product folders (Freepik, CapCut Pro, Dev etc.) - SAME AS HOMEPAGE
    folder_query = {"is_active": True}
    if category and category != "all":
        cat_doc = await db.categories.find_one({"name": {"$regex": f"^{re.escape(category)}$", "$options": "i"}})
        if cat_doc:
            folder_query["category_id"] = cat_doc.get("id")
    
    folders = await db.product_folders.find(folder_query, {"_id": 0}).to_list(200)
    
    # Default pricing for Freepik plans
    freepik_prices = {
        "Premium": 350,
        "Premium+": 450,
        "Essential": 250,
        "Business": 550,
        "Pro": 400,
    }
    
    for folder in folders:
        # Check stock based on folder type
        if folder.get("id") == "freepik-main":
            # Freepik folder: combine new bot-added stock (db.stock) + legacy (db.freepik_stock)
            stock_count = await freepik_stock_count()
            pipeline = [
                {"$match": {"sold": {"$ne": True}, "plan": {"$ne": None}}},
                {"$group": {"_id": None, "plans": {"$addToSet": "$plan"}}}
            ]
            stats = await freepik_stock_aggregate(pipeline)
            if stats:
                plans = list({p for s in stats for p in s.get("plans", [])})
                prices = [freepik_prices.get(p, 300) for p in plans if p]
                folder_price = min(prices) if prices else folder.get("price", folder.get("base_price", 300))
            else:
                folder_price = folder.get("price", folder.get("base_price", 300))
        elif folder.get("is_legacy_sync") and folder.get("legacy_collection") == "stock":
            stock_count = await db.stock.count_documents({"sold": {"$ne": True}})
            pipeline = [
                {"$match": {"sold": {"$ne": True}, "plan": {"$ne": None}}},
                {"$group": {"_id": None, "plans": {"$addToSet": "$plan"}}}
            ]
            stats = await db.stock.aggregate(pipeline).to_list(1)
            if stats:
                plans = stats[0].get("plans", [])
                prices = [freepik_prices.get(p, 300) for p in plans if p]
                folder_price = min(prices) if prices else folder.get("price", folder.get("base_price", 300))
            else:
                folder_price = folder.get("price", folder.get("base_price", 300))
        else:
            stock_count = await db.product_stock.count_documents({
                "folder_id": folder["id"],
                "is_sold": {"$ne": True}
            })
            folder_price = folder.get("price", folder.get("base_price", 0))
        
        products.append({
            "id": folder.get("id"),
            "name": folder.get("name", "Product"),
            "email": "",
            "description": folder.get("description", ""),
            "category": folder.get("category_id", "ai-tools"),
            "price": folder_price,
            "reseller_price": folder.get("reseller_price") if is_reseller else None,
            "original_price": folder.get("original_price"),
            "image": folder.get("image_url"),
            "credits": folder.get("credits"),
            "account_type": None,
            "plan": None,
            "product_type": "folder",
            "stock_count": stock_count,
            "delivery_type": folder.get("delivery_type", "instant")
        })
    
    # 2. Get featured products from approved sellers
    seller_query = {"is_active": True, "approval_status": "approved", "is_featured": True}
    if category and category != "all":
        seller_query["category"] = {"$regex": f"^{re.escape(category)}$", "$options": "i"}
    
    seller_products = await db.seller_products.find(seller_query, {"_id": 0}).to_list(200)
    
    for product in seller_products:
        seller = await db.sellers.find_one({"id": product.get("seller_id")}, {"_id": 0, "shop_name": 1, "shop_slug": 1, "shop_logo": 1})
        stock_count = await db.seller_product_stock.count_documents({
            "product_id": product["id"],
            "is_sold": False
        })
        
        products.append({
            "id": product.get("id"),
            "name": product.get("name", "Product"),
            "email": "",
            "description": product.get("description", ""),
            "category": product.get("category", ""),
            "price": product.get("price", 0),
            "reseller_price": product.get("reseller_price") if is_reseller else None,
            "original_price": None,
            "image": product.get("image_url"),
            "credits": None,
            "account_type": None,
            "plan": None,
            "product_type": "seller",
            "stock_count": stock_count,
            "seller": seller,
            "delivery_type": product.get("delivery_type", "instant")
        })
    
    # Sort products
    if sort == "price-low":
        products.sort(key=lambda x: x["price"])
    elif sort == "price-high":
        products.sort(key=lambda x: x["price"], reverse=True)
    elif sort == "newest":
        pass  # Already in default order
    
    # Only filter out products with name "N/A" or empty name
    valid_products = [
        p for p in products 
        if p.get("name") 
        and p.get("name").upper() != "N/A"
        and p.get("name").strip() != ""
    ]
    
    return {"products": valid_products}

@api_router.get("/store/products/featured")
async def get_featured_products():
    products = []
    settings = await get_settings()
    
    # 1. Get featured store products first
    featured_store = await db.store_products.find(
        {"is_active": True, "featured": True, "stock_quantity": {"$gt": 0}},
        {"_id": 0, "delivery_content": 0}
    ).limit(8).to_list(8)
    
    for item in featured_store:
        products.append({
            "id": item.get("id"),
            "name": item.get("name", "Product"),
            "email": "",
            "description": item.get("description", ""),
            "category": item.get("category", "ai-tools"),
            "price": item.get("price", 0),
            "original_price": item.get("original_price"),
            "image": item.get("image_url"),
            "credits": None,
            "product_type": "store"
        })
    
    # 2. Fill remaining slots with product folders (not cookie stock)
    remaining = 8 - len(products)
    if remaining > 0:
        folders = await db.product_folders.find(
            {"is_active": True},
            {"_id": 0}
        ).limit(remaining).to_list(remaining)
        
        for folder in folders:
            folder_price = folder.get("price", 0)
            if folder_price >= 1:  # Only include folders with valid price
                products.append({
                    "id": folder.get("id"),
                    "name": folder.get("name", "Product"),
                    "email": "",
                    "description": folder.get("description", ""),
                    "category": folder.get("category_id", "ai-tools"),
                    "price": folder_price,
                    "original_price": folder.get("original_price"),
                    "image": folder.get("image_url"),
                    "credits": folder.get("credits"),
                    "product_type": "folder"
                })
    
    # NOTE: Cookie stock items (db.stock) are NOT shown in featured products
    
    # Filter out demo/invalid products (price < 1, name is N/A or empty)
    valid_products = [
        p for p in products 
        if p.get("price", 0) >= 1 
        and p.get("name") 
        and p.get("name").upper() != "N/A"
        and p.get("name").strip() != ""
    ]
    
    return {"products": valid_products}

# Store Checkout
@api_router.post("/store/checkout")
async def store_checkout(checkout_data: StoreCheckout):
    # Verify user exists
    user = await db.store_users.find_one({"id": checkout_data.user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Check balance for balance payment
    if checkout_data.payment_method == "balance":
        if user.get("balance", 0) < checkout_data.total:
            raise HTTPException(status_code=400, detail="Insufficient balance")
    
    # Get settings for validation mode
    settings = await get_settings()
    skip_validation = settings.get("skip_cookie_validation", False)
    auto_swap_invalid = settings.get("auto_swap_invalid_cookies", True)  # Default: try to find valid replacement
    
    # Process each item with validation
    purchased_items = []
    failed_items = []
    swapped_items = []
    total_spent = 0
    
    for item in checkout_data.items:
        # Check if it's a legacy stock item (Freepik) or product_stock item
        stock_item = await db.stock.find_one({"id": item["product_id"], "sold": False})
        is_legacy_item = True
        
        if not stock_item:
            # Not in legacy stock, check product_stock collection
            stock_item = await db.product_stock.find_one({"id": item["product_id"], "is_sold": False})
            is_legacy_item = False
        
        if not stock_item:
            failed_items.append({"product_id": item["product_id"], "reason": "Not available"})
            continue
        
        original_item_id = item["product_id"]
        item_valid = True
        validation_result = None
        cookie_content = ""
        
        # For legacy items (Freepik), validate cookie before purchase
        if is_legacy_item and not skip_validation and stock_item.get("file_content"):
            try:
                cookie_content = base64.b64decode(stock_item["file_content"]).decode('utf-8', errors='replace')
                validation_result = await validate_cookie_for_purchase(cookie_content)
                item_valid = validation_result.get("valid", False)
            except Exception as e:
                logger.error(f"Cookie validation error: {e}")
                validation_result = {"valid": False, "error": str(e)}
                item_valid = False
        
        # If invalid, try to auto-swap with a valid account from same plan
        if not item_valid and auto_swap_invalid:
            plan_name = stock_item.get("plan", "")
            logger.info(f"Invalid cookie for {item['product_id']}, trying to find replacement in plan: {plan_name}")
            
            # Mark current item as invalid
            await db.stock.update_one(
                {"id": item["product_id"]},
                {"$set": {"last_check": datetime.now(timezone.utc).isoformat(), "last_check_result": "invalid"}}
            )
            
            # Find other items with same plan
            other_items = await db.stock.find({
                "plan": plan_name,
                "sold": False,
                "id": {"$ne": item["product_id"]},
                "last_check_result": {"$ne": "invalid"}  # Skip known invalid ones
            }).to_list(10)
            
            # Try each one until we find a valid one
            found_valid = False
            for alt_item in other_items:
                if alt_item.get("file_content"):
                    try:
                        alt_cookie = base64.b64decode(alt_item["file_content"]).decode('utf-8', errors='replace')
                        alt_validation = await validate_cookie_for_purchase(alt_cookie)
                        
                        if alt_validation.get("valid", False):
                            # Found a valid replacement!
                            stock_item = alt_item
                            validation_result = alt_validation
                            cookie_content = alt_cookie
                            item_valid = True
                            found_valid = True
                            swapped_items.append({
                                "original_id": original_item_id,
                                "swapped_to": alt_item["id"],
                                "reason": "Original expired, auto-swapped to valid account"
                            })
                            logger.info(f"Auto-swapped to valid account: {alt_item['id']}")
                            break
                        else:
                            # Mark this one as invalid too
                            await db.stock.update_one(
                                {"id": alt_item["id"]},
                                {"$set": {"last_check": datetime.now(timezone.utc).isoformat(), "last_check_result": "invalid"}}
                            )
                    except Exception as e:
                        logger.error(f"Error checking alternative: {e}")
                        continue
            
            if not found_valid:
                failed_items.append({
                    "product_id": item["product_id"], 
                    "reason": f"No valid accounts available in {plan_name} plan"
                })
                continue
        
        # If still invalid and couldn't swap, fail (only for legacy items)
        elif not item_valid and is_legacy_item:
            await db.stock.update_one(
                {"id": item["product_id"]},
                {"$set": {"last_check": datetime.now(timezone.utc).isoformat(), "last_check_result": "invalid"}}
            )
            failed_items.append({"product_id": item["product_id"], "reason": validation_result.get("error", "Invalid account")})
            continue
        
        # Mark as sold based on item type
        if is_legacy_item:
            await db.stock.update_one(
                {"id": stock_item["id"]},
                {"$set": {
                    "sold": True,
                    "sold_to": checkout_data.user_id,
                    "sold_at": datetime.now(timezone.utc).isoformat(),
                    "sold_via": "website"
                }}
            )
            
            purchased_items.append({
                "product_id": stock_item["id"],
                "product_name": stock_item.get("plan", "Premium Account"),
                "account_email": stock_item.get("email", ""),
                "credentials": stock_item.get("file_content", ""),
                "price": item["price"],
                "credits": validation_result.get("credits", stock_item.get("credits", 0)) if validation_result else stock_item.get("credits", 0),
                "plan_details": validation_result.get("plan", "N/A") if validation_result else "N/A",
                "validation": validation_result,
                "is_legacy": True,
                "folder_id": checkout_data.folder_id or "freepik-main",
                "plan": stock_item.get("plan", "")
            })
        else:
            # Non-legacy product (CapCut, ChatGPT, etc.)
            await db.product_stock.update_one(
                {"id": stock_item["id"]},
                {"$set": {
                    "is_sold": True,
                    "sold_to": checkout_data.user_id,
                    "sold_at": datetime.now(timezone.utc).isoformat(),
                    "sold_via": "website"
                }}
            )
            
            # Build credentials from product stock item based on credential_type
            credentials_content = ""
            credential_type = stock_item.get("credential_type", "email_password")
            
            if credential_type == "email_password":
                if stock_item.get("account_email"):
                    credentials_content = f"Email: {stock_item.get('account_email')}\nPassword: {stock_item.get('account_password', '')}"
            elif credential_type == "cookie":
                credentials_content = stock_item.get("cookie") or stock_item.get("delivery_content", "")
            elif credential_type == "license_key":
                credentials_content = stock_item.get("license_key") or stock_item.get("delivery_content", "")
            elif credential_type == "custom":
                credentials_content = stock_item.get("custom_content") or stock_item.get("delivery_content", "")
            else:
                # Fallback to delivery_content
                credentials_content = stock_item.get("delivery_content", "")
            
            # Get folder info for warranty
            folder_info = await db.product_folders.find_one({"id": stock_item.get("folder_id")})
            
            # Use stock item's warranty_days if set, otherwise use folder's warranty
            stock_warranty = stock_item.get("warranty_days") or (folder_info.get("warranty_days", 30) if folder_info else 30)
            
            purchased_items.append({
                "product_id": stock_item["id"],
                "product_name": stock_item.get("name", folder_info.get("name") if folder_info else "Product"),
                "account_email": stock_item.get("account_email", ""),
                "credentials": credentials_content,
                "price": item["price"],
                "credits": 0,
                "plan_details": "N/A",
                "validation": None,
                "is_legacy": False,
                "warranty_days": stock_warranty,
                "delivery_type": stock_item.get("delivery_type") or (folder_info.get("delivery_type", "instant") if folder_info else "instant"),
                "folder_id": stock_item.get("folder_id") or checkout_data.folder_id,
                "plan": stock_item.get("plan", "")
            })
        
        total_spent += item["price"]
    
    if not purchased_items:
        error_msg = "No valid accounts available for purchase"
        if failed_items:
            # More user-friendly error message
            reason = failed_items[0].get('reason', 'Unknown error')
            if 'expired' in reason.lower() or '401' in reason:
                error_msg = f"Sorry, no valid accounts available in this plan. All accounts have expired. Please try a different plan or check back later."
            else:
                error_msg = f"Purchase failed: {reason}"
        raise HTTPException(status_code=400, detail=error_msg)
    
    # Create order record
    order_id = generate_id()
    order = {
        "id": order_id,
        "user_id": checkout_data.user_id,
        "items": purchased_items,
        "total": total_spent,
        "payment_method": checkout_data.payment_method,
        "status": "completed",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.store_orders.insert_one(order)
    
    # Deduct balance if paying from balance
    new_balance = user.get("balance", 0)
    if checkout_data.payment_method == "balance":
        new_balance = user.get("balance", 0) - total_spent
        await db.store_users.update_one(
            {"id": checkout_data.user_id},
            {"$set": {"balance": new_balance}, "$inc": {"purchases_count": len(purchased_items)}}
        )
    
    # Get folder info for delivery type and warranty
    folder = None
    if checkout_data.folder_id:
        folder = await db.product_folders.find_one({"id": checkout_data.folder_id})
    
    delivery_type = folder.get("delivery_type", "instant") if folder else "instant"
    folder_warranty_days = folder.get("warranty_days", 30) if folder else 30
    manual_message = folder.get("manual_delivery_message", "") if folder else ""
    
    # Create purchase records for user with full details
    for item in purchased_items:
        purchase_id = generate_id()
        
        # Use item's warranty_days if set, otherwise use folder's warranty
        item_warranty_days = item.get("warranty_days") or folder_warranty_days
        
        # Determine status based on delivery type
        if delivery_type == "manual":
            status = "pending"
            credentials = ""  # Will be filled by admin
        else:
            status = "delivered"
            credentials = item["credentials"]
        
        await db.store_purchases.insert_one({
            "id": purchase_id,
            "user_id": checkout_data.user_id,
            "order_id": order_id,
            "product_id": item["product_id"],
            "product_name": item["product_name"],
            "folder_id": item.get("folder_id"),
            "plan": item.get("plan", ""),
            "account_email": item.get("account_email", ""),
            "credentials": credentials,
            "price": item["price"],
            "credits": item.get("credits", 0),
            "plan_details": item.get("plan_details", "N/A"),
            "status": status,
            "delivery_type": delivery_type,
            "manual_delivery_message": manual_message if delivery_type == "manual" else None,
            "refund_eligible": True,
            "warranty_days": item_warranty_days,
            "warranty_expires": (datetime.now(timezone.utc) + timedelta(days=item_warranty_days)).isoformat(),
            "purchased_at": datetime.now(timezone.utc).isoformat()
        })
        
        # If manual delivery, notify admin via Telegram
        if delivery_type == "manual":
            try:
                # Get admin telegram ID from settings
                settings = await get_settings()
                admin_ids = settings.get("admin_telegram_ids", [])
                
                for admin_id in admin_ids:
                    try:
                        admin_message = f"""🔔 *New Manual Delivery Order!*

📦 Product: {item["product_name"]}
💰 Price: ৳{item["price"]}
👤 User ID: {checkout_data.user_id}
🕐 Time: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M')} UTC

Please deliver this order from Admin Panel → Manual Orders"""
                        
                        await telegram_app.bot.send_message(
                            chat_id=admin_id,
                            text=admin_message,
                            parse_mode='Markdown'
                        )
                    except Exception as e:
                        logger.error(f"Failed to notify admin {admin_id}: {e}")
            except Exception as e:
                logger.error(f"Failed to send admin notification: {e}")
    
    return {
        "success": True,
        "order_id": order_id,
        "items_count": len(purchased_items),
        "failed_count": len(failed_items),
        "failed_items": failed_items,
        "total": total_spent,
        "new_balance": new_balance,
        "delivery_type": delivery_type,
        "manual_message": manual_message if delivery_type == "manual" else None
    }

# Get user details by ID
@api_router.get("/store/user/{user_id}")
async def get_store_user(user_id: str):
    """Get store user details including current balance"""
    user = await db.store_users.find_one({"id": user_id}, {"_id": 0, "password": 0})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user

# User Purchases
@api_router.get("/store/user/{user_id}/purchases")
async def get_user_purchases(user_id: str):
    purchases = await db.store_purchases.find(
        {"user_id": user_id},
        {"_id": 0}
    ).sort("purchased_at", -1).to_list(100)
    
    # Build a folder-id -> folder-name map so we can prefix product_name.
    # Prefer purchase.folder_id (new schema); fall back to product_id for legacy rows.
    folder_ids = set()
    for p in purchases:
        if p.get("folder_id"):
            folder_ids.add(p["folder_id"])
        elif p.get("product_id"):
            folder_ids.add(p["product_id"])
    folder_ids.discard(None)
    folder_map = {}
    if folder_ids:
        async for f in db.product_folders.find(
            {"id": {"$in": list(folder_ids)}},
            {"_id": 0, "id": 1, "name": 1}
        ):
            folder_map[f["id"]] = f.get("name")

    # Don't send raw credentials in list view for security
    for p in purchases:
        cred = p.get("credentials")
        p["has_credentials"] = bool(cred)
        if "credentials" in p:
            del p["credentials"]
        # Resolve folder_name via folder_id first, then legacy product_id lookup
        folder_key = p.get("folder_id") or p.get("product_id")
        folder_name = folder_map.get(folder_key)
        plan = p.get("plan")
        if folder_name and plan and plan != folder_name:
            p["display_name"] = f"{folder_name} {plan}"
        elif folder_name:
            p["display_name"] = folder_name
        else:
            p["display_name"] = p.get("product_name", "Purchase")
        p["folder_name"] = folder_name
    
    return {"purchases": purchases}

# Get seller store purchases
@api_router.get("/store/user/{user_id}/seller-purchases")
async def get_user_seller_purchases(user_id: str):
    """Get purchases made from seller mini stores"""
    purchases = await db.seller_orders.find(
        {"user_id": user_id},
        {"_id": 0}
    ).sort("created_at", -1).to_list(100)
    
    # Format for frontend consistency
    formatted = []
    for p in purchases:
        formatted.append({
            "id": p.get("id"),
            "product_name": p.get("product_name"),
            "shop_name": p.get("shop_name"),
            "quantity": p.get("quantity", 1),
            "price": p.get("total_price"),
            "unit_price": p.get("unit_price"),
            "delivery_type": p.get("delivery_type"),
            "status": p.get("status"),
            "purchased_at": p.get("created_at"),
            "warranty_days": p.get("warranty_days"),
            "warranty_expires": p.get("warranty_expires"),
            "has_credentials": bool(p.get("purchased_items")),
            "purchased_items": p.get("purchased_items", []),
            "is_seller_purchase": True
        })
    
    return {"purchases": formatted}

# Get single purchase with full credentials
@api_router.get("/store/user/{user_id}/purchases/{purchase_id}")
async def get_purchase_details(user_id: str, purchase_id: str):
    """Get full purchase details including cookie/credentials"""
    purchase = await db.store_purchases.find_one(
        {"id": purchase_id, "user_id": user_id},
        {"_id": 0}
    )
    
    if not purchase:
        raise HTTPException(status_code=404, detail="Purchase not found")
    
    # Return credentials as plain text. Legacy Freepik purchases store the cookie
    # file as base64 (bot ingestion path in db.stock keeps `file_content` as b64).
    # Non-legacy purchases store plain text already. Detect by absence of tabs/newlines
    # (all real Netscape cookie files have both).
    raw = purchase.get("credentials", "") or ""
    cookie_text = raw
    if raw and '\t' not in raw and '\n' not in raw:
        try:
            import base64 as _b64
            decoded = _b64.b64decode(raw).decode('utf-8', errors='replace')
            # Only replace if the decoded value looks like a real cookie file
            if '\t' in decoded or '\n' in decoded:
                cookie_text = decoded
        except Exception:
            pass
    
    # Check warranty status
    warranty_active = False
    if purchase.get("warranty_expires"):
        try:
            warranty_date = datetime.fromisoformat(purchase["warranty_expires"].replace('Z', '+00:00'))
            warranty_active = warranty_date > datetime.now(timezone.utc)
        except:
            warranty_active = False
    
    return {
        "purchase": purchase,
        "cookie_content": cookie_text,
        "warranty_active": warranty_active,
        "can_refund": purchase.get("refund_eligible", False) and warranty_active and purchase.get("status") != "refunded"
    }

# Validate purchased account (re-check cookie)
@api_router.post("/store/user/{user_id}/purchases/{purchase_id}/validate")
async def validate_purchased_account(user_id: str, purchase_id: str):
    """Validate if purchased account/cookie is still working"""
    purchase = await db.store_purchases.find_one(
        {"id": purchase_id, "user_id": user_id},
        {"_id": 0}
    )
    
    if not purchase:
        raise HTTPException(status_code=404, detail="Purchase not found")
    
    if not purchase.get("credentials"):
        return {"valid": False, "error": "No credentials found"}
    
    try:
        # Cookie may be stored plain-text or base64 (legacy). Detect by tab/newline chars.
        raw = purchase.get("credentials", "")
        cookie_text = raw
        if raw and '\t' not in raw and '\n' not in raw:
            try:
                decoded = base64.b64decode(raw).decode('utf-8', errors='replace')
                if '\t' in decoded or '\n' in decoded:
                    cookie_text = decoded
            except Exception:
                pass
        result = await validate_cookie_for_purchase(cookie_text)
        
        # Update purchase with last check result
        await db.store_purchases.update_one(
            {"id": purchase_id},
            {"$set": {
                "last_check": datetime.now(timezone.utc).isoformat(),
                "last_check_valid": result.get("valid", False),
                "last_check_status": result.get("status"),
                "last_check_credits": result.get("credits", 0)
            }}
        )
        
        return {
            "valid": result.get("valid", False),
            "credits": result.get("credits", 0),
            "plan": result.get("plan", "N/A"),
            "status": result.get("status"),
            "next_billing": result.get("next_billing"),
            "email": result.get("email"),
            "error": result.get("error"),
            "checked_at": datetime.now(timezone.utc).isoformat()
        }
    except Exception as e:
        logger.error(f"Validation error: {e}")
        return {"valid": False, "error": str(e)}

# Request refund
class RefundRequest(BaseModel):
    reason: str = ""

@api_router.post("/store/user/{user_id}/purchases/{purchase_id}/refund")
async def request_refund(user_id: str, purchase_id: str, refund_data: RefundRequest):
    """Request refund for a purchase - validates cookie and processes if invalid"""
    purchase = await db.store_purchases.find_one(
        {"id": purchase_id, "user_id": user_id},
        {"_id": 0}
    )
    
    if not purchase:
        raise HTTPException(status_code=404, detail="Purchase not found")
    
    if purchase.get("status") == "refunded":
        raise HTTPException(status_code=400, detail="Already refunded")
    
    # Check warranty period
    warranty_active = False
    if purchase.get("warranty_expires"):
        try:
            warranty_date = datetime.fromisoformat(purchase["warranty_expires"].replace('Z', '+00:00'))
            warranty_active = warranty_date > datetime.now(timezone.utc)
        except:
            pass
    
    if not warranty_active:
        raise HTTPException(status_code=400, detail="Warranty period has expired (30 days)")
    
    # Validate cookie to confirm it's invalid
    is_invalid = False
    validation_error = ""
    
    if purchase.get("credentials"):
        try:
            cookie_text = base64.b64decode(purchase["credentials"]).decode('utf-8', errors='replace')
            result = await validate_cookie_for_purchase(cookie_text)
            is_invalid = not result.get("valid", False)
            validation_error = result.get("error", "")
        except Exception as e:
            is_invalid = True
            validation_error = str(e)
    else:
        is_invalid = True
        validation_error = "No credentials"
    
    if not is_invalid:
        raise HTTPException(status_code=400, detail="Account is still valid. Refunds are only for invalid/expired accounts.")
    
    # Process refund
    user = await db.store_users.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    refund_amount = purchase.get("price", 0)
    new_balance = user.get("balance", 0) + refund_amount
    
    # Update user balance
    await db.store_users.update_one(
        {"id": user_id},
        {"$set": {"balance": new_balance}}
    )
    
    # Update purchase status
    await db.store_purchases.update_one(
        {"id": purchase_id},
        {"$set": {
            "status": "refunded",
            "refund_eligible": False,
            "refunded_at": datetime.now(timezone.utc).isoformat(),
            "refund_reason": refund_data.reason or validation_error,
            "refund_amount": refund_amount
        }}
    )
    
    # Create transaction record
    await db.store_transactions.insert_one({
        "id": generate_id(),
        "user_id": user_id,
        "type": "refund",
        "amount": refund_amount,
        "description": f"Refund for {purchase.get('product_name', 'product')} - {validation_error}",
        "purchase_id": purchase_id,
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    
    return {
        "success": True,
        "refund_amount": refund_amount,
        "new_balance": new_balance,
        "message": f"Refund of ৳{refund_amount} processed successfully"
    }

# Report problem for seller store purchase
class SellerPurchaseReport(BaseModel):
    order_id: str
    user_id: str
    reason: str
    description: str
    user_whatsapp: Optional[str] = None  # User's WhatsApp for contact

@api_router.post("/store/seller-purchase/report")
async def report_seller_purchase_problem(report: SellerPurchaseReport):
    """Report a problem with a seller store purchase"""
    # Find the order
    order = await db.seller_orders.find_one({"id": report.order_id, "user_id": report.user_id})
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    
    if order.get("status") == "reported":
        raise HTTPException(status_code=400, detail="Problem already reported for this order")
    
    if order.get("status") == "refunded":
        raise HTTPException(status_code=400, detail="This order has already been refunded")
    
    # Get seller info for the report
    seller = await db.sellers.find_one({"id": order.get("seller_id")})
    seller_whatsapp = seller.get("whatsapp_number") if seller else None
    seller_telegram = seller.get("telegram_username") if seller else None
    
    # Get user info (email) from store_users or users
    user_info = await db.store_users.find_one({"id": report.user_id})
    if not user_info:
        user_info = await db.users.find_one({"id": report.user_id})
    user_email = user_info.get("email") if user_info else None
    user_telegram_id = user_info.get("telegram_id") if user_info else None
    
    # Get the purchased credentials from the order
    purchased_credentials = order.get("purchased_items", [])
    
    # Create problem report with all contact info and credentials
    report_id = generate_id()
    report_data = {
        "id": report_id,
        "order_id": report.order_id,
        "user_id": report.user_id,
        "user_name": order.get("user_name"),
        "user_email": user_email,
        "user_whatsapp": report.user_whatsapp,
        "user_telegram_id": user_telegram_id,
        "seller_id": order.get("seller_id"),
        "shop_name": order.get("shop_name"),
        "seller_whatsapp": seller_whatsapp,
        "seller_telegram": seller_telegram,
        "product_id": order.get("product_id"),
        "product_name": order.get("product_name"),
        "product_price": order.get("product_price") or order.get("total_amount"),
        "purchased_credentials": purchased_credentials,  # Include credentials for verification
        "reason": report.reason,
        "description": report.description,
        "status": "pending",  # pending, in_review, resolved, replaced, refunded
        "notes": [],  # Notes/messages between admin/seller and user
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.seller_purchase_reports.insert_one(report_data)
    
    # Update order status
    await db.seller_orders.update_one(
        {"id": report.order_id},
        {"$set": {
            "status": "reported",
            "report_id": report_id,
            "reported_at": datetime.now(timezone.utc).isoformat()
        }}
    )
    
    # Notify seller via Telegram
    try:
        if seller:
            seller_user = await db.users.find_one({"id": seller.get("user_id")})
            if not seller_user:
                seller_user = await db.store_users.find_one({"id": seller.get("user_id")})
            
            if seller_user and seller_user.get("telegram_id"):
                admin_bot = get_bot()
                if admin_bot:
                    reason_labels = {
                        "invalid_credentials": "Invalid credentials / Not working",
                        "already_used": "Account already used",
                        "wrong_product": "Wrong product delivered",
                        "not_delivered": "Product not delivered",
                        "other": "Other issue"
                    }
                    # Include buyer contact info for seller
                    buyer_contact = ""
                    if report.user_whatsapp:
                        buyer_contact = f"\n📱 Buyer WhatsApp: {report.user_whatsapp}"
                    if user_email:
                        buyer_contact += f"\n📧 Buyer Email: {user_email}"
                    
                    await admin_bot.send_message(
                        chat_id=seller_user["telegram_id"],
                        text=f"⚠️ *Problem Reported*\n\n"
                             f"📦 Product: {order.get('product_name')}\n"
                             f"👤 Buyer: {order.get('user_name', 'Customer')}{buyer_contact}\n"
                             f"❌ Issue: {reason_labels.get(report.reason, report.reason)}\n"
                             f"📝 Details: {report.description}\n\n"
                             f"Please review and resolve this issue.",
                        parse_mode="Markdown"
                    )
    except Exception as e:
        logger.error(f"Failed to notify seller: {e}")
    
    # Also notify admin with full details
    try:
        admin_bot = get_bot()
        if admin_bot and ADMIN_TELEGRAM_ID:
            reason_labels = {
                "invalid_credentials": "Invalid credentials / Not working",
                "already_used": "Account already used",
                "wrong_product": "Wrong product delivered",
                "not_delivered": "Product not delivered",
                "other": "Other issue"
            }
            
            # Build seller contact info
            seller_contact = ""
            if seller_whatsapp:
                seller_contact = f"\n📱 Seller WhatsApp: {seller_whatsapp}"
            if seller_telegram:
                seller_contact += f"\n💬 Seller Telegram: @{seller_telegram.replace('@', '')}"
            
            # Build buyer contact info
            buyer_contact = ""
            if report.user_whatsapp:
                buyer_contact = f"\n📱 Buyer WhatsApp: {report.user_whatsapp}"
            if user_email:
                buyer_contact += f"\n📧 Buyer Email: {user_email}"
            
            await admin_bot.send_message(
                chat_id=ADMIN_TELEGRAM_ID,
                text=f"🚨 *New Product Report*\n\n"
                     f"━━━━━━━━━━━━━━━━━━━━\n"
                     f"📦 *Product:* {order.get('product_name')}\n"
                     f"💰 Price: ৳{order.get('product_price') or order.get('total_amount', 'N/A')}\n"
                     f"━━━━━━━━━━━━━━━━━━━━\n"
                     f"🏪 *Seller:* {order.get('shop_name')}{seller_contact}\n"
                     f"━━━━━━━━━━━━━━━━━━━━\n"
                     f"👤 *Buyer:* {order.get('user_name', 'Customer')}{buyer_contact}\n"
                     f"━━━━━━━━━━━━━━━━━━━━\n"
                     f"❌ *Issue:* {reason_labels.get(report.reason, report.reason)}\n"
                     f"📝 *Details:* {report.description}\n"
                     f"━━━━━━━━━━━━━━━━━━━━\n"
                     f"🆔 Report ID: `{report_id}`",
                parse_mode="Markdown"
            )
    except Exception as e:
        logger.error(f"Failed to notify admin: {e}")
    
    return {
        "success": True,
        "report_id": report_id,
        "message": "Problem reported successfully. Seller has been notified."
    }

# Get seller purchase reports (for admin)
@api_router.get("/admin/seller-reports")
async def get_seller_purchase_reports(status: str = None):
    """Get all seller purchase problem reports"""
    query = {}
    if status:
        query["status"] = status
    
    reports = await db.seller_purchase_reports.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
    return {"reports": reports}

# Get count of pending seller reports (for admin badge)
@api_router.get("/admin/seller-reports/count")
async def get_seller_reports_count():
    """Get count of pending seller reports"""
    count = await db.seller_purchase_reports.count_documents({"status": "pending"})
    return {"count": count}

# Update seller report status
@api_router.put("/admin/seller-reports/{report_id}/status")
async def update_seller_report_status(report_id: str, status: str = Form(...), resolution_note: str = Form(None)):
    """Update the status of a seller report"""
    if status not in ["pending", "in_review", "resolved", "replaced", "refunded"]:
        raise HTTPException(status_code=400, detail="Invalid status")
    
    report = await db.seller_purchase_reports.find_one({"id": report_id})
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    
    update_data = {
        "status": status,
        "resolved_at": datetime.now(timezone.utc).isoformat()
    }
    if resolution_note:
        update_data["resolution_note"] = resolution_note
    
    await db.seller_purchase_reports.update_one(
        {"id": report_id},
        {"$set": update_data}
    )
    
    # Also update the order status
    if status == "refunded":
        await db.seller_orders.update_one(
            {"id": report.get("order_id")},
            {"$set": {"status": "refunded", "refunded_at": datetime.now(timezone.utc).isoformat()}}
        )
    elif status == "resolved":
        await db.seller_orders.update_one(
            {"id": report.get("order_id")},
            {"$set": {"status": "resolved", "resolved_at": datetime.now(timezone.utc).isoformat()}}
        )
    elif status == "replaced":
        await db.seller_orders.update_one(
            {"id": report.get("order_id")},
            {"$set": {"status": "replaced", "replaced_at": datetime.now(timezone.utc).isoformat()}}
        )
    
    return {"success": True, "message": f"Report status updated to {status}"}

# Send note to user on a report (can be used by admin or seller)
class ReportNoteRequest(BaseModel):
    note: str
    sender_type: str  # "admin" or "seller"
    sender_name: Optional[str] = None

@api_router.post("/seller-reports/{report_id}/note")
async def add_report_note(report_id: str, request: ReportNoteRequest):
    """Add a note to a report - notifies user via Telegram"""
    report = await db.seller_purchase_reports.find_one({"id": report_id})
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    
    note_data = {
        "id": generate_id(),
        "note": request.note,
        "sender_type": request.sender_type,
        "sender_name": request.sender_name or ("Admin" if request.sender_type == "admin" else report.get("shop_name")),
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    # Add note to report
    await db.seller_purchase_reports.update_one(
        {"id": report_id},
        {"$push": {"notes": note_data}}
    )
    
    # Notify user via Telegram if they have telegram_id
    try:
        user_telegram_id = report.get("user_telegram_id")
        if user_telegram_id:
            admin_bot = get_bot()
            if admin_bot:
                sender = note_data["sender_name"]
                await admin_bot.send_message(
                    chat_id=user_telegram_id,
                    text=f"📝 *New Message About Your Report*\n\n"
                         f"📦 Product: {report.get('product_name')}\n"
                         f"👤 From: {sender}\n"
                         f"━━━━━━━━━━━━━━━━━━━━\n"
                         f"💬 {request.note}",
                    parse_mode="Markdown"
                )
    except Exception as e:
        logger.error(f"Failed to notify user: {e}")
    
    # Also notify the other party (if seller sent, notify admin; if admin sent, notify seller)
    try:
        admin_bot = get_bot()
        if admin_bot:
            if request.sender_type == "seller":
                # Notify admin
                await admin_bot.send_message(
                    chat_id=ADMIN_TELEGRAM_ID,
                    text=f"📝 *Seller Added Note to Report*\n\n"
                         f"🏪 Seller: {report.get('shop_name')}\n"
                         f"📦 Product: {report.get('product_name')}\n"
                         f"👤 Buyer: {report.get('user_name')}\n"
                         f"━━━━━━━━━━━━━━━━━━━━\n"
                         f"💬 {request.note}",
                    parse_mode="Markdown"
                )
            else:
                # Notify seller
                seller = await db.sellers.find_one({"id": report.get("seller_id")})
                if seller:
                    seller_user = await db.users.find_one({"id": seller.get("user_id")})
                    if not seller_user:
                        seller_user = await db.store_users.find_one({"id": seller.get("user_id")})
                    if seller_user and seller_user.get("telegram_id"):
                        await admin_bot.send_message(
                            chat_id=seller_user["telegram_id"],
                            text=f"📝 *Admin Added Note to Report*\n\n"
                                 f"📦 Product: {report.get('product_name')}\n"
                                 f"👤 Buyer: {report.get('user_name')}\n"
                                 f"━━━━━━━━━━━━━━━━━━━━\n"
                                 f"💬 {request.note}",
                            parse_mode="Markdown"
                        )
    except Exception as e:
        logger.error(f"Failed to notify other party: {e}")
    
    return {"success": True, "note": note_data}

# Give replacement for a reported product
class ReplacementRequest(BaseModel):
    new_credentials: str  # The new credential to give as replacement
    note: Optional[str] = None
    actor_type: str  # "admin" or "seller"

@api_router.post("/seller-reports/{report_id}/replacement")
async def give_replacement(report_id: str, request: ReplacementRequest):
    """Give replacement credentials for a reported product"""
    report = await db.seller_purchase_reports.find_one({"id": report_id})
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    
    if report.get("status") in ["replaced", "refunded"]:
        raise HTTPException(status_code=400, detail="Report already resolved")
    
    # Update report with replacement info
    replacement_data = {
        "replacement_credentials": request.new_credentials,
        "replacement_by": request.actor_type,
        "replacement_note": request.note,
        "replaced_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.seller_purchase_reports.update_one(
        {"id": report_id},
        {"$set": {
            "status": "replaced",
            **replacement_data
        }}
    )
    
    # Update order status
    await db.seller_orders.update_one(
        {"id": report.get("order_id")},
        {"$set": {
            "status": "replaced",
            "replaced_at": datetime.now(timezone.utc).isoformat(),
            "replacement_credentials": request.new_credentials
        }}
    )
    
    # Notify user via Telegram
    try:
        user_telegram_id = report.get("user_telegram_id")
        if user_telegram_id:
            admin_bot = get_bot()
            if admin_bot:
                actor = "Admin" if request.actor_type == "admin" else report.get("shop_name")
                note_text = f"\n📝 Note: {request.note}" if request.note else ""
                await admin_bot.send_message(
                    chat_id=user_telegram_id,
                    text=f"🔄 *Replacement Provided!*\n\n"
                         f"📦 Product: {report.get('product_name')}\n"
                         f"👤 From: {actor}\n"
                         f"━━━━━━━━━━━━━━━━━━━━\n"
                         f"🔑 *New Credentials:*\n`{request.new_credentials}`{note_text}\n\n"
                         f"Your issue has been resolved with a replacement.",
                    parse_mode="Markdown"
                )
    except Exception as e:
        logger.error(f"Failed to notify user about replacement: {e}")
    
    # Notify both admin and seller
    try:
        admin_bot = get_bot()
        if admin_bot:
            # Always notify admin
            if request.actor_type == "seller":
                await admin_bot.send_message(
                    chat_id=ADMIN_TELEGRAM_ID,
                    text=f"🔄 *Seller Gave Replacement*\n\n"
                         f"🏪 Seller: {report.get('shop_name')}\n"
                         f"📦 Product: {report.get('product_name')}\n"
                         f"👤 Buyer: {report.get('user_name')}\n"
                         f"━━━━━━━━━━━━━━━━━━━━\n"
                         f"Report #{report_id[:8]} resolved with replacement.",
                    parse_mode="Markdown"
                )
            else:
                # Notify seller that admin gave replacement
                seller = await db.sellers.find_one({"id": report.get("seller_id")})
                if seller:
                    seller_user = await db.users.find_one({"id": seller.get("user_id")})
                    if not seller_user:
                        seller_user = await db.store_users.find_one({"id": seller.get("user_id")})
                    if seller_user and seller_user.get("telegram_id"):
                        await admin_bot.send_message(
                            chat_id=seller_user["telegram_id"],
                            text=f"🔄 *Admin Gave Replacement*\n\n"
                                 f"📦 Product: {report.get('product_name')}\n"
                                 f"👤 Buyer: {report.get('user_name')}\n"
                                 f"━━━━━━━━━━━━━━━━━━━━\n"
                                 f"Report resolved with replacement by admin.",
                            parse_mode="Markdown"
                        )
    except Exception as e:
        logger.error(f"Failed to notify about replacement: {e}")
    
    return {"success": True, "message": "Replacement given successfully"}

# Give refund for a reported product
class RefundRequest(BaseModel):
    note: Optional[str] = None
    actor_type: str  # "admin" or "seller"

@api_router.post("/seller-reports/{report_id}/refund")
async def give_refund(report_id: str, request: RefundRequest):
    """Give refund for a reported product"""
    report = await db.seller_purchase_reports.find_one({"id": report_id})
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    
    if report.get("status") in ["replaced", "refunded"]:
        raise HTTPException(status_code=400, detail="Report already resolved")
    
    refund_amount = report.get("product_price", 0)
    
    # Update user balance
    user_id = report.get("user_id")
    user = await db.store_users.find_one({"id": user_id})
    if not user:
        user = await db.users.find_one({"id": user_id})
    
    if user:
        new_balance = user.get("balance", 0) + refund_amount
        collection = db.store_users if await db.store_users.find_one({"id": user_id}) else db.users
        await collection.update_one(
            {"id": user_id},
            {"$set": {"balance": new_balance}}
        )
    
    # Update report status
    await db.seller_purchase_reports.update_one(
        {"id": report_id},
        {"$set": {
            "status": "refunded",
            "refund_amount": refund_amount,
            "refunded_by": request.actor_type,
            "refund_note": request.note,
            "refunded_at": datetime.now(timezone.utc).isoformat()
        }}
    )
    
    # Update order status
    await db.seller_orders.update_one(
        {"id": report.get("order_id")},
        {"$set": {
            "status": "refunded",
            "refunded_at": datetime.now(timezone.utc).isoformat(),
            "refund_amount": refund_amount
        }}
    )
    
    # Notify user via Telegram
    try:
        user_telegram_id = report.get("user_telegram_id")
        if user_telegram_id:
            admin_bot = get_bot()
            if admin_bot:
                actor = "Admin" if request.actor_type == "admin" else report.get("shop_name")
                note_text = f"\n📝 Note: {request.note}" if request.note else ""
                await admin_bot.send_message(
                    chat_id=user_telegram_id,
                    text=f"💰 *Refund Processed!*\n\n"
                         f"📦 Product: {report.get('product_name')}\n"
                         f"👤 From: {actor}\n"
                         f"━━━━━━━━━━━━━━━━━━━━\n"
                         f"💵 Refund Amount: ৳{refund_amount}\n"
                         f"💰 Added to your balance{note_text}\n\n"
                         f"Your issue has been resolved with a refund.",
                    parse_mode="Markdown"
                )
    except Exception as e:
        logger.error(f"Failed to notify user about refund: {e}")
    
    # Notify both admin and seller
    try:
        admin_bot = get_bot()
        if admin_bot:
            if request.actor_type == "seller":
                await admin_bot.send_message(
                    chat_id=ADMIN_TELEGRAM_ID,
                    text=f"💰 *Seller Gave Refund*\n\n"
                         f"🏪 Seller: {report.get('shop_name')}\n"
                         f"📦 Product: {report.get('product_name')}\n"
                         f"👤 Buyer: {report.get('user_name')}\n"
                         f"💵 Amount: ৳{refund_amount}\n"
                         f"━━━━━━━━━━━━━━━━━━━━\n"
                         f"Report #{report_id[:8]} resolved with refund.",
                    parse_mode="Markdown"
                )
            else:
                seller = await db.sellers.find_one({"id": report.get("seller_id")})
                if seller:
                    seller_user = await db.users.find_one({"id": seller.get("user_id")})
                    if not seller_user:
                        seller_user = await db.store_users.find_one({"id": seller.get("user_id")})
                    if seller_user and seller_user.get("telegram_id"):
                        await admin_bot.send_message(
                            chat_id=seller_user["telegram_id"],
                            text=f"💰 *Admin Gave Refund*\n\n"
                                 f"📦 Product: {report.get('product_name')}\n"
                                 f"👤 Buyer: {report.get('user_name')}\n"
                                 f"💵 Amount: ৳{refund_amount}\n"
                                 f"━━━━━━━━━━━━━━━━━━━━\n"
                                 f"Report resolved with refund by admin.",
                            parse_mode="Markdown"
                        )
    except Exception as e:
        logger.error(f"Failed to notify about refund: {e}")
    
    return {"success": True, "message": f"Refund of ৳{refund_amount} processed successfully"}

# Get reports for a specific seller (for seller dashboard)
@api_router.get("/seller/{seller_id}/reports")
async def get_seller_reports(seller_id: str, status: str = None):
    """Get reports for a specific seller's products"""
    query = {"seller_id": seller_id}
    if status:
        query["status"] = status
    
    reports = await db.seller_purchase_reports.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
    return {"reports": reports}

# User Transactions
@api_router.get("/store/user/{user_id}/transactions")
async def get_user_transactions(user_id: str):
    transactions = await db.store_transactions.find(
        {"user_id": user_id},
        {"_id": 0}
    ).sort("created_at", -1).to_list(100)
    
    return {"transactions": transactions}

# Authenticated User Transactions (query param based)
@api_router.get("/store/transactions")
async def get_current_user_transactions(user_id: str = None):
    """Get transactions for a user by user_id query param"""
    if not user_id:
        raise HTTPException(status_code=401, detail="User ID required")
    
    # Fetch transactions from multiple sources
    transactions = []
    
    # Get from store_transactions
    store_txs = await db.store_transactions.find(
        {"user_id": user_id},
        {"_id": 0}
    ).sort("created_at", -1).to_list(50)
    transactions.extend(store_txs)
    
    # Get from purchases (as debit transactions)
    purchases = await db.store_purchases.find(
        {"user_id": user_id},
        {"_id": 0}
    ).sort("created_at", -1).to_list(50)
    
    for p in purchases:
        transactions.append({
            "type": "debit",
            "amount": p.get("total_amount", p.get("price", 0)),
            "description": f"Purchase: {p.get('items', [{}])[0].get('name', 'Product') if p.get('items') else 'Product'}",
            "created_at": p.get("created_at"),
            "reference_id": p.get("id")
        })
    
    # Get from store_deposits (as credit transactions - approved only)
    deposits = await db.store_deposits.find(
        {"user_id": user_id},
        {"_id": 0}
    ).sort("created_at", -1).to_list(50)
    
    for d in deposits:
        status_text = f" ({d.get('status', 'pending').title()})" if d.get('status') != 'approved' else ''
        transactions.append({
            "type": "credit",
            "amount": d.get("amount", 0),
            "description": f"Deposit via {d.get('payment_method', 'Unknown')}{status_text}",
            "status": d.get("status", "pending"),
            "created_at": d.get("created_at"),
            "reference_id": d.get("id")
        })
    
    # Sort by date
    transactions.sort(key=lambda x: x.get("created_at", ""), reverse=True)
    
    return {"transactions": transactions[:100]}

# Payment Methods for Deposit (Web only - separate from bot)
@api_router.get("/store/payment-methods")
async def get_payment_methods():
    """Get available payment methods for website deposit.

    All legacy manual methods (bKash / Nagad / Rocket / manual crypto / agent) have been
    retired. NOWPayments is now the sole gateway; users pick any supported crypto and
    the balance is credited automatically via IPN.
    """
    methods = []
    if NOWPAYMENTS_API_KEY and NOWPAYMENTS_IPN_SECRET:
        methods.append({
            "id": "nowpayments",
            "name": "Crypto (NOWPayments)",
            "type": "crypto_auto",
            "icon": "🪙",
            "color": "yellow",
            "active": True,
            "description": "Pay with USDT, BTC, LTC, TRX, ETH, TON, SOL, DOGE, USDC, BNB and more. Balance auto-credited on confirmation.",
        })
    return {
        "methods": methods,
        "agent_username": None,
        "has_nowpayments": bool(NOWPAYMENTS_API_KEY and NOWPAYMENTS_IPN_SECRET),
        "has_zinipay": False,
        "has_cryptopay": False,
    }

# ============================================================================
# NOWPayments — Crypto Deposit Flow
# ============================================================================

async def _nowpayments_request(method: str, path: str, params: dict = None, json_body: dict = None):
    """Low-level NOWPayments API caller. Raises HTTPException on failure."""
    if not NOWPAYMENTS_API_KEY:
        raise HTTPException(status_code=503, detail="NOWPayments is not configured")
    url = f"{NOWPAYMENTS_BASE_URL}{path}"
    headers = {"x-api-key": NOWPAYMENTS_API_KEY, "Content-Type": "application/json"}
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            r = await client.request(method, url, headers=headers, params=params, json=json_body)
        if r.status_code >= 400:
            logger.error(f"[NOWPayments] {method} {path} → {r.status_code} {r.text[:300]}")
            # Try to extract clean error
            try:
                data = r.json()
                detail = data.get("message") or data.get("error") or r.text[:200]
            except Exception:
                detail = r.text[:200]
            raise HTTPException(status_code=502, detail=f"NOWPayments: {detail}")
        return r.json()
    except httpx.RequestError as e:
        logger.error(f"[NOWPayments] Network error: {e}")
        raise HTTPException(status_code=502, detail="NOWPayments network error")


@api_router.get("/nowpayments/currencies")
async def nowpayments_currencies():
    """Return all crypto currencies that are currently active and available for payment.

    Falls back to /currencies if /merchant/coins is not enabled on this account.
    Response shape: {currencies: [{code, name, network, min_amount?}]}.
    """
    try:
        data = await _nowpayments_request("GET", "/merchant/coins")
        raw_list = data.get("selectedCurrencies") or data.get("currencies") or []
    except HTTPException:
        # Fallback: full currency list
        data = await _nowpayments_request("GET", "/full-currencies")
        raw_list = [c for c in (data.get("currencies") or []) if c.get("enable") is not False]

    currencies = []
    for c in raw_list:
        if isinstance(c, str):
            code = c
            currencies.append({"code": code.lower(), "name": code.upper(), "network": ""})
        else:
            code = (c.get("code") or c.get("currency") or c.get("symbol") or "").lower()
            if not code:
                continue
            currencies.append({
                "code": code,
                "name": c.get("name") or code.upper(),
                "network": c.get("network") or "",
                "logo": c.get("logo_url") or c.get("logo") or "",
            })
    # De-duplicate by code
    seen = set()
    dedup = []
    for c in currencies:
        if c["code"] in seen:
            continue
        seen.add(c["code"])
        dedup.append(c)
    dedup.sort(key=lambda x: x["code"])
    return {"currencies": dedup}


@api_router.get("/nowpayments/min-amount")
async def nowpayments_min_amount(currency_from: str = "usd", currency_to: str = "usdttrc20"):
    """Get the minimum crypto amount NOWPayments will accept for a given pair."""
    data = await _nowpayments_request(
        "GET",
        "/min-amount",
        params={"currency_from": currency_from.lower(), "currency_to": currency_to.lower()},
    )
    return data


class NOWPaymentsCreate(BaseModel):
    user_id: str
    amount_bdt: float  # user-facing amount in BDT (their wallet currency)
    pay_currency: str  # e.g. "usdttrc20", "btc", "ltc"


@api_router.post("/store/nowpayments/create")
async def create_nowpayments_deposit(body: NOWPaymentsCreate, request: Request):
    """Create a NOWPayments crypto deposit for topping up the store wallet.

    Flow:
      1. Convert BDT → USD (rate from settings, fallback 120 BDT ≈ 1 USD).
      2. Call NOWPayments POST /payment (direct payment, not hosted invoice).
      3. Persist a pending row in `store_deposits` with the NOWPayments payment_id.
      4. Return address + expected pay_amount + expiry so the frontend can render.
    """
    if not NOWPAYMENTS_API_KEY or not NOWPAYMENTS_IPN_SECRET:
        raise HTTPException(status_code=503, detail="NOWPayments is not configured")

    user = await db.store_users.find_one({"id": body.user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if body.amount_bdt < 50:
        raise HTTPException(status_code=400, detail="Minimum deposit is ৳50")

    # BDT → USD conversion
    settings = await get_settings()
    exchange = settings.get("exchange_rates", {}) or {}
    usd_rate = float(exchange.get("BDT_USD") or exchange.get("USD_BDT") or 120)
    if usd_rate < 1:
        usd_rate = 120.0
    amount_usd = round(body.amount_bdt / usd_rate, 2)
    if amount_usd < 1:
        amount_usd = 1.0  # NOWPayments minimum invoice

    order_id = f"topup_{secrets.token_hex(8)}"
    ipn_url = f"{NOWPAYMENTS_BASE_URL}"  # placeholder; overridden below
    # Build the public IPN URL from the request host (falls back to REACT_APP_BACKEND_URL)
    frontend_backend = os.environ.get("PUBLIC_BACKEND_URL") or ""
    if not frontend_backend:
        # derive from incoming request
        try:
            frontend_backend = str(request.base_url).rstrip("/")
        except Exception:
            frontend_backend = ""
    ipn_url = f"{frontend_backend}/api/nowpayments/ipn"

    payload = {
        "price_amount": amount_usd,
        "price_currency": "usd",
        "pay_currency": body.pay_currency.lower(),
        "ipn_callback_url": ipn_url,
        "order_id": order_id,
        "order_description": f"Ai Bazaar wallet top-up ৳{body.amount_bdt:.2f}",
        "is_fixed_rate": False,
    }
    result = await _nowpayments_request("POST", "/payment", json_body=payload)

    payment_id = str(result.get("payment_id") or "")
    if not payment_id:
        raise HTTPException(status_code=502, detail="NOWPayments did not return a payment_id")

    # Persist a pending deposit row
    deposit_doc = {
        "id": order_id,
        "user_id": body.user_id,
        "user_email": user.get("email"),
        "user_name": user.get("name") or user.get("email"),
        "amount": body.amount_bdt,
        "amount_usd": amount_usd,
        "currency": "BDT",
        "payment_method": "nowpayments",
        "pay_currency": body.pay_currency.lower(),
        "pay_amount": result.get("pay_amount"),
        "pay_address": result.get("pay_address"),
        "payin_extra_id": result.get("payin_extra_id"),
        "nowpayments_payment_id": payment_id,
        "status": "pending",
        "nowpayments_status": result.get("payment_status", "waiting"),
        "expiration_estimate_date": result.get("expiration_estimate_date"),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.store_deposits.insert_one(deposit_doc)

    return {
        "success": True,
        "order_id": order_id,
        "payment_id": payment_id,
        "pay_currency": result.get("pay_currency"),
        "pay_amount": result.get("pay_amount"),
        "pay_address": result.get("pay_address"),
        "payin_extra_id": result.get("payin_extra_id"),
        "expiration_estimate_date": result.get("expiration_estimate_date"),
        "amount_bdt": body.amount_bdt,
        "amount_usd": amount_usd,
        "status": result.get("payment_status", "waiting"),
    }


@api_router.get("/store/nowpayments/status/{payment_id}")
async def nowpayments_payment_status(payment_id: str):
    """Poll NOWPayments for the live status of a payment."""
    data = await _nowpayments_request("GET", f"/payment/{payment_id}")
    # Also fold in our local deposit record for context
    deposit = await db.store_deposits.find_one(
        {"nowpayments_payment_id": payment_id}, {"_id": 0}
    )
    return {
        "payment_id": payment_id,
        "status": data.get("payment_status", "waiting"),
        "pay_amount": data.get("pay_amount"),
        "actually_paid": data.get("actually_paid"),
        "pay_currency": data.get("pay_currency"),
        "outcome_amount": data.get("outcome_amount"),
        "outcome_currency": data.get("outcome_currency"),
        "local_deposit": deposit,
    }


def _nowpayments_verify_signature(raw_body: bytes, signature: str) -> bool:
    """HMAC-SHA512 with sorted-keys, compact JSON as documented by NOWPayments."""
    if not signature or not NOWPAYMENTS_IPN_SECRET:
        return False
    try:
        parsed = json.loads(raw_body.decode("utf-8"))
    except Exception:
        return False
    canonical = json.dumps(parsed, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    expected = hmac.new(
        NOWPAYMENTS_IPN_SECRET.strip().encode("utf-8"),
        canonical.encode("utf-8"),
        hashlib.sha512,
    ).hexdigest()
    return hmac.compare_digest(expected, signature.strip().lower())


@api_router.post("/nowpayments/ipn")
async def nowpayments_ipn(request: Request):
    """NOWPayments Instant Payment Notification webhook.

    Verifies HMAC-SHA512 signature, then credits the user's wallet exactly once
    when the payment terminates in `finished`.
    """
    signature = request.headers.get("x-nowpayments-sig", "")
    raw_body = await request.body()
    if not _nowpayments_verify_signature(raw_body, signature):
        logger.warning(f"[NOWPayments IPN] Invalid signature. sig={signature[:20]}...")
        raise HTTPException(status_code=401, detail="Invalid signature")

    try:
        message = json.loads(raw_body.decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON")

    payment_id = str(message.get("payment_id", ""))
    order_id = str(message.get("order_id", ""))
    status = (message.get("payment_status") or "").lower()
    logger.info(f"[NOWPayments IPN] payment_id={payment_id} order_id={order_id} status={status}")

    if not payment_id or not order_id:
        raise HTTPException(status_code=400, detail="Missing identifiers")

    deposit = await db.store_deposits.find_one({"id": order_id})
    if not deposit:
        # Might arrive before our create-payment returned; fall back to payment_id lookup
        deposit = await db.store_deposits.find_one({"nowpayments_payment_id": payment_id})
    if not deposit:
        logger.error(f"[NOWPayments IPN] Deposit row not found for order_id={order_id}")
        # Ack anyway so NOWPayments stops retrying — we can't credit unknown orders
        return {"ok": True, "note": "unknown_order"}

    # Idempotent status update
    await db.store_deposits.update_one(
        {"id": deposit["id"]},
        {"$set": {
            "nowpayments_status": status,
            "nowpayments_ipn_last": message,
            "nowpayments_ipn_at": datetime.now(timezone.utc).isoformat(),
        }},
    )

    # Only credit on terminal `finished` status, and only once.
    if status == "finished" and deposit.get("status") != "approved":
        # Guard against concurrent IPN retries with a conditional update
        upd = await db.store_deposits.update_one(
            {"id": deposit["id"], "status": {"$ne": "approved"}},
            {"$set": {
                "status": "approved",
                "processed_at": datetime.now(timezone.utc).isoformat(),
            }},
        )
        if upd.modified_count == 1:
            amount_bdt = float(deposit.get("amount") or 0)
            await db.store_users.update_one(
                {"id": deposit["user_id"]},
                {"$inc": {"balance": amount_bdt}},
            )
            logger.info(
                f"[NOWPayments IPN] Credited user={deposit['user_id']} amount=৳{amount_bdt}"
            )
            # Notify user by email (best-effort)
            try:
                user_email = deposit.get("user_email")
                if user_email:
                    settings = await get_settings()
                    shop_name = settings.get("shop_name", "Ai Bazaar")
                    email_html = get_transaction_email_template(
                        title="Your crypto deposit has been credited!",
                        user_name=deposit.get("user_name") or "Customer",
                        amount=amount_bdt,
                        transaction_type="deposit",
                        details={
                            "Payment Method": f"Crypto ({(deposit.get('pay_currency') or '').upper()})",
                            "NOWPayments ID": payment_id,
                            "Status": "✅ Confirmed",
                            "Date": datetime.now(timezone.utc).strftime("%B %d, %Y at %I:%M %p"),
                        },
                        shop_name=shop_name,
                        shop_logo=settings.get("shop_logo", ""),
                    )
                    send_email(user_email, f"✅ Deposit Confirmed - {shop_name}", email_html)
            except Exception as e:
                logger.error(f"[NOWPayments IPN] Email failure: {e}")
    elif status in ("failed", "expired", "refunded"):
        await db.store_deposits.update_one(
            {"id": deposit["id"], "status": "pending"},
            {"$set": {"status": status}},
        )

    return {"ok": True}


# Store Deposit Request
class DepositRequest(BaseModel):
    amount: float
    payment_method: str
    transaction_id: str
    user_id: str  # User ID from frontend

@api_router.post("/store/deposit")
async def create_deposit_request(deposit: DepositRequest):
    """Create a deposit request"""
    user_id = deposit.user_id
    
    if not user_id:
        raise HTTPException(status_code=401, detail="User ID required")
    
    # Validate amount
    if deposit.amount < 50:
        raise HTTPException(status_code=400, detail="Minimum deposit is ৳50")
    
    # Check for duplicate transaction ID
    existing = await db.store_deposits.find_one({"transaction_id": deposit.transaction_id})
    if existing:
        raise HTTPException(status_code=400, detail="This transaction ID has already been used")
    
    # Get user info
    user = await db.store_users.find_one({"id": user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Create deposit request
    deposit_id = generate_id()
    deposit_data = {
        "id": deposit_id,
        "user_id": user_id,
        "user_email": user.get("email"),
        "user_name": user.get("name"),
        "amount": deposit.amount,
        "payment_method": deposit.payment_method,
        "transaction_id": deposit.transaction_id,
        "status": "pending",  # pending, approved, rejected
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.store_deposits.insert_one(deposit_data)
    
    # Note: We don't create separate transaction entry here
    # The deposit itself will appear in transaction history when fetching from store_deposits
    
    # Notify admin (if bot is running)
    try:
        admin_id = os.environ.get('ADMIN_TELEGRAM_ID', '1517013110')
        await bot.send_message(
            chat_id=admin_id,
            text=f"💰 *New Deposit Request*\n\n"
                 f"━━━━━━━━━━━━━━━━━━━━\n"
                 f"👤 User: {user.get('name', 'N/A')}\n"
                 f"📧 Email: {user.get('email', 'N/A')}\n"
                 f"💵 Amount: *৳{deposit.amount}*\n"
                 f"💳 Method: {deposit.payment_method}\n"
                 f"🔢 TXN ID: `{deposit.transaction_id}`\n"
                 f"━━━━━━━━━━━━━━━━━━━━\n\n"
                 f"_Review and approve in Admin Panel_",
            parse_mode='Markdown'
        )
    except Exception as e:
        logger.error(f"Failed to notify admin about deposit: {e}")
    
    return {"success": True, "deposit_id": deposit_id, "message": "Deposit request submitted successfully"}

# ============== END STORE API ENDPOINTS ==============

# Restart bot with new token
@api_router.post("/bot/restart")
async def restart_bot_endpoint():
    """Restart the bot - triggers a full server restart to apply new token"""
    import subprocess
    try:
        # Trigger supervisor restart in background
        subprocess.Popen(['sudo', 'supervisorctl', 'restart', 'backend'], 
                        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return {"success": True, "message": "Bot is restarting..."}
    except Exception as e:
        logger.error(f"Failed to restart bot: {e}")
        return {"success": False, "error": str(e)}

# Start bot polling
@api_router.post("/bot/start")
async def start_bot():
    global telegram_app, TELEGRAM_BOT_TOKEN
    import asyncio
    from telegram.error import Conflict
    
    # USE .env token - it's the source of truth
    env_token = os.environ.get('TELEGRAM_BOT_TOKEN', '').strip()
    if env_token and len(env_token) > 20:
        TELEGRAM_BOT_TOKEN = env_token
        logger.info(f"[BOT] Using token from .env: {env_token[:15]}...{env_token[-5:]}")
    
    if telegram_app is None:
        logger.info(f"[BOT] Starting with token: {TELEGRAM_BOT_TOKEN[:15]}...{TELEGRAM_BOT_TOKEN[-5:]}")
        telegram_app = Application.builder().token(TELEGRAM_BOT_TOKEN).build()
        
        # Add handlers
        telegram_app.add_handler(CommandHandler("start", start_command))
        telegram_app.add_handler(CommandHandler("admin", admin_command))
        telegram_app.add_handler(CommandHandler("ck", check_cookie_command))
        telegram_app.add_handler(CommandHandler("refund", refund_command))
        telegram_app.add_handler(CommandHandler("add", add_stock_command))
        telegram_app.add_handler(CommandHandler("bonus", bonus_command))
        telegram_app.add_handler(CommandHandler("madd", mass_add_stock_command))
        telegram_app.add_handler(CommandHandler("clears", clear_stock_command))
        telegram_app.add_handler(CommandHandler("clearm", clear_membership_command))
        telegram_app.add_handler(CommandHandler("ahelp", admin_help_command))
        telegram_app.add_handler(CommandHandler("addcloud", add_cloud_command))
        telegram_app.add_handler(CommandHandler("addcloudc", add_cloud_with_check_command))
        telegram_app.add_handler(CommandHandler("rmcloud", remove_cloud_command))
        telegram_app.add_handler(CommandHandler("gethits", get_hits_command))
        telegram_app.add_handler(CommandHandler("setproxy", set_proxy_command))
        telegram_app.add_handler(CommandHandler("dl", freepik_download_command))
        telegram_app.add_handler(CommandHandler("download", freepik_download_command))
        telegram_app.add_handler(CommandHandler("dlprice", set_download_price_command))
        telegram_app.add_handler(CommandHandler("setapikey", set_freepik_api_key_command))
        telegram_app.add_handler(CommandHandler("setdownloader", set_downloader_url_command))
        telegram_app.add_handler(CallbackQueryHandler(handle_callback))
        telegram_app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, handle_text_message))
        telegram_app.add_handler(MessageHandler(filters.PHOTO, handle_photo))
        
        await telegram_app.initialize()
        await telegram_app.start()
        
        # Retry polling with conflict handling - wait for old instance to release
        max_retries = 5
        for attempt in range(max_retries):
            try:
                # Clear any existing webhook/polling before starting
                await telegram_app.bot.delete_webhook(drop_pending_updates=True)
                await asyncio.sleep(1)  # Wait a moment for cleanup
                
                await telegram_app.updater.start_polling(drop_pending_updates=True)
                logger.info(f"[BOT] Polling started successfully on attempt {attempt + 1}")
                return {"success": True, "message": "Bot started"}
            except Conflict as e:
                logger.warning(f"[BOT] Conflict on attempt {attempt + 1}/{max_retries}: {e}")
                if attempt < max_retries - 1:
                    wait_time = (attempt + 1) * 3  # 3, 6, 9, 12 seconds
                    logger.info(f"[BOT] Waiting {wait_time}s for old instance to release...")
                    await asyncio.sleep(wait_time)
                else:
                    logger.error("[BOT] Max retries reached - could not start polling due to conflict")
                    logger.error("[BOT] Another bot instance may be running. Stop it first.")
                    # Don't crash - just log the error
                    return {"success": False, "message": "Bot conflict - another instance running"}
            except Exception as e:
                logger.error(f"[BOT] Unexpected error starting polling: {e}")
                return {"success": False, "message": f"Bot start failed: {str(e)}"}
        
        return {"success": False, "message": "Bot start failed after retries"}
    return {"success": True, "message": "Bot already running"}

@api_router.post("/bot/stop")
async def stop_bot():
    global telegram_app
    if telegram_app:
        try:
            if telegram_app.updater and telegram_app.updater.running:
                await telegram_app.updater.stop()
            await telegram_app.stop()
            await telegram_app.shutdown()
        except Exception as e:
            logger.warning(f"Error stopping bot: {e}")
        finally:
            telegram_app = None
        return {"success": True, "message": "Bot stopped"}
    return {"success": True, "message": "Bot was not running"}

@api_router.get("/bot/status")
async def get_bot_status():
    """Get current bot status"""
    global telegram_app
    is_running = False
    if telegram_app:
        try:
            is_running = telegram_app.updater and telegram_app.updater.running
        except:
            is_running = False
    return {
        "running": is_running,
        "message": "Bot is running" if is_running else "Bot is stopped"
    }

@api_router.post("/bot/restart")
async def restart_bot():
    """Restart the bot - stop then start"""
    global telegram_app
    
    # Stop first
    if telegram_app:
        try:
            if telegram_app.updater and telegram_app.updater.running:
                await telegram_app.updater.stop()
            await telegram_app.stop()
            await telegram_app.shutdown()
        except Exception as e:
            logger.warning(f"Error stopping bot during restart: {e}")
        finally:
            telegram_app = None
    
    # Wait a moment
    import asyncio
    await asyncio.sleep(2)
    
    # Start again
    return await start_bot()

# ============== SLIDER MANAGEMENT APIs ==============

class SliderCreate(BaseModel):
    title: str
    subtitle: Optional[str] = None
    description: Optional[str] = None
    button_text: Optional[str] = "Shop Now"
    button_link: Optional[str] = "/store/shop"
    image_url: Optional[str] = None
    gradient_from: Optional[str] = "#7c3aed"
    gradient_to: Optional[str] = "#4f46e5"
    is_active: bool = True
    order: int = 0

@api_router.get("/admin/sliders")
async def get_admin_sliders():
    """Get all sliders for admin management"""
    sliders = await db.sliders.find({}, {"_id": 0}).sort("order", 1).to_list(100)
    return {"sliders": sliders}

@api_router.post("/admin/sliders")
async def create_slider(slider: SliderCreate):
    """Create a new slider"""
    slider_data = {
        "id": secrets.token_hex(8),
        "title": slider.title,
        "subtitle": slider.subtitle,
        "description": slider.description,
        "button_text": slider.button_text,
        "button_link": slider.button_link,
        "image_url": slider.image_url,
        "gradient_from": slider.gradient_from,
        "gradient_to": slider.gradient_to,
        "is_active": slider.is_active,
        "order": slider.order,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.sliders.insert_one(slider_data)
    return {"success": True, "slider": {k: v for k, v in slider_data.items() if k != "_id"}}

@api_router.put("/admin/sliders/{slider_id}")
async def update_slider(slider_id: str, slider: SliderCreate):
    """Update an existing slider"""
    update_data = {
        "title": slider.title,
        "subtitle": slider.subtitle,
        "description": slider.description,
        "button_text": slider.button_text,
        "button_link": slider.button_link,
        "image_url": slider.image_url,
        "gradient_from": slider.gradient_from,
        "gradient_to": slider.gradient_to,
        "is_active": slider.is_active,
        "order": slider.order,
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    result = await db.sliders.update_one({"id": slider_id}, {"$set": update_data})
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Slider not found")
    return {"success": True, "message": "Slider updated"}

@api_router.delete("/admin/sliders/{slider_id}")
async def delete_slider(slider_id: str):
    """Delete a slider"""
    result = await db.sliders.delete_one({"id": slider_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Slider not found")
    return {"success": True, "message": "Slider deleted"}

@api_router.post("/admin/sliders/upload-image")
async def upload_slider_image(file: UploadFile = File(...)):
    """Upload an image for a slider"""
    try:
        upload_dir = Path("uploads/sliders")
        upload_dir.mkdir(parents=True, exist_ok=True)
        
        file_ext = Path(file.filename).suffix.lower()
        if file_ext not in ['.jpg', '.jpeg', '.png', '.webp', '.gif']:
            raise HTTPException(status_code=400, detail="Invalid file type")
        
        filename = f"{secrets.token_hex(8)}{file_ext}"
        file_path = upload_dir / filename
        
        with open(file_path, "wb") as buffer:
            content = await file.read()
            buffer.write(content)
        
        return {"success": True, "image_url": f"/api/uploads/sliders/{filename}"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/store/sliders")
async def get_public_sliders():
    """Get active sliders for public display"""
    sliders = await db.sliders.find({"is_active": True}, {"_id": 0}).sort("order", 1).to_list(20)
    
    # Return default slider if none exist
    if not sliders:
        sliders = [{
            "id": "default",
            "title": "Premium Accounts",
            "subtitle": "Best Prices",
            "description": "AI Tools, Streaming, Gaming, VPN & more. Instant delivery with 24/7 support.",
            "button_text": "Shop Now",
            "button_link": "/store/shop",
            "gradient_from": "#7c3aed",
            "gradient_to": "#4f46e5",
            "is_active": True,
            "order": 0
        }]
    
    return {"sliders": sliders}

# ============== CATEGORY MANAGEMENT APIs ==============

class CategoryCreate(BaseModel):
    name: str
    slug: Optional[str] = None
    description: Optional[str] = None
    icon: Optional[str] = "sparkles"
    color: Optional[str] = "violet"
    is_active: bool = True
    order: int = 0

@api_router.get("/admin/categories")
async def get_admin_categories():
    """Get all categories for admin"""
    categories = await db.categories.find({}, {"_id": 0}).sort("order", 1).to_list(100)
    return {"categories": categories}

@api_router.post("/admin/categories")
async def create_category(category: CategoryCreate):
    """Create a new category"""
    # Generate slug if not provided
    slug = category.slug or category.name.lower().replace(" ", "-").replace("_", "-")
    slug = ''.join(c for c in slug if c.isalnum() or c == '-')
    
    # Check for duplicate slug
    existing = await db.categories.find_one({"slug": slug})
    if existing:
        raise HTTPException(status_code=400, detail="Category with this slug already exists")
    
    category_data = {
        "id": secrets.token_hex(8),
        "name": category.name,
        "slug": slug,
        "description": category.description,
        "icon": category.icon,
        "color": category.color,
        "is_active": category.is_active,
        "order": category.order,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.categories.insert_one(category_data)
    return {"success": True, "category": {k: v for k, v in category_data.items() if k != "_id"}}

@api_router.put("/admin/categories/{category_id}")
async def update_category(category_id: str, category: CategoryCreate):
    """Update a category"""
    update_data = {
        "name": category.name,
        "slug": category.slug,
        "description": category.description,
        "icon": category.icon,
        "color": category.color,
        "is_active": category.is_active,
        "order": category.order,
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    result = await db.categories.update_one({"id": category_id}, {"$set": update_data})
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Category not found")
    return {"success": True, "message": "Category updated"}

@api_router.delete("/admin/categories/{category_id}")
async def delete_category(category_id: str):
    """Delete a category"""
    result = await db.categories.delete_one({"id": category_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Category not found")
    # Update products in this category to uncategorized
    await db.product_folders.update_many({"category_id": category_id}, {"$set": {"category_id": None}})
    return {"success": True, "message": "Category deleted"}

@api_router.get("/store/categories")
async def get_public_categories():
    """Get active categories for store"""
    categories = await db.categories.find({"is_active": True}, {"_id": 0}).sort("order", 1).to_list(50)
    return {"categories": categories}

# ============== PRODUCT FOLDER (Parent Product) APIs ==============

class ProductFolderCreate(BaseModel):
    name: str
    description: Optional[str] = None
    category_id: Optional[str] = None
    image_url: Optional[str] = None
    base_price: Optional[float] = 0
    reseller_price: Optional[float] = None  # Special price for approved resellers
    is_active: bool = True
    featured: bool = False
    delivery_type: Optional[str] = "instant"  # 'instant' or 'manual'
    warranty_days: Optional[int] = 30
    manual_delivery_message: Optional[str] = "Our Moderator will contact you within 5-10 minutes to deliver your product"
    # Instant delivery credentials
    credentials_type: Optional[str] = "email_password"  # 'email_password', 'cookie', 'license_key', 'custom'
    credentials_email: Optional[str] = ""
    credentials_password: Optional[str] = ""
    credentials_cookie: Optional[str] = ""
    credentials_custom: Optional[str] = ""

@api_router.get("/admin/product-folders")
async def get_admin_product_folders():
    """Get all product folders for admin"""
    folders = await db.product_folders.find({}, {"_id": 0}).to_list(500)
    
    # Get stock count for each folder
    for folder in folders:
        # For Freepik folder, combine new bot-added stock + legacy
        if folder["id"] == "freepik-main":
            stock_count = await freepik_stock_count()
        else:
            stock_count = await db.product_stock.count_documents({"folder_id": folder["id"], "is_sold": {"$ne": True}})
        folder["stock_count"] = stock_count
    
    return {"folders": folders}

@api_router.post("/admin/product-folders")
async def create_product_folder(folder: ProductFolderCreate):
    """Create a new product folder"""
    folder_data = {
        "id": secrets.token_hex(8),
        "name": folder.name,
        "description": folder.description,
        "category_id": folder.category_id,
        "image_url": folder.image_url,
        "base_price": folder.base_price,
        "reseller_price": folder.reseller_price,
        "is_active": folder.is_active,
        "featured": folder.featured,
        "delivery_type": folder.delivery_type,
        "warranty_days": folder.warranty_days,
        "manual_delivery_message": folder.manual_delivery_message,
        "credentials_type": folder.credentials_type,
        "credentials_email": folder.credentials_email,
        "credentials_password": folder.credentials_password,
        "credentials_cookie": folder.credentials_cookie,
        "credentials_custom": folder.credentials_custom,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.product_folders.insert_one(folder_data)
    return {"success": True, "folder": {k: v for k, v in folder_data.items() if k != "_id"}}

@api_router.put("/admin/product-folders/{folder_id}")
async def update_product_folder(folder_id: str, folder: ProductFolderCreate):
    """Update a product folder"""
    update_data = {
        "name": folder.name,
        "description": folder.description,
        "category_id": folder.category_id,
        "image_url": folder.image_url,
        "base_price": folder.base_price,
        "reseller_price": folder.reseller_price,
        "is_active": folder.is_active,
        "featured": folder.featured,
        "delivery_type": folder.delivery_type,
        "warranty_days": folder.warranty_days,
        "manual_delivery_message": folder.manual_delivery_message,
        "credentials_type": folder.credentials_type,
        "credentials_email": folder.credentials_email,
        "credentials_password": folder.credentials_password,
        "credentials_cookie": folder.credentials_cookie,
        "credentials_custom": folder.credentials_custom,
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    result = await db.product_folders.update_one({"id": folder_id}, {"$set": update_data})
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Product folder not found")
    return {"success": True, "message": "Product folder updated"}

@api_router.delete("/admin/product-folders/{folder_id}")
async def delete_product_folder(folder_id: str):
    """Delete a product folder and its stock items"""
    result = await db.product_folders.delete_one({"id": folder_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Product folder not found")
    # Delete all stock items in this folder
    await db.product_stock.delete_many({"folder_id": folder_id})
    return {"success": True, "message": "Product folder and stock items deleted"}

# ============== MANUAL DELIVERY ORDERS ==============

@api_router.get("/admin/manual-orders")
async def get_manual_delivery_orders():
    """Get all pending manual delivery orders for admin"""
    orders = await db.store_purchases.find(
        {"delivery_type": "manual", "status": {"$in": ["pending", "processing"]}},
        {"_id": 0}
    ).sort("purchased_at", -1).to_list(100)
    
    # Get user info for each order
    for order in orders:
        user = await db.store_users.find_one({"id": order.get("user_id")}, {"_id": 0, "name": 1, "email": 1, "telegram_id": 1})
        order["user"] = user
    
    return {"orders": orders}

@api_router.get("/admin/manual-orders/count")
async def get_manual_orders_count():
    """Get count of pending manual delivery orders"""
    count = await db.store_purchases.count_documents(
        {"delivery_type": "manual", "status": {"$in": ["pending", "processing"]}}
    )
    return {"count": count}

class ManualDeliveryData(BaseModel):
    delivery_content: str
    delivery_notes: Optional[str] = ""

@api_router.post("/admin/manual-orders/{purchase_id}/deliver")
async def deliver_manual_order(purchase_id: str, delivery: ManualDeliveryData):
    """Admin delivers a manual order"""
    purchase = await db.store_purchases.find_one({"id": purchase_id})
    if not purchase:
        raise HTTPException(status_code=404, detail="Order not found")
    
    if purchase.get("status") == "delivered":
        raise HTTPException(status_code=400, detail="Order already delivered")
    
    # Update purchase with delivery content
    await db.store_purchases.update_one(
        {"id": purchase_id},
        {"$set": {
            "status": "delivered",
            "credentials": delivery.delivery_content,
            "delivery_notes": delivery.delivery_notes,
            "delivered_at": datetime.now(timezone.utc).isoformat(),
            "delivered_by": "admin"
        }}
    )
    
    # TODO: Send notification to user (Telegram/Email)
    # Get user for notification
    user = await db.store_users.find_one({"id": purchase.get("user_id")})
    if user and user.get("telegram_id"):
        try:
            # Send Telegram notification
            message = f"""✅ *Your Order Has Been Delivered!*

📦 Product: {purchase.get('product_name', 'Product')}
💰 Price: ৳{purchase.get('price', 0)}

Your credentials have been added to your purchase history.
Check "My Purchases" to view your delivery.

Thank you for your purchase! 🎉"""
            
            await telegram_app.bot.send_message(
                chat_id=user["telegram_id"],
                text=message,
                parse_mode='Markdown'
            )
        except Exception as e:
            logger.error(f"Failed to send delivery notification: {e}")
    
    return {"success": True, "message": "Order delivered successfully"}

@api_router.post("/admin/product-folders/upload-image")
async def upload_product_folder_image(file: UploadFile = File(...)):
    """Upload an image for a product folder"""
    try:
        upload_dir = Path("uploads/products")
        upload_dir.mkdir(parents=True, exist_ok=True)
        
        file_ext = Path(file.filename).suffix.lower()
        if file_ext not in ['.jpg', '.jpeg', '.png', '.webp', '.gif']:
            raise HTTPException(status_code=400, detail="Invalid file type")
        
        filename = f"{secrets.token_hex(8)}{file_ext}"
        file_path = upload_dir / filename
        
        with open(file_path, "wb") as buffer:
            content = await file.read()
            buffer.write(content)
        
        return {"success": True, "image_url": f"/api/uploads/products/{filename}"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# ============== PRODUCT STOCK (Individual Items) APIs ==============

class ProductStockCreate(BaseModel):
    folder_id: str
    delivery_type: Optional[str] = "instant"
    credential_type: Optional[str] = "email_password"
    account_email: Optional[str] = None
    account_password: Optional[str] = None
    cookie: Optional[str] = None
    license_key: Optional[str] = None
    custom_content: Optional[str] = None
    delivery_content: Optional[str] = None
    price: Optional[float] = None
    reseller_price: Optional[float] = None
    credits: Optional[int] = None
    expiry_date: Optional[str] = None
    custom_image_url: Optional[str] = None
    notes: Optional[str] = None
    warranty_days: Optional[int] = 30
    is_sold: bool = False

@api_router.get("/admin/product-stock/{folder_id}")
async def get_folder_stock(folder_id: str):
    """Get all stock items for a product folder"""
    items = await db.product_stock.find({"folder_id": folder_id}, {"_id": 0}).to_list(1000)
    return {"items": items}

@api_router.post("/admin/product-stock")
async def add_product_stock(item: ProductStockCreate):
    """Add a stock item to a product folder"""
    # Get folder's base price if price not specified
    folder = await db.product_folders.find_one({"id": item.folder_id}, {"_id": 0})
    if not folder:
        raise HTTPException(status_code=404, detail="Product folder not found")
    
    # Build the delivery content based on credential type
    delivery_content = item.delivery_content
    if item.credential_type == "email_password" and item.account_email:
        delivery_content = f"Email: {item.account_email}\nPassword: {item.account_password or ''}"
    elif item.credential_type == "cookie" and item.cookie:
        delivery_content = item.cookie
    elif item.credential_type == "license_key" and item.license_key:
        delivery_content = item.license_key
    elif item.credential_type == "custom" and item.custom_content:
        delivery_content = item.custom_content
    
    item_data = {
        "id": secrets.token_hex(8),
        "folder_id": item.folder_id,
        "delivery_type": item.delivery_type or "instant",
        "credential_type": item.credential_type or "email_password",
        "account_email": item.account_email,
        "account_password": item.account_password,
        "cookie": item.cookie,
        "license_key": item.license_key,
        "custom_content": item.custom_content,
        "delivery_content": delivery_content,
        "price": item.price if item.price is not None else folder.get("base_price", 0),
        "reseller_price": item.reseller_price,
        "credits": item.credits,
        "expiry_date": item.expiry_date,
        "custom_image_url": item.custom_image_url,
        "notes": item.notes,
        "warranty_days": item.warranty_days or 30,
        "is_sold": item.is_sold,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.product_stock.insert_one(item_data)
    return {"success": True, "item": {k: v for k, v in item_data.items() if k != "_id"}}

@api_router.put("/admin/product-stock/{item_id}")
async def update_product_stock(item_id: str, item: ProductStockCreate):
    """Update a stock item"""
    # Build the delivery content based on credential type
    delivery_content = item.delivery_content
    if item.credential_type == "email_password" and item.account_email:
        delivery_content = f"Email: {item.account_email}\nPassword: {item.account_password or ''}"
    elif item.credential_type == "cookie" and item.cookie:
        delivery_content = item.cookie
    elif item.credential_type == "license_key" and item.license_key:
        delivery_content = item.license_key
    elif item.credential_type == "custom" and item.custom_content:
        delivery_content = item.custom_content
    
    update_data = {
        "folder_id": item.folder_id,
        "delivery_type": item.delivery_type or "instant",
        "credential_type": item.credential_type or "email_password",
        "account_email": item.account_email,
        "account_password": item.account_password,
        "cookie": item.cookie,
        "license_key": item.license_key,
        "custom_content": item.custom_content,
        "delivery_content": delivery_content,
        "price": item.price,
        "reseller_price": item.reseller_price,
        "credits": item.credits,
        "expiry_date": item.expiry_date,
        "custom_image_url": item.custom_image_url,
        "notes": item.notes,
        "warranty_days": item.warranty_days or 30,
        "is_sold": item.is_sold,
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    result = await db.product_stock.update_one({"id": item_id}, {"$set": update_data})
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Stock item not found")
    return {"success": True, "message": "Stock item updated"}

@api_router.delete("/admin/product-stock/{item_id}")
async def delete_product_stock(item_id: str):
    """Delete a stock item"""
    result = await db.product_stock.delete_one({"id": item_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Stock item not found")
    return {"success": True, "message": "Stock item deleted"}

@api_router.post("/admin/product-stock/bulk-add")
async def bulk_add_product_stock(folder_id: str = Form(...), file: UploadFile = File(...)):
    """Bulk add stock items from CSV"""
    import csv
    import io
    
    folder = await db.product_folders.find_one({"id": folder_id}, {"_id": 0})
    if not folder:
        raise HTTPException(status_code=404, detail="Product folder not found")
    
    content = await file.read()
    decoded = content.decode('utf-8')
    reader = csv.DictReader(io.StringIO(decoded))
    
    added = 0
    for row in reader:
        item_data = {
            "id": secrets.token_hex(8),
            "folder_id": folder_id,
            "account_email": row.get('email', ''),
            "account_password": row.get('password', ''),
            "delivery_content": row.get('delivery_content', ''),
            "price": float(row.get('price', folder.get('base_price', 0))),
            "credits": int(row.get('credits', 0)) if row.get('credits') else None,
            "expiry_date": row.get('expiry_date', ''),
            "notes": row.get('notes', ''),
            "is_sold": False,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.product_stock.insert_one(item_data)
        added += 1
    
    return {"success": True, "added": added}

# ============== PUBLIC STORE APIs (Folder-based) ==============

@api_router.get("/store/product-folders")
async def get_store_product_folders(category: str = None):
    """Get product folders for store display"""
    query = {"is_active": True}
    if category:
        # Find category by slug
        cat = await db.categories.find_one({"slug": category}, {"_id": 0})
        if cat:
            query["category_id"] = cat["id"]
    
    folders = await db.product_folders.find(query, {"_id": 0}).to_list(200)
    
    # Default pricing for Freepik plans
    freepik_prices = {
        "Premium": 350,
        "Premium+": 450,
        "Essential": 250,
        "Business": 550,
        "Pro": 400,
    }
    
    # Add stock count and min price for each folder
    for folder in folders:
        # Check if this is a legacy sync folder (syncs with old stock collection)
        if folder.get("is_legacy_sync") and folder.get("legacy_collection") == "stock":
            # Get stock with credits >= 15000 (SAME as bot's "Buy AI Credit")
            stock_count = await db.stock.count_documents({"sold": False, "credits": {"$gte": 15000}})
            folder["stock_count"] = stock_count
            
            # Get price range based on actual items
            all_items = await db.stock.find(
                {"sold": False, "credits": {"$gte": 15000}},
                {"_id": 0, "credits": 1, "plan": 1}
            ).to_list(1000)
            
            if all_items:
                product = await db.products.find_one({"active": True}, {"_id": 0})
                if not product:
                    product = {"price_per_100k_premium": 300, "price_per_100k_premium_plus": 350}
                
                prices = [calculate_price(item.get("credits", 0), item.get("plan", "Premium"), product) for item in all_items]
                folder["min_price"] = int(min(prices)) if prices else 300
                folder["max_price"] = int(max(prices)) if prices else 500
            else:
                folder["min_price"] = 300
                folder["max_price"] = 500
        else:
            # Normal folder - get from product_stock collection
            stock_items = await db.product_stock.find(
                {"folder_id": folder["id"], "is_sold": False}, 
                {"_id": 0, "price": 1}
            ).to_list(1000)
            
            folder["stock_count"] = len(stock_items)
            if stock_items:
                prices = [item.get("price", 0) for item in stock_items if item.get("price")]
                folder["min_price"] = min(prices) if prices else folder.get("base_price", 0)
                folder["max_price"] = max(prices) if prices else folder.get("base_price", 0)
            else:
                folder["min_price"] = folder.get("base_price", 0)
                folder["max_price"] = folder.get("base_price", 0)
    
    return {"folders": folders}

@api_router.get("/store/product-folders/{folder_id}")
async def get_store_product_folder_detail(folder_id: str):
    """Get product folder with its available stock items"""
    folder = await db.product_folders.find_one({"id": folder_id, "is_active": True}, {"_id": 0})
    if not folder:
        raise HTTPException(status_code=404, detail="Product not found")
    
    # Default pricing for Freepik plans
    freepik_prices = {
        "Premium": 350,
        "Premium+": 450,
        "Essential": 250,
        "Business": 550,
        "Pro": 400,
    }
    
    stock_items = []
    
    # Check if this is the Freepik folder
    if folder_id == "freepik-main":
        # Get product pricing settings (same as bot)
        product = await db.products.find_one({"active": True}, {"_id": 0})
        if not product:
            product = {
                "price_per_100k_premium": 300,
                "price_per_100k_premium_plus": 350,
                "price_per_100k_pro": 350,
                "price_per_100k_team": 350,
                "price_per_100k_essential": 300
            }
        
        # Get ALL stock items from BOTH collections (bot writes to db.stock, legacy in db.freepik_stock)
        all_items = await freepik_stock_find(
            {"sold": {"$ne": True}, "credits": {"$gte": 15000}},
            {"file_content": 0},
            limit=1000,
        )
        
        # Calculate dynamic price for each item (same as bot)
        for item in all_items:
            credits = item.get("credits", 0)
            plan = item.get("plan", "Premium")
            account_type = item.get("account_type", "Individual")
            
            # Calculate price based on credits (same formula as bot)
            price = calculate_price(credits, plan, product)
            
            # Bot-added stock items in db.stock may not have an "id" field;
            # fall back to stringified _id so the response is stable.
            item_id = item.get("id") or (str(item.get("_id")) if item.get("_id") else None)
            
            stock_items.append({
                "id": item_id,
                "credits": credits,
                "price": round(price),
                "plan": plan,
                "account_type": account_type,
                "is_legacy": True
            })
        
        # Sort by credits descending (highest credits first)
        stock_items.sort(key=lambda x: x.get("credits", 0), reverse=True)
        
        # Group by plan for summary
        plan_counts = {}
        for item in stock_items:
            plan = item.get("plan", "Premium")
            if plan not in plan_counts:
                plan_counts[plan] = {"count": 0, "total_credits": 0}
            plan_counts[plan]["count"] += 1
            plan_counts[plan]["total_credits"] += item.get("credits", 0)
        
        folder["plans"] = [
            {
                "name": plan,
                "count": data["count"],
                "avg_credits": int(data["total_credits"] / data["count"]) if data["count"] > 0 else 0
            }
            for plan, data in plan_counts.items()
        ]
        folder["plans"].sort(key=lambda x: x["count"], reverse=True)
        # Override cached stock_count so frontend sees combined live count
        folder["stock_count"] = await freepik_stock_count()
    # Check if this is a legacy sync folder
    elif folder.get("is_legacy_sync") and folder.get("legacy_collection") == "stock":
        # Get product pricing settings (same as bot)
        product = await db.products.find_one({"active": True}, {"_id": 0})
        if not product:
            product = {
                "price_per_100k_premium": 300,
                "price_per_100k_premium_plus": 350,
                "price_per_100k_pro": 350,
                "price_per_100k_team": 350,
                "price_per_100k_essential": 300
            }
        
        # Get ALL stock items with credits >= 15000 (SAME filter as bot's "Buy AI Credit")
        all_items = await db.stock.find(
            {"sold": False, "credits": {"$gte": 15000}},
            {"_id": 0, "file_content": 0}
        ).to_list(1000)
        
        # Calculate dynamic price for each item (same as bot)
        for item in all_items:
            credits = item.get("credits", 0)
            plan = item.get("plan", "Premium")
            account_type = item.get("account_type", "Individual")
            
            # Calculate price based on credits (same formula as bot)
            price = calculate_price(credits, plan, product)
            
            stock_items.append({
                "id": item["id"],
                "credits": credits,
                "price": round(price),
                "plan": plan,
                "account_type": account_type,
                "is_legacy": True
            })
        
        # Sort by credits descending (highest credits first)
        stock_items.sort(key=lambda x: x.get("credits", 0), reverse=True)
        
        # Group by plan for summary
        plan_counts = {}
        for item in stock_items:
            plan = item.get("plan", "Premium")
            if plan not in plan_counts:
                plan_counts[plan] = {"count": 0, "total_credits": 0}
            plan_counts[plan]["count"] += 1
            plan_counts[plan]["total_credits"] += item.get("credits", 0)
        
        folder["plans"] = [
            {
                "name": plan,
                "count": data["count"],
                "avg_credits": int(data["total_credits"] / data["count"]) if data["count"] > 0 else 0
            }
            for plan, data in plan_counts.items()
        ]
        folder["plans"].sort(key=lambda x: x["count"], reverse=True)
    else:
        # Normal folder - get from product_stock collection
        stock_items_raw = await db.product_stock.find(
            {"folder_id": folder_id, "is_sold": False},
            {"_id": 0, "account_password": 0, "delivery_content": 0}
        ).to_list(100)
        
        # Add folder info to each stock item for frontend display
        for item in stock_items_raw:
            item["product_name"] = folder.get("name", "Product")
            # Use stock item's warranty_days if set, otherwise fall back to folder's warranty
            if not item.get("warranty_days"):
                item["warranty_days"] = folder.get("warranty_days", 30)
            item["delivery_type"] = item.get("delivery_type") or folder.get("delivery_type", "instant")
            item["price"] = item.get("price") or folder.get("base_price", 0)
            item["is_legacy"] = False
        
        stock_items = stock_items_raw
    
    # Add product type info to folder
    folder["is_freepik_type"] = folder.get("is_legacy_sync", False)
    
    # Get category info
    if folder.get("category_id"):
        category = await db.categories.find_one({"id": folder["category_id"]}, {"_id": 0})
        folder["category"] = category
    
    return {"folder": folder, "items": stock_items}

@api_router.get("/store/featured-products")
async def get_featured_products_new():
    """Get featured product folders for homepage"""
    # Default pricing for Freepik plans
    freepik_prices = {
        "Premium": 350,
        "Premium+": 450,
        "Essential": 250,
        "Business": 550,
        "Pro": 400,
    }
    
    # Get all active product folders
    folders = await db.product_folders.find(
        {"is_active": True}, 
        {"_id": 0}
    ).limit(8).to_list(8)
    
    products = []
    
    for folder in folders:
        # Freepik folder: combine new bot-added stock (db.stock) + legacy (db.freepik_stock)
        if folder.get("id") == "freepik-main":
            stock_count = await freepik_stock_count()
            folder["stock_count"] = stock_count

            pipeline = [
                {"$match": {"sold": {"$ne": True}, "plan": {"$ne": None}}},
                {"$group": {
                    "_id": None,
                    "avg_credits": {"$avg": "$credits"},
                    "plans": {"$addToSet": "$plan"}
                }}
            ]
            stats = await freepik_stock_aggregate(pipeline)
            if stats:
                plans = list({p for s in stats for p in s.get("plans", [])})
                prices = [freepik_prices.get(p, 300) for p in plans if p]
                folder["min_price"] = min(prices) if prices else 300
                folder["max_price"] = max(prices) if prices else 500
                avg_credits_vals = [s.get("avg_credits") for s in stats if s.get("avg_credits")]
                folder["credits"] = int(sum(avg_credits_vals) / len(avg_credits_vals)) if avg_credits_vals else None
            else:
                folder["min_price"] = folder.get("base_price", 300)
                folder["max_price"] = folder.get("base_price", 500)
        # Check if this is a legacy sync folder
        elif folder.get("is_legacy_sync") and folder.get("legacy_collection") == "stock":
            # Get stock count from old collection
            stock_count = await db.stock.count_documents({"sold": {"$ne": True}})
            folder["stock_count"] = stock_count
            
            # Get price range and credits
            pipeline = [
                {"$match": {"sold": {"$ne": True}, "plan": {"$ne": None}}},
                {"$group": {
                    "_id": None,
                    "avg_credits": {"$avg": "$credits"},
                    "plans": {"$addToSet": "$plan"}
                }}
            ]
            stats = await db.stock.aggregate(pipeline).to_list(1)
            if stats:
                plans = stats[0].get("plans", [])
                prices = [freepik_prices.get(p, 300) for p in plans if p]
                folder["min_price"] = min(prices) if prices else 300
                folder["max_price"] = max(prices) if prices else 500
                folder["credits"] = int(stats[0].get("avg_credits", 0)) if stats[0].get("avg_credits") else None
            else:
                folder["min_price"] = 300
                folder["max_price"] = 500
        else:
            # Normal folder
            stock_count = await db.product_stock.count_documents({"folder_id": folder["id"], "is_sold": False})
            folder["stock_count"] = stock_count
            
            min_item = await db.product_stock.find_one(
                {"folder_id": folder["id"], "is_sold": False},
                {"_id": 0, "price": 1},
                sort=[("price", 1)]
            )
            folder["min_price"] = min_item.get("price", folder.get("base_price", 0)) if min_item else folder.get("base_price", 0)
        
        # Strip sensitive fields before returning
        for key in ["credentials_email", "credentials_password", "credentials_cookie", "credentials_custom", "credentials_type", "delivery_content"]:
            folder.pop(key, None)
        products.append(folder)
    
    return {"products": products}

# ============== SELLER SYSTEM APIs ==============

@api_router.post("/seller/apply")
async def apply_as_seller(
    shop_name: str = Form(...),
    whatsapp_number: str = Form(...),
    telegram_username: str = Form(None),
    shop_logo: UploadFile = File(...),
    user_id: str = Form(...)
):
    """User applies to become a seller"""
    try:
        # Check if user exists in multiple collections
        user = await db.users.find_one({"id": user_id})
        if not user:
            # Try finding by telegram_id in users collection
            user = await db.users.find_one({"telegram_id": user_id})
        if not user:
            # Try finding in store_users collection (website users)
            user = await db.store_users.find_one({"id": user_id})
        
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        
        # Check if user already has a pending or approved application
        existing = await db.seller_applications.find_one({
            "user_id": user.get("id", user.get("telegram_id")),
            "status": {"$in": ["pending", "approved"]}
        })
        if existing:
            if existing["status"] == "approved":
                raise HTTPException(status_code=400, detail="You are already an approved seller")
            raise HTTPException(status_code=400, detail="You already have a pending application")
        
        # Check if shop name is unique
        existing_shop = await db.sellers.find_one({"shop_name": {"$regex": f"^{shop_name}$", "$options": "i"}})
        if existing_shop:
            raise HTTPException(status_code=400, detail="Shop name already taken")
        
        # Generate slug from shop name
        shop_slug = re.sub(r'[^a-zA-Z0-9]+', '-', shop_name.lower()).strip('-')
        existing_slug = await db.sellers.find_one({"shop_slug": shop_slug})
        if existing_slug:
            shop_slug = f"{shop_slug}-{secrets.token_hex(3)}"
        
        # Save shop logo
        logo_filename = f"seller_{generate_id()}_{shop_logo.filename}"
        logo_path = f"/app/backend/uploads/sellers/{logo_filename}"
        os.makedirs("/app/backend/uploads/sellers", exist_ok=True)
        
        with open(logo_path, "wb") as f:
            content = await shop_logo.read()
            f.write(content)
        
        # Create application
        application_id = generate_id()
        application_data = {
            "id": application_id,
            "user_id": user.get("id", user.get("telegram_id")),
            "user_name": user.get("name", user.get("username", "Unknown")),
            "user_email": user.get("email"),
            "shop_name": shop_name,
            "shop_slug": shop_slug,
            "shop_logo": f"/api/uploads/sellers/{logo_filename}",
            "whatsapp_number": whatsapp_number,
            "telegram_username": telegram_username,
            "status": "pending",  # pending, approved, rejected
            "created_at": datetime.now(timezone.utc).isoformat(),
            "reviewed_at": None,
            "reviewed_by": None,
            "rejection_reason": None
        }
        
        await db.seller_applications.insert_one(application_data)
        
        # Notify admin
        try:
            admin_bot = get_bot()
            if admin_bot and ADMIN_TELEGRAM_ID:
                await admin_bot.send_message(
                    chat_id=ADMIN_TELEGRAM_ID,
                    text=f"🏪 *New Seller Application*\n\n"
                         f"👤 User: {user.get('name', user.get('username', 'Unknown'))}\n"
                         f"🏷️ Shop Name: {shop_name}\n"
                         f"📱 WhatsApp: {whatsapp_number}\n"
                         f"✈️ Telegram: @{telegram_username or 'Not provided'}\n\n"
                         f"Review in admin panel: /admin/sellers",
                    parse_mode="Markdown"
                )
        except Exception as e:
            logger.error(f"Failed to notify admin: {e}")
        
        return {
            "success": True,
            "message": "Application submitted successfully! We will review it soon.",
            "application_id": application_id
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error in seller application: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/seller/application-status/{user_id}")
async def get_seller_application_status(user_id: str):
    """Get seller application status for a user"""
    application = await db.seller_applications.find_one(
        {"user_id": user_id},
        {"_id": 0},
        sort=[("created_at", -1)]
    )
    
    if not application:
        return {"has_application": False}
    
    return {
        "has_application": True,
        "application": application
    }

@api_router.get("/seller/my-store/{user_id}")
async def get_seller_store(user_id: str):
    """Get seller's store info if approved"""
    seller = await db.sellers.find_one({"user_id": user_id}, {"_id": 0})
    if not seller:
        return {"is_seller": False}
    
    return {"is_seller": True, "seller": seller}

@api_router.get("/seller/products/{seller_id}")
async def get_seller_products(seller_id: str):
    """Get all products for a seller"""
    products = await db.seller_products.find(
        {"seller_id": seller_id},
        {"_id": 0}
    ).to_list(100)
    
    # Add stock count for each product
    for product in products:
        stock_count = await db.seller_product_stock.count_documents({
            "product_id": product["id"],
            "is_sold": False
        })
        product["stock_count"] = stock_count
    
    return {"products": products}

@api_router.post("/seller/products")
async def create_seller_product(
    seller_id: str = Form(...),
    name: str = Form(...),
    description: str = Form(...),
    price: float = Form(...),
    reseller_price: float = Form(None),
    category: str = Form(None),
    new_category: str = Form(None),
    delivery_type: str = Form("instant"),
    credential_type: str = Form(None),
    warranty_days: int = Form(0),
    image: UploadFile = File(None)
):
    """Create a new product for seller"""
    # Verify seller exists and is active
    seller = await db.sellers.find_one({"id": seller_id, "is_active": True})
    if not seller:
        raise HTTPException(status_code=403, detail="Seller not found or inactive")
    
    # Handle new category suggestion
    pending_category = None
    final_category = category
    needs_approval = False
    
    if new_category and new_category.strip():
        # Check if category already exists
        existing_cat = await db.store_categories.find_one({
            "name": {"$regex": f"^{new_category.strip()}$", "$options": "i"}
        })
        if existing_cat:
            final_category = existing_cat["name"]
        else:
            # Create pending category suggestion
            pending_category = new_category.strip()
            final_category = pending_category
            needs_approval = True
            
            # Save to pending categories
            await db.pending_categories.insert_one({
                "id": generate_id(),
                "name": pending_category,
                "suggested_by": seller_id,
                "seller_name": seller["shop_name"],
                "status": "pending",
                "created_at": datetime.now(timezone.utc).isoformat()
            })
    
    # Save image if provided
    image_url = None
    if image:
        image_filename = f"seller_product_{generate_id()}_{image.filename}"
        image_path = f"/app/backend/uploads/seller_products/{image_filename}"
        os.makedirs("/app/backend/uploads/seller_products", exist_ok=True)
        
        with open(image_path, "wb") as f:
            content = await image.read()
            f.write(content)
        image_url = f"/api/uploads/seller_products/{image_filename}"
    
    product_id = generate_id()
    product_data = {
        "id": product_id,
        "seller_id": seller_id,
        "shop_name": seller["shop_name"],
        "shop_slug": seller["shop_slug"],
        "name": name,
        "description": description,
        "price": price,
        "reseller_price": reseller_price,
        "category": final_category,
        "pending_category": pending_category,
        "image_url": image_url,
        "delivery_type": delivery_type,
        "credential_type": credential_type,
        "warranty_days": warranty_days,
        "is_active": False,  # Always pending until admin approval
        "approval_status": "pending",
        "total_sold": 0,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.seller_products.insert_one(product_data)
    
    # Always notify admin for new products
    try:
        admin_bot = get_bot()
        if admin_bot and ADMIN_TELEGRAM_ID:
            category_text = f"🏷️ New Category: {pending_category}" if pending_category else f"🏷️ Category: {final_category or 'None'}"
            
            # Create inline keyboard for approve/reject
            from telegram import InlineKeyboardButton, InlineKeyboardMarkup
            keyboard = [
                [
                    InlineKeyboardButton("✅ Approve", callback_data=f"approve_product:{product_id}"),
                    InlineKeyboardButton("❌ Reject", callback_data=f"reject_product:{product_id}")
                ]
            ]
            reply_markup = InlineKeyboardMarkup(keyboard)
            
            await admin_bot.send_message(
                chat_id=ADMIN_TELEGRAM_ID,
                text=f"📦 *New Product Pending Approval*\n\n"
                     f"🏪 Seller: {seller['shop_name']}\n"
                     f"📦 Product: {name}\n"
                     f"{category_text}\n"
                     f"💰 Price: ৳{price}\n"
                     f"📝 Description: {description[:100]}{'...' if len(description) > 100 else ''}\n\n"
                     f"Use buttons below or review in admin panel",
                parse_mode="Markdown",
                reply_markup=reply_markup
            )
    except Exception as e:
        logger.error(f"Failed to notify admin: {e}")
    
    return {
        "success": True, 
        "product": {k: v for k, v in product_data.items() if k != "_id"},
        "needs_approval": True,
        "message": "Product submitted! Awaiting admin approval."
    }

@api_router.put("/seller/products/{product_id}")
async def update_seller_product(
    product_id: str,
    seller_id: str = Form(...),
    name: str = Form(...),
    description: str = Form(...),
    price: float = Form(...),
    reseller_price: float = Form(None),
    category: str = Form(None),
    delivery_type: str = Form("instant"),
    credential_type: str = Form(None),
    warranty_days: int = Form(0),
    is_active: bool = Form(True),
    image: UploadFile = File(None)
):
    """Update a seller's product"""
    product = await db.seller_products.find_one({"id": product_id, "seller_id": seller_id})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    update_data = {
        "name": name,
        "description": description,
        "price": price,
        "reseller_price": reseller_price,
        "category": category,
        "delivery_type": delivery_type,
        "credential_type": credential_type,
        "warranty_days": warranty_days,
        "is_active": is_active,
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    
    if image:
        image_filename = f"seller_product_{generate_id()}_{image.filename}"
        image_path = f"/app/backend/uploads/seller_products/{image_filename}"
        os.makedirs("/app/backend/uploads/seller_products", exist_ok=True)
        
        with open(image_path, "wb") as f:
            content = await image.read()
            f.write(content)
        update_data["image_url"] = f"/api/uploads/seller_products/{image_filename}"
    
    await db.seller_products.update_one({"id": product_id}, {"$set": update_data})
    
    return {"success": True, "message": "Product updated"}

@api_router.delete("/seller/products/{product_id}")
async def delete_seller_product(product_id: str, seller_id: str):
    """Delete a seller's product"""
    result = await db.seller_products.delete_one({"id": product_id, "seller_id": seller_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Product not found")
    
    # Delete associated stock
    await db.seller_product_stock.delete_many({"product_id": product_id})
    
    return {"success": True, "message": "Product deleted"}

@api_router.post("/seller/products/{product_id}/stock")
async def add_seller_product_stock(product_id: str, seller_id: str = Form(...), credentials: str = Form(...)):
    """Add stock to a seller's product"""
    product = await db.seller_products.find_one({"id": product_id, "seller_id": seller_id})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    credential_type = product.get('credential_type', 'email_password')
    
    # Use special separator ||| for multiple stock items (preserves newlines within each item)
    if '|||' in credentials:
        cred_lines = [c.strip() for c in credentials.split('|||') if c.strip()]
    elif credential_type in ['cookie', 'license_key', 'other']:
        # Single stock item - preserve newlines for cookie/license/other
        cred_lines = [credentials.strip()] if credentials.strip() else []
    else:
        # Multiple stock items - split by newlines (email:password format)
        cred_lines = [c.strip() for c in credentials.strip().split('\n') if c.strip()]
    
    added_count = 0
    for cred in cred_lines:
        stock_item = {
            "id": generate_id(),
            "product_id": product_id,
            "seller_id": seller_id,
            "credentials": cred,
            "is_sold": False,
            "sold_to": None,
            "sold_at": None,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.seller_product_stock.insert_one(stock_item)
        added_count += 1
    
    return {"success": True, "added_count": added_count}

@api_router.get("/seller/products/{product_id}/stock")
async def get_seller_product_stock(product_id: str, seller_id: str):
    """Get stock items for a seller's product"""
    items = await db.seller_product_stock.find(
        {"product_id": product_id, "seller_id": seller_id},
        {"_id": 0}
    ).to_list(500)
    
    return {"items": items}

@api_router.delete("/seller/stock/{stock_id}")
async def delete_seller_stock(stock_id: str, seller_id: str):
    """Delete a stock item"""
    result = await db.seller_product_stock.delete_one({"id": stock_id, "seller_id": seller_id, "is_sold": False})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Stock item not found or already sold")
    
    return {"success": True}

@api_router.get("/seller/orders/{seller_id}")
async def get_seller_orders(seller_id: str):
    """Get all orders for a seller's products"""
    orders = await db.seller_orders.find(
        {"seller_id": seller_id},
        {"_id": 0}
    ).sort("created_at", -1).to_list(100)
    
    return {"orders": orders}

@api_router.get("/seller/stats/{seller_id}")
async def get_seller_stats(seller_id: str):
    """Get seller statistics"""
    seller = await db.sellers.find_one({"id": seller_id}, {"_id": 0})
    if not seller:
        raise HTTPException(status_code=404, detail="Seller not found")
    
    total_products = await db.seller_products.count_documents({"seller_id": seller_id})
    active_products = await db.seller_products.count_documents({"seller_id": seller_id, "is_active": True})
    total_stock = await db.seller_product_stock.count_documents({"seller_id": seller_id, "is_sold": False})
    total_sold = await db.seller_product_stock.count_documents({"seller_id": seller_id, "is_sold": True})
    
    # Calculate earnings
    orders = await db.seller_orders.find({"seller_id": seller_id, "status": "completed"}).to_list(1000)
    total_earnings = sum(order.get("seller_amount", 0) for order in orders)
    
    return {
        "total_products": total_products,
        "active_products": active_products,
        "total_stock": total_stock,
        "total_sold": total_sold,
        "total_earnings": total_earnings,
        "shop_name": seller["shop_name"],
        "shop_slug": seller["shop_slug"],
        "created_at": seller.get("created_at")
    }

# ============== PUBLIC SELLER STORE APIs ==============

@api_router.get("/store/seller/{shop_slug}")
async def get_seller_public_store(shop_slug: str):
    """Get public seller store by slug"""
    seller = await db.sellers.find_one({"shop_slug": shop_slug, "is_active": True}, {"_id": 0})
    if not seller:
        raise HTTPException(status_code=404, detail="Store not found")
    
    # Get seller's active products with stock count
    products = await db.seller_products.find(
        {"seller_id": seller["id"], "is_active": True},
        {"_id": 0}
    ).to_list(100)
    
    for product in products:
        stock_count = await db.seller_product_stock.count_documents({
            "product_id": product["id"],
            "is_sold": False
        })
        product["stock_count"] = stock_count
    
    # Remove sensitive seller info
    public_seller = {
        "id": seller["id"],
        "shop_name": seller["shop_name"],
        "shop_slug": seller["shop_slug"],
        "shop_logo": seller.get("shop_logo"),
        "whatsapp_number": seller.get("whatsapp_number"),
        "telegram_username": seller.get("telegram_username"),
        "total_sold": seller.get("total_sold", 0),
        "created_at": seller.get("created_at")
    }
    
    return {"seller": public_seller, "products": products}

@api_router.get("/store/seller/{shop_slug}/product/{product_id}")
async def get_seller_product_detail(shop_slug: str, product_id: str):
    """Get seller product details for purchase"""
    seller = await db.sellers.find_one({"shop_slug": shop_slug, "is_active": True}, {"_id": 0})
    if not seller:
        raise HTTPException(status_code=404, detail="Store not found")
    
    product = await db.seller_products.find_one(
        {"id": product_id, "seller_id": seller["id"], "is_active": True},
        {"_id": 0}
    )
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    stock_count = await db.seller_product_stock.count_documents({
        "product_id": product_id,
        "is_sold": False
    })
    product["stock_count"] = stock_count
    
    return {"seller": {"shop_name": seller["shop_name"], "shop_slug": seller["shop_slug"]}, "product": product}

@api_router.post("/store/seller/checkout")
async def checkout_seller_product(
    product_id: str = Form(...),
    seller_id: str = Form(...),
    user_id: str = Form(...),
    quantity: int = Form(1)
):
    """Purchase from a seller's store"""
    # Get product
    product = await db.seller_products.find_one({"id": product_id, "seller_id": seller_id, "is_active": True})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    # Get seller
    seller = await db.sellers.find_one({"id": seller_id, "is_active": True})
    if not seller:
        raise HTTPException(status_code=404, detail="Seller not found")
    
    # Get user - check both collections
    user = await db.users.find_one({"$or": [{"id": user_id}, {"telegram_id": user_id}]})
    user_collection = "users"
    if not user:
        user = await db.store_users.find_one({"id": user_id})
        user_collection = "store_users"
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Check stock availability
    available_stock = await db.seller_product_stock.find(
        {"product_id": product_id, "is_sold": False}
    ).to_list(quantity)
    
    if len(available_stock) < quantity:
        raise HTTPException(status_code=400, detail=f"Only {len(available_stock)} items in stock")
    
    total_price = product["price"] * quantity
    
    # Check user balance
    if user.get("balance", 0) < total_price:
        raise HTTPException(status_code=400, detail="Insufficient balance")
    
    # Process purchase
    purchased_items = []
    for stock_item in available_stock[:quantity]:
        # Mark as sold
        await db.seller_product_stock.update_one(
            {"id": stock_item["id"]},
            {"$set": {
                "is_sold": True,
                "sold_to": user_id,
                "sold_at": datetime.now(timezone.utc).isoformat()
            }}
        )
        purchased_items.append({
            "stock_id": stock_item["id"],
            "credentials": stock_item["credentials"]
        })
    
    # Deduct from user balance - use correct collection
    if user_collection == "users":
        await db.users.update_one(
            {"$or": [{"id": user_id}, {"telegram_id": user_id}]},
            {"$inc": {"balance": -total_price}}
        )
    else:
        await db.store_users.update_one(
            {"id": user_id},
            {"$inc": {"balance": -total_price}}
        )
    
    # Create order record
    order_id = generate_id()
    order_data = {
        "id": order_id,
        "user_id": user_id,
        "user_name": user.get("name", user.get("username")),
        "seller_id": seller_id,
        "shop_name": seller["shop_name"],
        "product_id": product_id,
        "product_name": product["name"],
        "quantity": quantity,
        "unit_price": product["price"],
        "total_price": total_price,
        "seller_amount": total_price,  # Full amount goes to seller (no commission)
        "delivery_type": product.get("delivery_type", "instant"),
        "warranty_days": product.get("warranty_days", 0),
        "warranty_expires": (datetime.now(timezone.utc) + timedelta(days=product.get("warranty_days", 0))).isoformat() if product.get("warranty_days", 0) > 0 else None,
        "purchased_items": purchased_items if product.get("delivery_type") == "instant" else [],
        "status": "completed" if product.get("delivery_type") == "instant" else "pending",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.seller_orders.insert_one(order_data)
    
    # Update seller total sold
    await db.sellers.update_one(
        {"id": seller_id},
        {"$inc": {"total_sold": quantity, "total_earnings": total_price}}
    )
    
    # Update product total sold
    await db.seller_products.update_one(
        {"id": product_id},
        {"$inc": {"total_sold": quantity}}
    )
    
    # Notify seller if manual delivery
    if product.get("delivery_type") == "manual":
        try:
            seller_user = await db.users.find_one({"id": seller["user_id"]})
            if seller_user and seller_user.get("telegram_id"):
                admin_bot = get_bot()
                if admin_bot:
                    await admin_bot.send_message(
                        chat_id=seller_user["telegram_id"],
                        text=f"🛒 *New Order!*\n\n"
                             f"📦 Product: {product['name']}\n"
                             f"👤 Buyer: {user.get('name', 'User')}\n"
                             f"💰 Amount: ৳{total_price}\n"
                             f"📋 Quantity: {quantity}\n\n"
                             f"Please deliver the product manually.",
                        parse_mode="Markdown"
                    )
        except Exception as e:
            logger.error(f"Failed to notify seller: {e}")
    
    return {
        "success": True,
        "order_id": order_id,
        "message": "Purchase successful!",
        "credentials": purchased_items if product.get("delivery_type") == "instant" else None,
        "is_manual": product.get("delivery_type") == "manual"
    }

# ============== ADMIN SELLER MANAGEMENT APIs ==============

@api_router.get("/admin/seller-applications")
async def get_seller_applications(status: str = None):
    """Get all seller applications for admin"""
    query = {}
    if status:
        query["status"] = status
    
    applications = await db.seller_applications.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
    return {"applications": applications}

@api_router.get("/admin/seller-applications/count")
async def get_pending_applications_count():
    """Get count of pending seller applications"""
    count = await db.seller_applications.count_documents({"status": "pending"})
    return {"count": count}

@api_router.post("/admin/seller-applications/{application_id}/approve")
async def approve_seller_application(application_id: str):
    """Approve a seller application"""
    application = await db.seller_applications.find_one({"id": application_id})
    if not application:
        raise HTTPException(status_code=404, detail="Application not found")
    
    if application["status"] != "pending":
        raise HTTPException(status_code=400, detail="Application already processed")
    
    # Create seller record
    seller_id = generate_id()
    seller_data = {
        "id": seller_id,
        "user_id": application["user_id"],
        "shop_name": application["shop_name"],
        "shop_slug": application["shop_slug"],
        "shop_logo": application.get("shop_logo"),
        "whatsapp_number": application["whatsapp_number"],
        "telegram_username": application.get("telegram_username"),
        "is_active": True,
        "total_sold": 0,
        "total_earnings": 0,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.sellers.insert_one(seller_data)
    
    # Update application status
    await db.seller_applications.update_one(
        {"id": application_id},
        {"$set": {
            "status": "approved",
            "reviewed_at": datetime.now(timezone.utc).isoformat(),
            "seller_id": seller_id
        }}
    )
    
    # Update user's is_seller flag - check both collections
    update_result = await db.users.update_one(
        {"$or": [{"id": application["user_id"]}, {"telegram_id": application["user_id"]}]},
        {"$set": {"is_seller": True, "seller_id": seller_id}}
    )
    if update_result.modified_count == 0:
        # Try store_users collection
        await db.store_users.update_one(
            {"id": application["user_id"]},
            {"$set": {"is_seller": True, "seller_id": seller_id}}
        )
    
    # Notify user
    try:
        user = await db.users.find_one({"$or": [{"id": application["user_id"]}, {"telegram_id": application["user_id"]}]})
        if user and user.get("telegram_id"):
            admin_bot = get_bot()
            if admin_bot:
                await admin_bot.send_message(
                    chat_id=user["telegram_id"],
                    text=f"🎉 *Congratulations!*\n\n"
                         f"Your seller application for *{application['shop_name']}* has been approved!\n\n"
                         f"🔗 Your store link: /store/{application['shop_slug']}\n\n"
                         f"You can now start listing products in your dashboard.",
                    parse_mode="Markdown"
                )
    except Exception as e:
        logger.error(f"Failed to notify user: {e}")
    
    return {"success": True, "message": "Seller approved successfully", "seller_id": seller_id}

@api_router.post("/admin/seller-applications/{application_id}/reject")
async def reject_seller_application(application_id: str, reason: str = Form(None)):
    """Reject a seller application"""
    application = await db.seller_applications.find_one({"id": application_id})
    if not application:
        raise HTTPException(status_code=404, detail="Application not found")
    
    if application["status"] != "pending":
        raise HTTPException(status_code=400, detail="Application already processed")
    
    await db.seller_applications.update_one(
        {"id": application_id},
        {"$set": {
            "status": "rejected",
            "reviewed_at": datetime.now(timezone.utc).isoformat(),
            "rejection_reason": reason
        }}
    )
    
    # Notify user
    try:
        user = await db.users.find_one({"$or": [{"id": application["user_id"]}, {"telegram_id": application["user_id"]}]})
        if user and user.get("telegram_id"):
            admin_bot = get_bot()
            if admin_bot:
                rejection_msg = f"\n\nReason: {reason}" if reason else ""
                await admin_bot.send_message(
                    chat_id=user["telegram_id"],
                    text=f"❌ *Seller Application Rejected*\n\n"
                         f"Your application for *{application['shop_name']}* was not approved.{rejection_msg}\n\n"
                         f"You can apply again with updated information.",
                    parse_mode="Markdown"
                )
    except Exception as e:
        logger.error(f"Failed to notify user: {e}")
    
    return {"success": True, "message": "Application rejected"}

@api_router.get("/admin/sellers")
async def get_all_sellers():
    """Get all approved sellers"""
    sellers = await db.sellers.find({}, {"_id": 0}).sort("created_at", -1).to_list(100)
    
    for seller in sellers:
        product_count = await db.seller_products.count_documents({"seller_id": seller["id"]})
        seller["product_count"] = product_count
    
    return {"sellers": sellers}

@api_router.put("/admin/sellers/{seller_id}/toggle")
async def toggle_seller_status(seller_id: str):
    """Toggle seller active status"""
    seller = await db.sellers.find_one({"id": seller_id})
    if not seller:
        raise HTTPException(status_code=404, detail="Seller not found")
    
    new_status = not seller.get("is_active", True)
    await db.sellers.update_one({"id": seller_id}, {"$set": {"is_active": new_status}})
    
    return {"success": True, "is_active": new_status}

# ============== PRODUCT APPROVAL APIs ==============

@api_router.get("/admin/pending-products")
async def get_pending_products():
    """Get all products pending approval"""
    products = await db.seller_products.find(
        {"approval_status": "pending"},
        {"_id": 0}
    ).sort("created_at", -1).to_list(100)
    
    return {"products": products}

@api_router.get("/admin/pending-products/count")
async def get_pending_products_count():
    """Get count of pending products"""
    count = await db.seller_products.count_documents({"approval_status": "pending"})
    return {"count": count}

@api_router.get("/admin/approved-products")
async def get_approved_products():
    """Get all approved seller products for admin to manage featured status"""
    products = await db.seller_products.find(
        {"approval_status": "approved"},
        {"_id": 0}
    ).sort("created_at", -1).to_list(200)
    
    # Get seller info for each product
    for product in products:
        seller = await db.sellers.find_one({"id": product.get("seller_id")}, {"_id": 0, "shop_name": 1})
        if seller:
            product["shop_name"] = seller.get("shop_name")
    
    return {"products": products}

@api_router.post("/admin/products/{product_id}/approve")
async def approve_seller_product(product_id: str):
    """Approve a seller's product"""
    product = await db.seller_products.find_one({"id": product_id})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    # Approve the product
    await db.seller_products.update_one(
        {"id": product_id},
        {"$set": {
            "is_active": True,
            "approval_status": "approved",
            "approved_at": datetime.now(timezone.utc).isoformat()
        }}
    )
    
    # If there's a pending category, approve it
    if product.get("pending_category"):
        # Check if category already exists
        existing = await db.store_categories.find_one({
            "name": {"$regex": f"^{product['pending_category']}$", "$options": "i"}
        })
        if not existing:
            # Create the new category
            cat_id = generate_id()
            slug = re.sub(r'[^a-zA-Z0-9]+', '-', product['pending_category'].lower()).strip('-')
            await db.store_categories.insert_one({
                "id": cat_id,
                "name": product['pending_category'],
                "slug": slug,
                "description": f"Category suggested by {product.get('shop_name', 'seller')}",
                "icon": "tag",
                "color": "emerald",
                "is_active": True,
                "order": 99,
                "created_at": datetime.now(timezone.utc).isoformat()
            })
        
        # Update pending category status
        await db.pending_categories.update_one(
            {"name": product['pending_category'], "status": "pending"},
            {"$set": {"status": "approved", "approved_at": datetime.now(timezone.utc).isoformat()}}
        )
    
    return {"success": True, "message": "Product approved"}

@api_router.post("/admin/products/{product_id}/reject")
async def reject_seller_product(product_id: str, reason: str = Form(None)):
    """Reject a seller's product"""
    product = await db.seller_products.find_one({"id": product_id})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    await db.seller_products.update_one(
        {"id": product_id},
        {"$set": {
            "is_active": False,
            "approval_status": "rejected",
            "rejection_reason": reason,
            "rejected_at": datetime.now(timezone.utc).isoformat()
        }}
    )
    
    # Reject the pending category too
    if product.get("pending_category"):
        await db.pending_categories.update_one(
            {"name": product['pending_category'], "status": "pending"},
            {"$set": {"status": "rejected", "rejected_at": datetime.now(timezone.utc).isoformat()}}
        )
    
    return {"success": True, "message": "Product rejected"}

@api_router.get("/admin/pending-categories")
async def get_pending_categories():
    """Get all pending category suggestions"""
    categories = await db.pending_categories.find(
        {"status": "pending"},
        {"_id": 0}
    ).sort("created_at", -1).to_list(100)
    
    return {"categories": categories}

# ============== SUPPORT SETTINGS APIs ==============

class SupportSettings(BaseModel):
    whatsapp_number: Optional[str] = None
    facebook_link: Optional[str] = None
    telegram_link: Optional[str] = None

@api_router.get("/settings/support")
async def get_support_settings():
    """Get support contact settings"""
    settings = await db.settings.find_one({"type": "support"}, {"_id": 0})
    if not settings:
        return {
            "whatsapp_number": "",
            "facebook_link": "",
            "telegram_link": ""
        }
    return {
        "whatsapp_number": settings.get("whatsapp_number", ""),
        "facebook_link": settings.get("facebook_link", ""),
        "telegram_link": settings.get("telegram_link", "")
    }

@api_router.put("/admin/settings/support")
async def update_support_settings(settings: SupportSettings):
    """Update support contact settings (admin only)"""
    await db.settings.update_one(
        {"type": "support"},
        {"$set": {
            "type": "support",
            "whatsapp_number": settings.whatsapp_number,
            "facebook_link": settings.facebook_link,
            "telegram_link": settings.telegram_link,
            "updated_at": datetime.now(timezone.utc).isoformat()
        }},
        upsert=True
    )
    return {"success": True, "message": "Support settings updated"}

@api_router.get("/store/social-groups")
async def get_social_groups():
    """Get social group links for homepage (public endpoint)"""
    settings = await get_settings()
    social_groups = settings.get("social_groups", {})
    return {
        "facebook_group": social_groups.get("facebook_group", ""),
        "telegram_group": social_groups.get("telegram_group", "")
    }

# ============== FEATURED SELLER PRODUCTS APIs ==============

@api_router.put("/admin/seller-products/{product_id}/feature")
async def toggle_featured_seller_product(product_id: str, featured: bool = Form(...)):
    """Toggle featured status of a seller product"""
    product = await db.seller_products.find_one({"id": product_id})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    await db.seller_products.update_one(
        {"id": product_id},
        {"$set": {"is_featured": featured, "featured_at": datetime.now(timezone.utc).isoformat() if featured else None}}
    )
    return {"success": True, "message": f"Product {'featured' if featured else 'unfeatured'} successfully"}

@api_router.get("/store/featured-seller-products")
async def get_featured_seller_products():
    """Get featured seller products for homepage"""
    products = await db.seller_products.find(
        {"is_active": True, "approval_status": "approved", "is_featured": True},
        {"_id": 0}
    ).sort("featured_at", -1).to_list(12)
    
    # Get seller info for each product
    for product in products:
        seller = await db.sellers.find_one({"id": product.get("seller_id")}, {"_id": 0, "shop_name": 1, "shop_slug": 1, "shop_logo": 1})
        if seller:
            product["seller"] = seller
        
        # Get stock count
        stock_count = await db.seller_product_stock.count_documents({
            "product_id": product["id"],
            "is_sold": False
        })
        product["stock_count"] = stock_count
    
    return {"products": products}

# ============== MANUAL ORDER CONTACT INFO ==============

class ManualOrderContact(BaseModel):
    whatsapp_number: str
    facebook_id: Optional[str] = None

@api_router.post("/store/manual-order/{order_id}/contact")
async def update_manual_order_contact(order_id: str, contact: ManualOrderContact):
    """Update contact info for a manual order and notify admin"""
    # Find the order (could be in seller_orders or manual_orders)
    order = await db.seller_orders.find_one({"id": order_id})
    order_type = "seller"
    
    if not order:
        order = await db.manual_orders.find_one({"id": order_id})
        order_type = "manual"
    
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    
    # Update order with contact info
    update_data = {
        "buyer_whatsapp": contact.whatsapp_number,
        "buyer_facebook": contact.facebook_id,
        "contact_submitted_at": datetime.now(timezone.utc).isoformat()
    }
    
    if order_type == "seller":
        await db.seller_orders.update_one({"id": order_id}, {"$set": update_data})
    else:
        await db.manual_orders.update_one({"id": order_id}, {"$set": update_data})
    
    # Get seller info if this is a seller order
    seller_contact = ""
    if order_type == "seller" and order.get("seller_id"):
        seller = await db.sellers.find_one({"id": order.get("seller_id")})
        if seller:
            seller_contact = f"\n\n🏪 *Seller Contact:*\n"
            seller_contact += f"├─ Shop: {seller.get('shop_name')}\n"
            if seller.get('whatsapp_number'):
                seller_contact += f"├─ WhatsApp: {seller.get('whatsapp_number')}\n"
            if seller.get('telegram_username'):
                seller_contact += f"└─ Telegram: @{seller.get('telegram_username', '').replace('@', '')}"
    
    # Notify admin via Telegram
    try:
        admin_bot = get_bot()
        if admin_bot and ADMIN_TELEGRAM_ID:
            buyer_fb = f"\n├─ Facebook: {contact.facebook_id}" if contact.facebook_id else ""
            await admin_bot.send_message(
                chat_id=ADMIN_TELEGRAM_ID,
                text=f"📦 *Manual Order Contact Received*\n\n"
                     f"🛒 *Order:* #{order_id[:8]}\n"
                     f"📦 *Product:* {order.get('product_name', 'Unknown')}\n"
                     f"💰 *Amount:* ৳{order.get('total_price') or order.get('total_amount', 'N/A')}\n\n"
                     f"👤 *Buyer Contact:*\n"
                     f"├─ Name: {order.get('user_name', 'Customer')}\n"
                     f"├─ WhatsApp: {contact.whatsapp_number}{buyer_fb}\n"
                     f"└─ User ID: {order.get('user_id', 'Unknown')}"
                     f"{seller_contact}\n\n"
                     f"_Please contact both parties to complete the deal._",
                parse_mode="Markdown"
            )
    except Exception as e:
        logger.error(f"Failed to notify admin about manual order contact: {e}")
    
    return {"success": True, "message": "Contact info submitted. Admin will contact you soon."}

# Include router
app.include_router(api_router)

# Static files directory setup
uploads_dir = Path(__file__).parent / "uploads"
uploads_dir.mkdir(exist_ok=True)
(uploads_dir / "products").mkdir(exist_ok=True)
(uploads_dir / "sliders").mkdir(exist_ok=True)
(uploads_dir / "sellers").mkdir(exist_ok=True)
(uploads_dir / "seller_products").mkdir(exist_ok=True)

# Mount static files at /api/uploads to work with the proxy
app.mount("/api/uploads", StaticFiles(directory=str(uploads_dir)), name="uploads")

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

print("[BOOT] server.py fully loaded - app ready", file=sys.stderr, flush=True)

# Health check endpoint for Kubernetes
@app.get("/health")
async def health_check():
    """Health check endpoint for Kubernetes liveness/readiness probes"""
    return {"status": "healthy", "service": "freepik-bot-api"}

@app.get("/api/health")
async def api_health_check():
    """Health check endpoint under /api prefix"""
    return {"status": "healthy", "service": "freepik-bot-api"}

@app.get("/api/freepik/info/{resource_id}")
async def get_freepik_info(resource_id: str):
    """Get Freepik asset info by resource ID"""
    try:
        settings = await get_settings()
        api_key = settings.get('freepik_api_key', '')
        
        if not api_key:
            return {"error": "Freepik API not configured"}
        
        import aiohttp
        async with aiohttp.ClientSession() as session:
            headers = {"x-freepik-api-key": api_key}
            url = f"https://api.freepik.com/v1/resources/{resource_id}"
            
            async with session.get(url, headers=headers) as resp:
                if resp.status != 200:
                    return {"error": "Asset not found or API error"}
                
                data = await resp.json()
                resource = data.get('data', {})
                
                title = resource.get('name') or resource.get('title') or f"Asset {resource_id}"
                thumbnail = (
                    resource.get('image', {}).get('source', {}).get('url') or
                    resource.get('preview', {}).get('url') or
                    resource.get('thumbnail', {}).get('url')
                )
                
                # Ensure HTTPS
                if thumbnail and thumbnail.startswith('http://'):
                    thumbnail = thumbnail.replace('http://', 'https://')
                
                formats = list(resource.get('available_formats', {}).keys())
                is_premium = resource.get('premium', False)
                
                return {
                    "resourceId": resource_id,
                    "title": title,
                    "thumbnail": thumbnail,
                    "formats": [f.upper() for f in formats] if formats else ["JPG"],
                    "isPremium": is_premium
                }
    except Exception as e:
        logger.error(f"[API] Freepik info error: {e}")
        return {"error": str(e)}


@app.get("/api/shop/info")
async def get_shop_info():
    """Get shop name and logo for frontend"""
    try:
        settings = await get_settings()
        return {
            "name": settings.get('shop_name', 'Premium Store'),
            "logo": settings.get('shop_logo', ''),
            "tagline": settings.get('shop_tagline', 'Premium Digital Assets')
        }
    except Exception as e:
        return {"name": "Premium Store", "logo": "", "tagline": "Premium Digital Assets"}



from fastapi.responses import StreamingResponse
import io

@app.get("/api/freepik/price")
async def get_freepik_download_price():
    """Get the current download price"""
    try:
        settings = await get_settings()
        price = settings.get('freepik_download_price', 5.0)
        free_daily_limit = settings.get('freepik_free_daily_limit', 1)
        return {"price": price, "currency": "BDT", "free_daily_limit": free_daily_limit}
    except Exception as e:
        return {"price": 5.0, "currency": "BDT", "free_daily_limit": 1}


@app.get("/api/freepik/user-status/{user_id}")
async def get_user_download_status(user_id: str):
    """Check if user has free downloads available today"""
    try:
        # Get settings
        settings = await get_settings()
        free_enabled = settings.get('freepik_free_enabled', True)
        free_daily_limit = settings.get('freepik_free_daily_limit', 1) if free_enabled else 0
        download_price = settings.get('freepik_download_price', 5.0)
        
        # If free downloads disabled, return 0
        if not free_enabled:
            return {
                "free_remaining": 0,
                "has_free_download": False,
                "today_downloads": 0,
                "free_daily_limit": 0,
                "price_if_paid": download_price,
                "free_enabled": False
            }
        
        # Count today's downloads for this user
        today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
        today_downloads = await db.download_logs.count_documents({
            "user_id": str(user_id),
            "downloaded_at": {"$gte": today_start.isoformat()}
        })
        
        free_remaining = max(0, free_daily_limit - today_downloads)
        has_free_download = free_remaining > 0
        
        return {
            "free_remaining": free_remaining,
            "has_free_download": has_free_download,
            "today_downloads": today_downloads,
            "free_daily_limit": free_daily_limit,
            "price_if_paid": download_price,
            "free_enabled": True
        }
    except Exception as e:
        logger.error(f"[API] User status error: {e}")
        return {"free_remaining": 0, "has_free_download": False, "today_downloads": 0, "free_daily_limit": 1, "price_if_paid": 5.0, "free_enabled": True}


@app.get("/api/freepik/stats")
async def get_freepik_download_stats():
    """Get total and today's download stats"""
    try:
        # Total downloads
        total = await db.download_logs.count_documents({"source": "web"})
        
        # Today's downloads
        today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
        today = await db.download_logs.count_documents({
            "source": "web",
            "downloaded_at": {"$gte": today_start.isoformat()}
        })
        
        return {"total": total, "today": today}
    except Exception as e:
        logger.error(f"[API] Stats error: {e}")
        return {"total": 0, "today": 0}


@app.get("/api/freepik/history/{user_id}")
async def get_freepik_download_history(user_id: str):
    """Get user's download history"""
    try:
        history = await db.download_logs.find(
            {"user_id": str(user_id), "source": "web"},
            {"_id": 0}
        ).sort("downloaded_at", -1).limit(10).to_list(10)
        
        return {"history": history}
    except Exception as e:
        logger.error(f"[API] History error: {e}")
        return {"history": []}


@app.post("/api/freepik/download")
async def download_freepik_asset(request: dict):
    """Download Freepik asset via web API - FREE daily limit or pay per download"""
    try:
        resource_id = request.get('resourceId')
        url = request.get('url')
        selected_format = request.get('format', 'JPG')
        user_id = request.get('user_id')  # telegram_id or user id
        
        if not resource_id or not url:
            return {"error": "Missing resourceId or url"}
        
        # SECURITY: Require user authentication
        if not user_id:
            return {"error": "Authentication required. Please login."}
        
        # Find user - check BOTH collections (store_users for web, users for telegram)
        user = await db.store_users.find_one(
            {"$or": [{"id": str(user_id)}, {"email": str(user_id)}]},
            {"_id": 0}
        )
        
        # If not found in store_users, check telegram users collection
        if not user:
            user = await db.users.find_one(
                {"$or": [{"telegram_id": str(user_id)}, {"id": str(user_id)}]},
                {"_id": 0}
            )
        
        if not user:
            return {"error": "User not found. Please login first."}
        
        # Get settings
        settings = await get_settings()
        download_price = settings.get('freepik_download_price', 5.0)
        free_enabled = settings.get('freepik_free_enabled', True)
        free_daily_limit = settings.get('freepik_free_daily_limit', 1) if free_enabled else 0
        
        # Check if user has free downloads today (only if free is enabled)
        is_free_download = False
        if free_enabled and free_daily_limit > 0:
            today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
            today_downloads = await db.download_logs.count_documents({
                "user_id": str(user_id),
                "downloaded_at": {"$gte": today_start.isoformat()}
            })
            is_free_download = today_downloads < free_daily_limit
        
        actual_price = 0 if is_free_download else download_price
        
        # If not free, check balance
        if not is_free_download:
            user_balance = user.get('balance', 0)
            if user_balance < download_price:
                return {"error": f"Free limit reached. Need {download_price} BDT but have {user_balance:.2f} BDT"}
        
        # Get ALL cookies from stock for rotation (exclude unpaid/invalid accounts)
        stock_accounts = await db.stock.find(
            {
                'sold': {'$ne': True}, 
                'file_content': {'$exists': True},
                'status': {'$nin': ['payment_failed', 'unpaid', 'cancelled', 'suspended', 'inactive']}
            },
            {'_id': 0}
        ).to_list(100)
        
        if not stock_accounts:
            return {"error": "No valid cookies available in stock"}
        
        import base64
        all_cookies = []
        for stock in stock_accounts:
            if not stock.get('file_content'):
                continue
            cookie_content = base64.b64decode(stock['file_content']).decode('utf-8', errors='replace')
            
            # Parse cookies
            cookie_parts = []
            for line in cookie_content.split('\n'):
                line = line.strip()
                if line and not line.startswith('#') and '\t' in line:
                    parts = line.split('\t')
                    if len(parts) >= 7:
                        cookie_parts.append(f'{parts[5]}={parts[6]}')
            
            if cookie_parts:
                all_cookies.append({
                    'stock_id': stock.get('id'),
                    'email': stock.get('email', 'Unknown'),
                    'cookie_string': '; '.join(cookie_parts)
                })
        
        if not all_cookies:
            return {"error": "No valid cookies found in stock files"}
        
        logger.info(f"[WEB DL] Found {len(all_cookies)} valid cookie(s)")
        
        proxy = settings.get('download_proxy', '')
        api_key = settings.get('freepik_api_key', '')
        
        # Try all cookies until one works
        file_buffer = None
        filename = None
        download_error = None
        tried_count = 0
        
        if FREEPIK_DOWNLOADER_AVAILABLE:
            if api_key:
                freepik_downloader.set_api_key(api_key)
            if proxy:
                freepik_downloader.set_proxy(proxy)
            
            for cookie_data in all_cookies:
                tried_count += 1
                logger.info(f"[WEB DL] Trying cookie {tried_count}/{len(all_cookies)}: {cookie_data['email']}")
                
                freepik_downloader.set_cookies_from_string(cookie_data['cookie_string'])
                
                try:
                    result = await freepik_downloader.download_asset(resource_id, url, selected_format)
                    
                    if result and result.get('buffer'):
                        file_buffer = result['buffer']
                        filename = result.get('filename', f'freepik_{resource_id}.{selected_format.lower()}')
                        logger.info(f"[WEB DL] ✅ Download success with {cookie_data['email']}")
                        break
                    elif result and result.get('error'):
                        download_error = result.get('error')
                        logger.warning(f"[WEB DL] ❌ Cookie {cookie_data['email']} failed: {download_error}")
                        
                        # Handle invalid cookies - notify admin, forward account, then DELETE
                        if 'invalid' in download_error.lower() or 'expired' in download_error.lower() or 'login' in download_error.lower() or 'limit' in download_error.lower():
                            
                            # Get full stock details before deleting
                            stock_details = await db.stock.find_one({"id": cookie_data['stock_id']}, {"_id": 0})
                            
                            # DELETE the invalid account from stock
                            await db.stock.delete_one({"id": cookie_data['stock_id']})
                            logger.info(f"[WEB DL] 🗑️ Deleted invalid stock: {cookie_data['email']}")
                            
                            # Send notification + forward account to admin via bot
                            try:
                                admin_ids_str = os.environ.get('ADMIN_IDS', '') or os.environ.get('ADMIN_TELEGRAM_ID', '')
                                if admin_ids_str and telegram_app and telegram_app.bot:
                                    admin_ids = [int(x.strip()) for x in admin_ids_str.split(',') if x.strip()]
                                    
                                    # Alert message
                                    notification_msg = f"""🚨 *Invalid Account Removed!*

━━━━━━━━━━━━━━━━━━━━
📧 Account: `{cookie_data['email']}`
❌ Error: `{download_error[:200]}`
🌐 Source: Web Download
🗑️ Status: *AUTO-DELETED*
━━━━━━━━━━━━━━━━━━━━

_Account details forwarded below 👇_"""
                                    
                                    for admin_id in admin_ids:
                                        try:
                                            # Send alert
                                            await telegram_app.bot.send_message(
                                                chat_id=admin_id,
                                                text=notification_msg,
                                                parse_mode='Markdown'
                                            )
                                            
                                            # Forward the actual cookie content as a file
                                            if stock_details and stock_details.get('file_content'):
                                                cookie_content = base64.b64decode(stock_details['file_content']).decode('utf-8', errors='replace')
                                                
                                                # Send as document
                                                cookie_file = io.BytesIO(cookie_content.encode('utf-8'))
                                                cookie_file.name = f"INVALID_{cookie_data['email'].replace('@', '_at_')}.txt"
                                                
                                                await telegram_app.bot.send_document(
                                                    chat_id=admin_id,
                                                    document=cookie_file,
                                                    caption=f"🔐 Cookie backup for: {cookie_data['email']}\n⚠️ This account was invalid/expired"
                                                )
                                        except Exception as send_err:
                                            logger.error(f"[WEB DL] Failed to notify admin {admin_id}: {send_err}")
                            except Exception as notify_err:
                                logger.error(f"[WEB DL] Admin notification error: {notify_err}")
                except Exception as e:
                    download_error = str(e)
                    logger.warning(f"[WEB DL] ❌ Cookie {cookie_data['email']} exception: {e}")
            
            if file_buffer:
                # SUCCESS! File downloaded - now deduct balance
                if not is_free_download:
                    user_balance = user.get('balance', 0)
                    new_balance = user_balance - download_price
                    
                    # Update balance in the correct collection
                    # First try store_users (web users), then telegram users
                    store_result = await db.store_users.update_one(
                        {"$or": [{"id": str(user_id)}, {"email": str(user_id)}]},
                        {"$set": {"balance": new_balance}}
                    )
                    
                    # If no store user was updated, try telegram users
                    if store_result.modified_count == 0:
                        await db.users.update_one(
                            {"$or": [{"telegram_id": str(user_id)}, {"id": str(user_id)}]},
                            {"$set": {"balance": new_balance}}
                        )
                
                # Log the download with file storage
                download_id = generate_id()
                temp_file_path = f"/app/backend/temp_downloads/{download_id}_{filename}"
                
                # Save file to temp storage
                try:
                    with open(temp_file_path, 'wb') as f:
                        f.write(file_buffer)
                    logger.info(f"[WEB DL] Saved temp file: {temp_file_path}")
                except Exception as save_err:
                    logger.error(f"[WEB DL] Failed to save temp file: {save_err}")
                    temp_file_path = None
                
                await db.download_logs.insert_one({
                    "id": download_id,
                    "user_id": str(user_id),
                    "resource_id": resource_id,
                    "url": url,
                    "format": selected_format,
                    "filename": filename,
                    "temp_file_path": temp_file_path,
                    "file_expires_at": (datetime.now(timezone.utc) + timedelta(minutes=1)).isoformat(),
                    "price": actual_price,
                    "is_free": is_free_download,
                    "source": "web",
                    "downloaded_at": datetime.now(timezone.utc).isoformat()
                })
                
                price_msg = "FREE" if is_free_download else f"{download_price} BDT"
                logger.info(f"[WEB DL] User {user_id} downloaded {resource_id} ({price_msg})")
                
                # Send SUCCESS notification to admin via Telegram
                try:
                    admin_ids_str = os.environ.get('ADMIN_IDS', '') or os.environ.get('ADMIN_TELEGRAM_ID', '')
                    if admin_ids_str and telegram_app and telegram_app.bot:
                        admin_ids = [int(x.strip()) for x in admin_ids_str.split(',') if x.strip()]
                        
                        # Get user info
                        user_name = user.get('name', user.get('email', str(user_id)))
                        
                        success_msg = f"""✅ *Download Success!*

━━━━━━━━━━━━━━━━━━━━
👤 User: `{user_name}`
📁 File: `{filename}`
📦 Format: *{selected_format}*
💰 Price: *{price_msg}*
🌐 Source: Web
━━━━━━━━━━━━━━━━━━━━"""
                        
                        for admin_id in admin_ids:
                            try:
                                await telegram_app.bot.send_message(
                                    chat_id=admin_id,
                                    text=success_msg,
                                    parse_mode='Markdown'
                                )
                            except:
                                pass
                except Exception as notify_err:
                    logger.warning(f"[WEB DL] Admin success notification failed: {notify_err}")
                
                return StreamingResponse(
                    io.BytesIO(file_buffer),
                    media_type='application/octet-stream',
                    headers={
                        'Content-Disposition': f'attachment; filename="{filename}"'
                    }
                )
            else:
                # All cookies failed
                error_msg = f"Download failed after trying {tried_count} account(s). "
                if download_error:
                    error_msg += f"Last error: {download_error}"
                return {"error": error_msg}
        else:
            return {"error": "Downloader not available"}
            
    except Exception as e:
        logger.error(f"[API] Freepik download error: {e}")
        return {"error": str(e)}


@app.get("/api/freepik/redownload/{download_id}")
async def redownload_freepik_file(download_id: str, user_id: str = None):
    """Re-download a file from history (available for 1 minute after original download)"""
    try:
        if not user_id:
            return {"error": "Authentication required"}
        
        # Find the download log
        download_log = await db.download_logs.find_one(
            {"id": download_id, "user_id": str(user_id)},
            {"_id": 0}
        )
        
        if not download_log:
            return {"error": "Download not found or access denied"}
        
        # Check if file is still available (within 1 minute)
        expires_at = download_log.get('file_expires_at')
        if expires_at:
            expiry_time = datetime.fromisoformat(expires_at.replace('Z', '+00:00'))
            if datetime.now(timezone.utc) > expiry_time:
                return {"error": "File expired. Re-download is only available for 1 minute after download."}
        
        temp_file_path = download_log.get('temp_file_path')
        filename = download_log.get('filename', f"freepik_{download_log.get('resource_id')}.{download_log.get('format', 'jpg').lower()}")
        
        if not temp_file_path or not os.path.exists(temp_file_path):
            return {"error": "File no longer available. Re-download is only available for 1 minute."}
        
        # Read and return the file
        with open(temp_file_path, 'rb') as f:
            file_buffer = f.read()
        
        logger.info(f"[WEB DL] User {user_id} re-downloaded {filename}")
        
        return StreamingResponse(
            io.BytesIO(file_buffer),
            media_type='application/octet-stream',
            headers={
                'Content-Disposition': f'attachment; filename="{filename}"'
            }
        )
        
    except Exception as e:
        logger.error(f"[API] Redownload error: {e}")
        return {"error": str(e)}


async def cleanup_expired_downloads():
    """Background task to delete expired temp files (older than 1 minute)"""
    while True:
        try:
            await asyncio.sleep(30)  # Check every 30 seconds
            
            now = datetime.now(timezone.utc)
            temp_dir = "/app/backend/temp_downloads"
            
            # Find expired downloads in database
            expired_logs = await db.download_logs.find({
                "temp_file_path": {"$exists": True, "$ne": None},
                "file_expires_at": {"$lt": now.isoformat()}
            }).to_list(100)
            
            for log in expired_logs:
                temp_path = log.get('temp_file_path')
                if temp_path and os.path.exists(temp_path):
                    try:
                        os.remove(temp_path)
                        logger.info(f"[CLEANUP] Deleted expired file: {temp_path}")
                    except Exception as del_err:
                        logger.warning(f"[CLEANUP] Failed to delete {temp_path}: {del_err}")
                
                # Clear the file path in database
                await db.download_logs.update_one(
                    {"id": log.get('id')},
                    {"$set": {"temp_file_path": None}}
                )
            
            # Also check for orphan files in temp directory
            if os.path.exists(temp_dir):
                for filename in os.listdir(temp_dir):
                    file_path = os.path.join(temp_dir, filename)
                    if os.path.isfile(file_path):
                        file_age = now.timestamp() - os.path.getmtime(file_path)
                        if file_age > 90:  # 90 seconds = 1.5 minutes (extra buffer)
                            try:
                                os.remove(file_path)
                                logger.info(f"[CLEANUP] Deleted orphan file: {file_path}")
                            except:
                                pass
                                
        except Exception as e:
            logger.error(f"[CLEANUP] Error in cleanup task: {e}")
            await asyncio.sleep(60)  # Wait longer on error




@app.on_event("startup")
async def startup():
    global bot, TELEGRAM_BOT_TOKEN
    
    # Wrap entire startup in try/except so server always starts even if DB/bot fails
    try:
        # Initialize settings
        settings = await get_settings()
        # Ensure admin password is set to @OGM010b if still old default
        old_hash = hash_password("admin123")
        current_hash = settings.get('admin_password_hash', '')
        if current_hash == old_hash or not current_hash:
            new_hash = hash_password("@OGM010b")
            await db.settings.update_one(
                {"type": "global"},
                {"$set": {"admin_password_hash": new_hash}},
                upsert=True
            )
            logger.info("[STARTUP] Updated admin password to new default")
    except Exception as e:
        logger.error(f"[STARTUP] Failed to initialize settings: {e}")
    
    # USE .env token directly - it's the source of truth
    env_token = os.environ.get('TELEGRAM_BOT_TOKEN', '').strip()
    if env_token and len(env_token) > 20:
        TELEGRAM_BOT_TOKEN = env_token
        logger.info(f"[STARTUP] Using token from .env: {env_token[:15]}...{env_token[-5:]}")
    else:
        logger.error("[STARTUP] No valid TELEGRAM_BOT_TOKEN in environment!")
        return
    
    # Also update the database with the correct token from .env
    try:
        await db.settings.update_one(
            {"type": "global"},
            {"$set": {"bot_token": TELEGRAM_BOT_TOKEN}},
            upsert=True
        )
        logger.info("[STARTUP] Updated database with correct token from .env")
    except Exception as e:
        logger.warning(f"[STARTUP] Could not update token in database: {e}")
    
    # Initialize bot object with correct token
    try:
        bot = Bot(token=TELEGRAM_BOT_TOKEN)
        logger.info(f"[STARTUP] Bot initialized with token: {TELEGRAM_BOT_TOKEN[:15]}...{TELEGRAM_BOT_TOKEN[-5:]}")
    except Exception as e:
        logger.error(f"[STARTUP] Failed to initialize bot: {e}")
        return
    
    # Check if bot auto-start should be disabled (for preview/development environments)
    # In deployed environment, BOT_AUTO_START defaults to "true"
    # In preview environment, set BOT_AUTO_START=false to prevent conflicts
    bot_auto_start = os.environ.get('BOT_AUTO_START', 'true').lower().strip()
    if bot_auto_start in ('false', '0', 'no', 'disabled'):
        logger.info("[STARTUP] BOT_AUTO_START=false - Bot will NOT auto-start (preview mode)")
        logger.info("[STARTUP] Use /api/bot/start endpoint or Admin Panel to manually start the bot")
    else:
        logger.info("[STARTUP] BOT_AUTO_START=true - Attempting to start bot...")
        
        # Auto-start bot (don't crash if token is invalid)
        try:
            # First, delete any existing webhook to avoid conflicts with other instances
            try:
                await bot.delete_webhook(drop_pending_updates=True)
                logger.info("[STARTUP] Cleared webhook and pending updates")
            except Exception as wh_err:
                logger.warning(f"[STARTUP] Could not clear webhook: {wh_err}")
            
            await start_bot()
            logger.info("Telegram bot started successfully")
        except Exception as e:
            logger.error(f"Failed to start bot: {e}")
            logger.warning("Bot failed to start but API will continue running. Please check TELEGRAM_BOT_TOKEN.")
    
    # Start background cleanup task for expired download files
    asyncio.create_task(cleanup_expired_downloads())
    logger.info("[STARTUP] Started download cleanup background task (1 minute expiry)")

@app.on_event("shutdown")
async def shutdown():
    await stop_bot()
    client.close()
