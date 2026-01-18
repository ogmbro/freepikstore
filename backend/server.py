from fastapi import FastAPI, APIRouter, HTTPException, UploadFile, File, Form, Depends
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import re
import base64
import random
import hashlib
import secrets
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime, timezone
from contextlib import asynccontextmanager
import httpx

# Telegram Bot
from telegram import Bot, Update, InlineKeyboardButton, InlineKeyboardMarkup
from telegram.ext import Application, CommandHandler, CallbackQueryHandler, MessageHandler, filters

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Telegram Bot Token
TELEGRAM_BOT_TOKEN = os.environ.get('TELEGRAM_BOT_TOKEN', '8106008102:AAHVo8N6QcsT96s2_lcnG2UoZYpw2d6p5aQ')
ADMIN_TELEGRAM_ID = os.environ.get('ADMIN_TELEGRAM_ID', '@OGM010')
ADMIN_PASSWORD_HASH = None

# Initialize Telegram Bot
bot = Bot(token=TELEGRAM_BOT_TOKEN)
telegram_app = None

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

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
    created_at: str

class ProductCreate(BaseModel):
    name: str
    description: str
    price_per_100k_premium: float = 300.0
    price_per_100k_premium_plus: float = 350.0
    price_per_100k_pro: float = 350.0
    price_per_100k_team: float = 350.0
    price_essential_monthly: float = 499.0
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

# ============== HELPER FUNCTIONS ==============

def parse_filename(filename: str) -> dict:
    """Parse filename like [admin@umine.com] Credits[545783] Plan[Premium+].txt"""
    result = {"email": "", "credits": 0, "plan": ""}
    
    email_match = re.search(r'\[([^\]]+@[^\]]+)\]', filename)
    if email_match:
        result["email"] = email_match.group(1)
    
    credits_match = re.search(r'Credits\[(\d+)\]', filename)
    if credits_match:
        result["credits"] = int(credits_match.group(1))
    
    plan_match = re.search(r'Plan\[([^\]]+)\]', filename)
    if plan_match:
        result["plan"] = plan_match.group(1)
    
    return result

def calculate_price(credits: int, plan: str, pricing: dict) -> float:
    """Calculate price based on credits and plan"""
    plan_lower = plan.lower().replace("+", "_plus").replace(" ", "_")
    
    if "premium_plus" in plan_lower or "premium+" in plan.lower():
        rate = pricing.get("price_per_100k_premium_plus", 350)
    elif "premium" in plan_lower:
        rate = pricing.get("price_per_100k_premium", 300)
    elif "pro" in plan_lower:
        rate = pricing.get("price_per_100k_pro", 350)
    elif "team" in plan_lower:
        rate = pricing.get("price_per_100k_team", 350)
    else:
        rate = pricing.get("price_per_100k_premium", 300)
    
    return round((credits / 100000) * rate, 2)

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
            "payment_methods": [
                {"name": "BKash", "number": "01XXXXXXXXX", "active": True},
                {"name": "Nagad", "number": "01XXXXXXXXX", "active": True},
                {"name": "LTC", "address": "ltc1q...", "active": True},
                {"name": "TRX", "address": "T...", "active": True},
                {"name": "BEP20", "address": "0x...", "active": True},
                {"name": "Binance ID", "id": "123456789", "active": True}
            ],
            "admin_password_hash": hash_password("admin123")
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

async def start_command(update: Update, context):
    """Handle /start command"""
    user = update.effective_user
    telegram_id = str(user.id)
    
    existing_user = await db.users.find_one({"telegram_id": telegram_id})
    
    if not existing_user:
        keyboard = [
            [InlineKeyboardButton("🇧🇩 BDT (Bangladeshi Taka)", callback_data="currency_BDT")],
            [InlineKeyboardButton("🇺🇸 USD (US Dollar)", callback_data="currency_USD")]
        ]
        reply_markup = InlineKeyboardMarkup(keyboard)
        
        welcome_msg = f"""
🎉 *Welcome to Premium AI Store!*

Hello {user.first_name}! 

We offer premium AI tools cookies including:
• Freepik Premium
• ChatGPT
• Capcut
• Elevenlabs
• And more coming soon!

Please select your preferred currency to continue:
"""
        await update.message.reply_text(welcome_msg, reply_markup=reply_markup, parse_mode='Markdown')
    else:
        await show_main_menu(update, context)

async def show_main_menu(update, context, message=None):
    """Show main menu"""
    keyboard = [
        [InlineKeyboardButton("🛒 Buy Account", callback_data="menu_buy"),
         InlineKeyboardButton("💎 Custom AI Credit", callback_data="menu_custom_credit")],
        [InlineKeyboardButton("💰 Deposit", callback_data="menu_deposit"),
         InlineKeyboardButton("👤 Profile", callback_data="menu_profile")],
        [InlineKeyboardButton("📦 Stock Status", callback_data="menu_stock"),
         InlineKeyboardButton("🆘 Support", callback_data="menu_support")]
    ]
    reply_markup = InlineKeyboardMarkup(keyboard)
    
    menu_text = """
🏪 *Premium AI Store*

Welcome to your one-stop shop for premium AI tools!

Choose an option below:
"""
    
    if message:
        await message.edit_text(menu_text, reply_markup=reply_markup, parse_mode='Markdown')
    elif update.message:
        await update.message.reply_text(menu_text, reply_markup=reply_markup, parse_mode='Markdown')
    elif update.callback_query:
        await update.callback_query.message.edit_text(menu_text, reply_markup=reply_markup, parse_mode='Markdown')

async def handle_callback(update: Update, context):
    """Handle callback queries"""
    query = update.callback_query
    await query.answer()
    
    data = query.data
    user = update.effective_user
    telegram_id = str(user.id)
    
    if data.startswith("currency_"):
        currency = data.split("_")[1]
        await db.users.insert_one({
            "id": generate_id(),
            "telegram_id": telegram_id,
            "username": user.username,
            "balance": 0.0,
            "currency": currency,
            "total_purchases": 0,
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        await query.message.edit_text(f"✅ Currency set to {currency}!\n\nWelcome to our store!")
        await show_main_menu(update, context, query.message)
        
    elif data == "menu_buy":
        await show_buy_menu(query, telegram_id)
        
    elif data == "menu_custom_credit":
        await show_custom_credit_menu(query, telegram_id)
        
    elif data == "menu_deposit":
        await start_deposit_flow(query, telegram_id, context)
        
    elif data == "menu_profile":
        await show_profile(query, telegram_id)
        
    elif data == "menu_stock":
        await show_stock_status(query)
        
    elif data == "menu_support":
        await show_support_menu(query)
        
    elif data == "back_main":
        await show_main_menu(update, context, query.message)
        
    elif data.startswith("buy_"):
        await process_buy(query, telegram_id, data, context)
        
    elif data.startswith("support_"):
        await handle_support_option(query, telegram_id, data)
        
    elif data.startswith("deposit_method_"):
        await handle_deposit_method(query, telegram_id, data, context)
        
    elif data == "confirm_deposit":
        await confirm_deposit(query, telegram_id, context)
        
    elif data.startswith("admin_deposit_"):
        await handle_admin_deposit_action(query, data)
        
    elif data == "change_currency":
        await change_currency_menu(query)
        
    elif data.startswith("set_currency_"):
        await set_new_currency(query, telegram_id, data)

async def show_buy_menu(query, telegram_id):
    """Show available products to buy"""
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        await query.message.edit_text("Please /start first!")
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
    keyboard.append([InlineKeyboardButton("⬅️ Back", callback_data="back_main")])
    
    text = f"""
🛒 *Buy Account*

Your Balance: {user['balance']:.2f} {user['currency']}

*Available Products:*

Select a product to purchase a random account:

📋 *Terms for Resellers Account:*
Wholesale accounts have AI Credits (Min 18k - Max 20000k).
If account is invalid or damaged within 18 hours, we refund your balance.
"""
    
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def show_custom_credit_menu(query, telegram_id):
    """Show custom AI credit options from stock"""
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        await query.message.edit_text("Please /start first!")
        return
    
    # Get product pricing
    product = await db.products.find_one({"active": True}, {"_id": 0})
    if not product:
        product = {
            "price_per_100k_premium": 300,
            "price_per_100k_premium_plus": 350,
            "price_per_100k_pro": 350,
            "price_per_100k_team": 350,
            "price_essential_monthly": 499
        }
    
    # Get available stock grouped by plan
    stock_items = await db.stock.find({"sold": False}, {"_id": 0}).to_list(100)
    
    if not stock_items:
        keyboard = [[InlineKeyboardButton("⬅️ Back", callback_data="back_main")]]
        await query.message.edit_text("❌ No stock available at the moment.\n\nPlease check back later!", 
                                      reply_markup=InlineKeyboardMarkup(keyboard))
        return
    
    # Group by plan and calculate prices
    text = f"""
💎 *Custom AI Credit*

Your Balance: {user['balance']:.2f} {user['currency']}

*Available Accounts:*

"""
    keyboard = []
    
    for item in stock_items[:10]:  # Show max 10 items
        credits_k = item['credits'] // 1000
        price = calculate_price(item['credits'], item['plan'], product)
        
        # Convert price if user uses USD
        if user['currency'] == 'USD':
            settings = await get_settings()
            price = price / settings.get('exchange_rate', 120)
        
        text += f"• {item['plan']} {credits_k}k = {price:.2f} {user['currency']}\n"
        keyboard.append([InlineKeyboardButton(
            f"{item['plan']} {credits_k}k - {price:.2f} {user['currency']}",
            callback_data=f"buy_credit_{item['id']}"
        )])
    
    keyboard.append([InlineKeyboardButton("⬅️ Back", callback_data="back_main")])
    
    text += """
📋 *Terms for AI Credit:*
All accounts have maximum warranty of 24 hours.
Usually our accounts last up to 30 days.
If account gets damaged within 24 hours, we will replace it.
"""
    
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def process_buy(query, telegram_id, data, context):
    """Process purchase"""
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        return
    
    if "product_" in data:
        # Random account purchase
        stock_item = await db.stock.find_one({"sold": False}, {"_id": 0})
        if not stock_item:
            await query.message.edit_text("❌ No stock available!")
            return
            
        product = await db.products.find_one({"id": stock_item.get('product_id')}, {"_id": 0})
        if not product:
            product = {"price_per_100k_premium": 300, "price_per_100k_premium_plus": 350}
        
        price = calculate_price(stock_item['credits'], stock_item['plan'], product)
        
    elif "credit_" in data:
        # Specific credit purchase
        item_id = data.split("credit_")[1]
        stock_item = await db.stock.find_one({"id": item_id, "sold": False}, {"_id": 0})
        if not stock_item:
            await query.message.edit_text("❌ This account is no longer available!")
            return
            
        product = await db.products.find_one({"id": stock_item.get('product_id')}, {"_id": 0})
        if not product:
            product = {"price_per_100k_premium": 300, "price_per_100k_premium_plus": 350}
        
        price = calculate_price(stock_item['credits'], stock_item['plan'], product)
    else:
        return
    
    # Convert price for user's currency
    if user['currency'] == 'USD':
        settings = await get_settings()
        price = price / settings.get('exchange_rate', 120)
    
    if user['balance'] < price:
        keyboard = [
            [InlineKeyboardButton("💰 Deposit Now", callback_data="menu_deposit")],
            [InlineKeyboardButton("⬅️ Back", callback_data="back_main")]
        ]
        await query.message.edit_text(
            f"❌ Insufficient balance!\n\nPrice: {price:.2f} {user['currency']}\nYour Balance: {user['balance']:.2f} {user['currency']}",
            reply_markup=InlineKeyboardMarkup(keyboard)
        )
        return
    
    # Process purchase
    await db.users.update_one(
        {"telegram_id": telegram_id},
        {
            "$inc": {"balance": -price, "total_purchases": 1}
        }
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
        "product_name": "Freepik Premium",
        "plan": stock_item['plan'],
        "credits": stock_item['credits'],
        "price": price,
        "currency": user['currency'],
        "purchase_type": "random" if "product_" in data else "custom_credit",
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    
    # Send cookie file
    file_content = base64.b64decode(stock_item['file_content'])
    
    success_msg = f"""
✅ *Purchase Successful!*

📧 Account: {stock_item['email']}
💎 Credits: {stock_item['credits']:,}
📋 Plan: {stock_item['plan']}
💰 Price: {price:.2f} {user['currency']}

📋 *Terms for Download Cookies:*
All accounts have 30 days replacement warranty.
If your account gets damaged within 30 days after purchase, we will refund it.

Your cookie file is being sent...
"""
    
    await query.message.edit_text(success_msg, parse_mode='Markdown')
    
    # Send file
    import io
    file_buffer = io.BytesIO(file_content)
    file_buffer.name = stock_item['filename']
    await context.bot.send_document(
        chat_id=query.message.chat_id,
        document=file_buffer,
        caption=f"🍪 Your {stock_item['plan']} Cookie File\nCredits: {stock_item['credits']:,}"
    )

async def start_deposit_flow(query, telegram_id, context):
    """Start deposit flow"""
    context.user_data['deposit_step'] = 'amount'
    context.user_data['deposit_data'] = {}
    
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    
    text = f"""
💰 *Deposit Funds*

Your Current Balance: {user['balance']:.2f} {user['currency']}

Please enter the amount you want to deposit (in {user['currency']}):
"""
    keyboard = [[InlineKeyboardButton("⬅️ Cancel", callback_data="back_main")]]
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def handle_deposit_method(query, telegram_id, data, context):
    """Handle deposit method selection"""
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
    
    text = f"""
📋 *Deposit Invoice*

Amount: {amount:.2f} {user['currency']}
Payment Method: {payment_info['name']}

💳 *Send to:*
`{address}`

📝 *Instructions:*
1. Send the exact amount to the above address
2. After payment, send us the Transaction ID or Screenshot
3. Your balance will be updated within 2-3 minutes

⚠️ Please send your Transaction ID or Screenshot now:
"""
    
    context.user_data['deposit_step'] = 'proof'
    keyboard = [[InlineKeyboardButton("⬅️ Cancel", callback_data="back_main")]]
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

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
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.deposits.insert_one(deposit_record)
    
    # Notify admin
    admin_keyboard = [
        [
            InlineKeyboardButton("✅ Approve", callback_data=f"admin_deposit_approve_{deposit_id}"),
            InlineKeyboardButton("❌ Reject", callback_data=f"admin_deposit_reject_{deposit_id}")
        ]
    ]
    
    admin_msg = f"""
🔔 *New Deposit Request*

User: @{user.get('username', 'N/A')} ({telegram_id})
Amount: {deposit_data.get('amount', 0):.2f} {user['currency']}
Method: {deposit_data.get('method', 'N/A')}
Transaction ID: {deposit_data.get('transaction_id', 'Screenshot provided')}
"""
    
    try:
        # Send to admin (you can configure admin chat ID)
        admin_chat_id = os.environ.get('ADMIN_CHAT_ID')
        if admin_chat_id:
            await bot.send_message(
                chat_id=admin_chat_id,
                text=admin_msg,
                reply_markup=InlineKeyboardMarkup(admin_keyboard),
                parse_mode='Markdown'
            )
    except Exception as e:
        logger.error(f"Failed to notify admin: {e}")
    
    success_msg = f"""
✅ *Deposit Request Submitted!*

📋 *Details:*
Amount: {deposit_data.get('amount', 0):.2f} {user['currency']}
Method: {deposit_data.get('method', 'N/A')}
Status: ⏳ Pending

Your balance will be updated within 2-3 minutes after verification.
Thank you for your patience!
"""
    
    keyboard = [[InlineKeyboardButton("🏠 Main Menu", callback_data="back_main")]]
    await query.message.edit_text(success_msg, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')
    
    # Clear deposit data
    context.user_data.pop('deposit_step', None)
    context.user_data.pop('deposit_data', None)

async def handle_admin_deposit_action(query, data):
    """Handle admin deposit approval/rejection"""
    parts = data.split("_")
    action = parts[2]  # approve or reject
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
        
        try:
            await bot.send_message(
                chat_id=int(deposit['user_telegram_id']),
                text=f"✅ Your deposit of {deposit['amount']:.2f} {deposit['currency']} has been approved!\n\nYour balance has been updated.",
                parse_mode='Markdown'
            )
        except:
            pass
        
        await query.message.edit_text(
            query.message.text + "\n\n✅ *APPROVED*",
            parse_mode='Markdown'
        )
        
    elif action == "reject":
        await db.deposits.update_one(
            {"id": deposit_id},
            {"$set": {"status": "rejected", "processed_at": datetime.now(timezone.utc).isoformat()}}
        )
        
        try:
            await bot.send_message(
                chat_id=int(deposit['user_telegram_id']),
                text=f"❌ Your deposit request of {deposit['amount']:.2f} {deposit['currency']} has been rejected.\n\nPlease contact support if you believe this is an error.",
                parse_mode='Markdown'
            )
        except:
            pass
        
        await query.message.edit_text(
            query.message.text + "\n\n❌ *REJECTED*",
            parse_mode='Markdown'
        )

async def show_profile(query, telegram_id):
    """Show user profile"""
    user = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
    if not user:
        return
    
    purchases = await db.purchases.find({"user_telegram_id": telegram_id}, {"_id": 0}).to_list(100)
    
    text = f"""
👤 *Your Profile*

🆔 Telegram ID: `{telegram_id}`
👤 Username: @{user.get('username', 'N/A')}
💰 Balance: {user['balance']:.2f} {user['currency']}
💵 Currency: {user['currency']}
🛒 Total Purchases: {len(purchases)}

📅 Member Since: {user.get('created_at', 'N/A')[:10]}
"""
    
    keyboard = [
        [InlineKeyboardButton("💱 Change Currency", callback_data="change_currency")],
        [InlineKeyboardButton("📜 Purchase History", callback_data="purchase_history")],
        [InlineKeyboardButton("⬅️ Back", callback_data="back_main")]
    ]
    
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def change_currency_menu(query):
    """Show currency change options"""
    keyboard = [
        [InlineKeyboardButton("🇧🇩 BDT", callback_data="set_currency_BDT")],
        [InlineKeyboardButton("🇺🇸 USD", callback_data="set_currency_USD")],
        [InlineKeyboardButton("⬅️ Back", callback_data="menu_profile")]
    ]
    await query.message.edit_text("Select your preferred currency:", reply_markup=InlineKeyboardMarkup(keyboard))

async def set_new_currency(query, telegram_id, data):
    """Set new currency for user"""
    currency = data.split("_")[2]
    await db.users.update_one({"telegram_id": telegram_id}, {"$set": {"currency": currency}})
    await query.answer(f"Currency changed to {currency}!", show_alert=True)
    await show_profile(query, telegram_id)

async def show_stock_status(query):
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

Total Available: {stock_count} accounts

*By Plan:*
"""
    
    for pc in plan_counts:
        text += f"• {pc['_id']}: {pc['count']} accounts\n"
    
    if not plan_counts:
        text += "No stock available at the moment.\n"
    
    keyboard = [[InlineKeyboardButton("⬅️ Back", callback_data="back_main")]]
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def show_support_menu(query):
    """Show support options"""
    keyboard = [
        [InlineKeyboardButton("❌ Invalid Account", callback_data="support_invalid")],
        [InlineKeyboardButton("💎 No AI Credits", callback_data="support_no_credits")],
        [InlineKeyboardButton("📱 Max Device Reached", callback_data="support_max_device")],
        [InlineKeyboardButton("❓ Something Else", callback_data="support_other")],
        [InlineKeyboardButton("⬅️ Back", callback_data="back_main")]
    ]
    
    text = """
🆘 *Support Center*

Please select your issue type:

Our team will respond within 24 hours.
"""
    
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def handle_support_option(query, telegram_id, data):
    """Handle support option selection"""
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

Please describe your issue in detail.
Include any order IDs or account emails if applicable.

Send your message now:
"""
    
    keyboard = [[InlineKeyboardButton("⬅️ Cancel", callback_data="back_main")]]
    await query.message.edit_text(text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def handle_message(update: Update, context):
    """Handle text messages"""
    user = update.effective_user
    telegram_id = str(user.id)
    text = update.message.text
    
    # Check if in deposit flow
    deposit_step = context.user_data.get('deposit_step')
    
    if deposit_step == 'amount':
        try:
            amount = float(text)
            if amount <= 0:
                raise ValueError()
            
            context.user_data['deposit_data']['amount'] = amount
            
            # Show payment methods
            settings = await get_settings()
            keyboard = []
            for pm in settings.get('payment_methods', []):
                if pm.get('active', True):
                    keyboard.append([InlineKeyboardButton(
                        pm['name'],
                        callback_data=f"deposit_method_{pm['name'].lower().replace(' ', '_')}"
                    )])
            keyboard.append([InlineKeyboardButton("⬅️ Cancel", callback_data="back_main")])
            
            await update.message.reply_text(
                f"Amount: {amount:.2f}\n\nSelect payment method:",
                reply_markup=InlineKeyboardMarkup(keyboard)
            )
        except:
            await update.message.reply_text("Please enter a valid amount (numbers only):")
            
    elif deposit_step == 'proof':
        # Save transaction ID or indicate screenshot
        context.user_data['deposit_data']['transaction_id'] = text
        
        deposit_data = context.user_data.get('deposit_data', {})
        user_data = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
        
        confirm_text = f"""
📋 *Confirm Deposit Details*

Amount: {deposit_data.get('amount', 0):.2f} {user_data['currency']}
Method: {deposit_data.get('method', 'N/A')}
Transaction ID: {text}

Please confirm to submit your deposit request:
"""
        
        keyboard = [
            [InlineKeyboardButton("✅ Confirm", callback_data="confirm_deposit")],
            [InlineKeyboardButton("⬅️ Cancel", callback_data="back_main")]
        ]
        
        await update.message.reply_text(confirm_text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

async def handle_photo(update: Update, context):
    """Handle photo messages (screenshots)"""
    deposit_step = context.user_data.get('deposit_step')
    
    if deposit_step == 'proof':
        # Get the largest photo
        photo = update.message.photo[-1]
        file = await context.bot.get_file(photo.file_id)
        
        # Download and encode
        async with httpx.AsyncClient() as client:
            response = await client.get(file.file_path)
            photo_bytes = response.content
            photo_base64 = base64.b64encode(photo_bytes).decode()
        
        context.user_data['deposit_data']['screenshot'] = photo_base64
        context.user_data['deposit_data']['transaction_id'] = "Screenshot provided"
        
        deposit_data = context.user_data.get('deposit_data', {})
        telegram_id = str(update.effective_user.id)
        user_data = await db.users.find_one({"telegram_id": telegram_id}, {"_id": 0})
        
        confirm_text = f"""
📋 *Confirm Deposit Details*

Amount: {deposit_data.get('amount', 0):.2f} {user_data['currency']}
Method: {deposit_data.get('method', 'N/A')}
Proof: 📷 Screenshot attached

Please confirm to submit your deposit request:
"""
        
        keyboard = [
            [InlineKeyboardButton("✅ Confirm", callback_data="confirm_deposit")],
            [InlineKeyboardButton("⬅️ Cancel", callback_data="back_main")]
        ]
        
        await update.message.reply_text(confirm_text, reply_markup=InlineKeyboardMarkup(keyboard), parse_mode='Markdown')

# ============== API ROUTES ==============

app = FastAPI()
api_router = APIRouter(prefix="/api")
security = HTTPBasic()

async def verify_admin(credentials: HTTPBasicCredentials = Depends(security)):
    settings = await get_settings()
    stored_hash = settings.get('admin_password_hash', hash_password('admin123'))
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
    stored_hash = settings.get('admin_password_hash', hash_password('admin123'))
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
        "total_revenue_bdt": total_revenue_bdt,
        "total_revenue_usd": total_revenue_usd
    }

# Stock management
@api_router.get("/admin/stock")
async def get_stock():
    stock = await db.stock.find({}, {"_id": 0, "file_content": 0}).to_list(1000)
    return stock

@api_router.post("/admin/stock/upload")
async def upload_stock(
    files: List[UploadFile] = File(...),
    product_id: str = Form(default="freepik")
):
    uploaded = []
    for file in files:
        content = await file.read()
        filename = file.filename
        
        # Parse filename
        parsed = parse_filename(filename)
        
        stock_item = {
            "id": generate_id(),
            "product_id": product_id,
            "filename": filename,
            "email": parsed["email"],
            "credits": parsed["credits"],
            "plan": parsed["plan"],
            "file_content": base64.b64encode(content).decode(),
            "sold": False,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        
        await db.stock.insert_one(stock_item)
        uploaded.append({"filename": filename, "credits": parsed["credits"], "plan": parsed["plan"]})
    
    return {"success": True, "uploaded": len(uploaded), "items": uploaded}

@api_router.delete("/admin/stock/{stock_id}")
async def delete_stock(stock_id: str):
    result = await db.stock.delete_one({"id": stock_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Stock item not found")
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
            "download_warranty_days": 30,
            "ai_credit_warranty_hours": 24,
            "reseller_warranty_hours": 18,
            "active": True,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.products.insert_one(default_product)
        # Return the product without MongoDB ObjectId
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
            text=f"✅ Your deposit of {deposit['amount']:.2f} {deposit['currency']} has been approved!\n\nYour balance has been updated."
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

# Settings
@api_router.get("/admin/settings")
async def get_settings_api():
    settings = await get_settings()
    settings.pop('admin_password_hash', None)
    return settings

@api_router.put("/admin/settings")
async def update_settings(settings_update: SettingsUpdate):
    update_dict = {}
    
    if settings_update.exchange_rate is not None:
        update_dict["exchange_rate"] = settings_update.exchange_rate
    
    if settings_update.payment_methods is not None:
        update_dict["payment_methods"] = settings_update.payment_methods
    
    if settings_update.admin_password:
        update_dict["admin_password_hash"] = hash_password(settings_update.admin_password)
    
    if update_dict:
        await db.settings.update_one(
            {"type": "global"},
            {"$set": update_dict},
            upsert=True
        )
    
    return {"success": True}

# Purchases
@api_router.get("/admin/purchases")
async def get_purchases():
    purchases = await db.purchases.find({}, {"_id": 0}).to_list(1000)
    return purchases

# Bot status
@api_router.get("/bot/status")
async def get_bot_status():
    try:
        bot_info = await bot.get_me()
        return {
            "running": True,
            "username": bot_info.username,
            "name": bot_info.first_name
        }
    except Exception as e:
        return {"running": False, "error": str(e)}

# Start bot polling
@api_router.post("/bot/start")
async def start_bot():
    global telegram_app
    if telegram_app is None:
        telegram_app = Application.builder().token(TELEGRAM_BOT_TOKEN).build()
        
        # Add handlers
        telegram_app.add_handler(CommandHandler("start", start_command))
        telegram_app.add_handler(CallbackQueryHandler(handle_callback))
        telegram_app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, handle_message))
        telegram_app.add_handler(MessageHandler(filters.PHOTO, handle_photo))
        
        await telegram_app.initialize()
        await telegram_app.start()
        await telegram_app.updater.start_polling()
        
        return {"success": True, "message": "Bot started"}
    return {"success": True, "message": "Bot already running"}

@api_router.post("/bot/stop")
async def stop_bot():
    global telegram_app
    if telegram_app:
        await telegram_app.updater.stop()
        await telegram_app.stop()
        await telegram_app.shutdown()
        telegram_app = None
        return {"success": True, "message": "Bot stopped"}
    return {"success": True, "message": "Bot was not running"}

# Include router
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def startup():
    # Initialize settings
    await get_settings()
    # Auto-start bot
    try:
        await start_bot()
        logger.info("Telegram bot started successfully")
    except Exception as e:
        logger.error(f"Failed to start bot: {e}")

@app.on_event("shutdown")
async def shutdown():
    await stop_bot()
    client.close()
