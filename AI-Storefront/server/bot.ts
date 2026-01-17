import TelegramBot from "node-telegram-bot-api";
import { storage } from "./storage";
import type { TelegramUser, Product, Currency, Pricing } from "@shared/schema";

const token = process.env.TELEGRAM_BOT_TOKEN;

if (!token) {
  console.warn("TELEGRAM_BOT_TOKEN is not set - Telegram bot will not start");
} else {
  startBot(token);
}

function startBot(botToken: string) {
  const bot = new TelegramBot(botToken, { polling: true });

  const userStates = new Map<string, {
    state: string;
    data?: any;
  }>();

  function calculatePrice(credits: number, pricePer100k: number): number {
    return Math.ceil((credits / 100000) * pricePer100k);
  }

  function getProductPrice(product: Product, currency: "BDT" | "USD", pricePer100k: number): number {
    // Check for custom price first
    if (currency === "BDT" && product.customPriceBDT !== undefined && product.customPriceBDT !== null) {
      return product.customPriceBDT;
    }
    if (currency === "USD" && product.customPriceUSD !== undefined && product.customPriceUSD !== null) {
      return product.customPriceUSD;
    }
    // Fall back to calculated price
    return calculatePrice(product.credits, pricePer100k);
  }

  async function getApplicableDiscount(priceBDT: number): Promise<{ discountPercent: number; tierName: string } | null> {
    const settings = await storage.getSettings();
    const tiers = settings.discountTiers || [];
    
    const enabledTiers = tiers
      .filter(t => t.enabled && priceBDT >= t.minPriceBDT)
      .sort((a, b) => b.minPriceBDT - a.minPriceBDT);
    
    if (enabledTiers.length > 0) {
      const tier = enabledTiers[0];
      const tierIndex = tiers.findIndex(t => t.id === tier.id);
      return { discountPercent: tier.discountPercent, tierName: `Tier ${tierIndex + 1}` };
    }
    return null;
  }

  function applyDiscount(price: number, discountPercent: number): number {
    return Math.floor(price * (1 - discountPercent / 100));
  }

  function formatCredits(credits: number): string {
    if (credits >= 1000000) {
      return `${(credits / 1000000).toFixed(1)}M`;
    } else if (credits >= 1000) {
      return `${(credits / 1000).toFixed(0)}k`;
    }
    return credits.toString();
  }

  async function getOrCreateUser(telegramId: string): Promise<TelegramUser | null> {
    let user = await storage.getUserByTelegramId(telegramId);
    return user || null;
  }

  const mainKeyboard: TelegramBot.ReplyKeyboardMarkup = {
    keyboard: [
      [{ text: "\uD83D\uDED2 Products" }, { text: "\uD83C\uDF6A Download Cookies" }],
      [{ text: "\uD83D\uDCB3 Buy AI Credits" }, { text: "\uD83D\uDC64 Profile" }],
      [{ text: "\uD83D\uDCB0 Deposit" }, { text: "\uD83C\uDD98 Support" }],
      [{ text: "\uD83D\uDCE6 Reseller Panel" }],
    ],
    resize_keyboard: true,
    one_time_keyboard: false,
  };

  async function showMainMenu(chatId: number, user: TelegramUser) {
    const settings = await storage.getSettings();
    const currencySymbol = user.currency === "BDT" ? "Tk" : "$";
    const products = await storage.getAvailableProducts();

    let message = `\uD83C\uDFA8 *FREEPIK PREMIUM STORE* \uD83C\uDFA8\n`;
    message += `\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\n\n`;
    message += `\uD83D\uDC4B *Hey ${user.firstName}!* Welcome back!\n\n`;
    message += `\uD83D\uDCB0 *Balance:* ${currencySymbol}${user.balance.toFixed(2)}\n`;
    message += `\uD83D\uDCE6 *Stock:* ${products.length} Premium Accounts\n\n`;
    message += `\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n`;
    message += `\u2B50 *Freepik Premium Cookies*\n`;
    message += `\uD83D\uDCDD *Unlimited AI Credits*\n`;
    message += `\u26A1 *Instant Delivery*\n`;
    message += `\uD83D\uDD12 *100% Working Guaranteed*\n`;
    message += `\uD83D\uDEE1\uFE0F *Replacement Warranty*\n`;
    message += `\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n`;
    message += `\uD83D\uDC47 *Choose an option to get started:*`;

    await bot.sendMessage(chatId, message, {
      parse_mode: "Markdown",
      reply_markup: mainKeyboard,
    });
  }

  async function showTermsAndConditions(chatId: number) {
    const settings = await storage.getSettings();
    const terms = settings.termsAndConditions || "No terms and conditions have been set.";

    let message = `\uD83D\uDCDC *Terms & Conditions*\n`;
    message += `\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\n\n`;
    message += `${terms}\n\n`;
    message += `\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n`;
    message += `\u2705 _By using our service, you agree to these terms._`;

    await bot.sendMessage(chatId, message, {
      parse_mode: "Markdown",
      reply_markup: mainKeyboard,
    });
  }

  async function showProductsMenu(chatId: number, user: TelegramUser) {
    const products = await storage.getAvailableProducts();
    const pricing = await storage.getPricing();
    const settings = await storage.getSettings();
    const threshold = settings.downloadCookiesThreshold || 50000;

    const regularProducts = products.filter((p) => {
      const category = p.category || (p.credits < threshold ? "download_cookies" : "regular");
      return category === "regular";
    });
    
    if (regularProducts.length === 0) {
      await bot.sendMessage(chatId, "\u274C *No products available at the moment.*\n\nPlease check back later!", {
        parse_mode: "Markdown",
        reply_markup: mainKeyboard,
      });
      return;
    }

    const premiumProducts = regularProducts.filter((p) => p.planType === "Premium");
    const premiumPlusProducts = regularProducts.filter((p) => p.planType === "Premium+");
    const proTeamProducts = regularProducts.filter((p) => p.planType === "Pro Team");
    const essentialProducts = regularProducts.filter((p) => p.planType === "Essential");

    const premiumPricing = pricing.find((p) => p.planType === "Premium");
    const premiumPlusPricing = pricing.find((p) => p.planType === "Premium+");
    const proTeamPricing = pricing.find((p) => p.planType === "Pro Team");
    const essentialPricing = pricing.find((p) => p.planType === "Essential");

    const currencySymbol = user.currency === "BDT" ? "Tk" : "$";
    let message = `\uD83D\uDED2 *Available Products*\n`;
    message += `\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n`;

    if (premiumProducts.length > 0) {
      const price = user.currency === "BDT"
        ? `${currencySymbol}${premiumPricing?.pricePer100kBDT || 300}`
        : `${currencySymbol}${premiumPricing?.pricePer100kUSD || 2.73}`;
      message += `\u2B50 *Premium Accounts*\n`;
      message += `\u251C Stock: ${premiumProducts.length}\n`;
      message += `\u2514 Price: ${price}/100k\n\n`;
    }

    if (premiumPlusProducts.length > 0) {
      const price = user.currency === "BDT"
        ? `${currencySymbol}${premiumPlusPricing?.pricePer100kBDT || 350}`
        : `${currencySymbol}${premiumPlusPricing?.pricePer100kUSD || 3.18}`;
      message += `\u2B50 *Premium+ Accounts*\n`;
      message += `\u251C Stock: ${premiumPlusProducts.length}\n`;
      message += `\u2514 Price: ${price}/100k\n\n`;
    }

    if (proTeamProducts.length > 0) {
      const price = user.currency === "BDT"
        ? `${currencySymbol}${proTeamPricing?.pricePer100kBDT || 350}`
        : `${currencySymbol}${proTeamPricing?.pricePer100kUSD || 3.18}`;
      message += `\uD83D\uDC65 *Pro Team Accounts*\n`;
      message += `\u251C Stock: ${proTeamProducts.length}\n`;
      message += `\u2514 Price: ${price}/100k\n\n`;
    }

    if (essentialProducts.length > 0) {
      const price = user.currency === "BDT"
        ? `${currencySymbol}${essentialPricing?.pricePer100kBDT || 300}`
        : `${currencySymbol}${essentialPricing?.pricePer100kUSD || 2.73}`;
      message += `\uD83D\uDCE6 *Essential Accounts*\n`;
      message += `\u251C Stock: ${essentialProducts.length}\n`;
      message += `\u2514 Price: ${price}/100k\n\n`;
    }

    const inlineKeyboard: TelegramBot.InlineKeyboardButton[][] = [];

    if (premiumProducts.length > 0) {
      inlineKeyboard.push([{ text: `\u2B50 Buy Premium (${premiumProducts.length})`, callback_data: "buy_Premium" }]);
    }
    if (premiumPlusProducts.length > 0) {
      inlineKeyboard.push([{ text: `\u2B50 Buy Premium+ (${premiumPlusProducts.length})`, callback_data: "buy_Premium+" }]);
    }
    if (proTeamProducts.length > 0) {
      inlineKeyboard.push([{ text: `\uD83D\uDC65 Buy Pro Team (${proTeamProducts.length})`, callback_data: "buy_Pro Team" }]);
    }
    if (essentialProducts.length > 0) {
      inlineKeyboard.push([{ text: `\uD83D\uDCE6 Buy Essential (${essentialProducts.length})`, callback_data: "buy_Essential" }]);
    }
    
    await bot.sendMessage(chatId, message, {
      parse_mode: "Markdown",
      reply_markup: { inline_keyboard: inlineKeyboard },
    });
  }

  async function showDownloadCookiesMenu(chatId: number, user: TelegramUser) {
    const products = await storage.getAvailableProducts();
    const settings = await storage.getSettings();
    
    const threshold = settings.downloadCookiesThreshold || 50000;
    const downloadCookies = products.filter((p) => (p.category || (p.credits < threshold ? "download_cookies" : "regular")) === "download_cookies");
    
    if (downloadCookies.length === 0) {
      await bot.sendMessage(chatId, "*No Download Cookies available at the moment.*\n\nPlease check back later!", {
        parse_mode: "Markdown",
        reply_markup: mainKeyboard,
      });
      return;
    }

    const price = settings.downloadCookiesPrice || 599;
    const warranty = settings.downloadCookiesWarrantyDays || 30;

    let message = `\uD83C\uDF6A *Download Cookies*\n`;
    message += `\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n`;
    message += `\uD83D\uDCCA Accounts with < ${Math.round(threshold / 1000)}k credits\n`;
    message += `\uD83D\uDCE5 100 downloads limit per account\n\n`;
    message += `\uD83D\uDCB5 *Price:* ${price} TK (fixed)\n`;
    message += `\uD83D\uDEE1 *Warranty:* ${warranty} days replacement\n\n`;
    message += `\uD83D\uDCE6 *Stock:* ${downloadCookies.length} accounts\n\n`;
    message += `\u2B07\uFE0F Select an account:`;

    const inlineKeyboard: TelegramBot.InlineKeyboardButton[][] = [];

    for (const product of downloadCookies.slice(0, 10)) {
      inlineKeyboard.push([{
        text: `${product.planType} | ${formatCredits(product.credits)} Credits | ${price} TK`,
        callback_data: `download_${product.id}`,
      }]);
    }

    await bot.sendMessage(chatId, message, {
      parse_mode: "Markdown",
      reply_markup: { inline_keyboard: inlineKeyboard },
    });
  }

  const ITEMS_PER_PAGE = 8;

  async function showCustomCreditsMenu(chatId: number, user: TelegramUser, page: number = 0, messageId?: number) {
    const products = await storage.getAvailableProducts();
    const pricing = await storage.getPricing();
    const settings = await storage.getSettings();
    const currencySymbol = user.currency === "BDT" ? "Tk" : "$";
    const threshold = settings.downloadCookiesThreshold || 50000;

    const regularProducts = products.filter((p) => {
      const category = p.category || (p.credits < threshold ? "download_cookies" : "regular");
      return category === "regular";
    });

    if (regularProducts.length === 0) {
      await bot.sendMessage(chatId, "\u274C *No products available at the moment.*", {
        parse_mode: "Markdown",
        reply_markup: mainKeyboard,
      });
      return;
    }

    const totalPages = Math.ceil(regularProducts.length / ITEMS_PER_PAGE);
    const startIndex = page * ITEMS_PER_PAGE;
    const endIndex = Math.min(startIndex + ITEMS_PER_PAGE, regularProducts.length);
    const pageProducts = regularProducts.slice(startIndex, endIndex);

    let message = `🛒 *Buy AI Credits*\n`;
    message += `────────────────────\n\n`;
    message += `💰 *Your Balance:* ${currencySymbol}${user.balance.toFixed(2)}\n`;
    message += `📦 *Total Stock:* ${regularProducts.length} accounts\n`;
    message += `📄 *Page:* ${page + 1}/${totalPages}\n\n`;
    message += `📋 Select an account based on credits:`;

    const inlineKeyboard: TelegramBot.InlineKeyboardButton[][] = [];

    for (const product of pageProducts) {
      const effectivePlanType = product.planType === "Pro Team" ? "Premium+" : 
        product.planType === "Essential" ? "Premium" : product.planType;
      const pricingItem = pricing.find((p) => p.planType === effectivePlanType);
      const pricePer100k = user.currency === "BDT"
        ? pricingItem?.pricePer100kBDT || 300
        : pricingItem?.pricePer100kUSD || 2.73;
      const price = getProductPrice(product, user.currency, pricePer100k);

      const planIcon = product.planType === "Premium" || product.planType === "Premium+" ? "⭐" : 
        product.planType === "Pro Team" ? "👥" : "📦";

      inlineKeyboard.push([{
        text: `${planIcon} ${product.planType} | ${formatCredits(product.credits)} | ${currencySymbol}${price}`,
        callback_data: `custom_${product.id}`,
      }]);
    }

    // Add navigation buttons
    const navButtons: TelegramBot.InlineKeyboardButton[] = [];
    if (page > 0) {
      navButtons.push({ text: "⬅️ Back", callback_data: `credits_page_${page - 1}` });
    }
    if (page < totalPages - 1) {
      navButtons.push({ text: "Next ➡️", callback_data: `credits_page_${page + 1}` });
    }
    if (navButtons.length > 0) {
      inlineKeyboard.push(navButtons);
    }

    // Add back to menu button
    inlineKeyboard.push([{ text: "🏠 Back to Menu", callback_data: "back_to_menu" }]);

    if (messageId) {
      // Edit existing message for pagination
      await bot.editMessageText(message, {
        chat_id: chatId,
        message_id: messageId,
        parse_mode: "Markdown",
        reply_markup: { inline_keyboard: inlineKeyboard },
      });
    } else {
      // Send new message
      await bot.sendMessage(chatId, message, {
        parse_mode: "Markdown",
        reply_markup: { inline_keyboard: inlineKeyboard },
      });
    }
  }

  async function showProfile(chatId: number, user: TelegramUser) {
    const currencySymbol = user.currency === "BDT" ? "Tk" : "$";
    const settings = await storage.getSettings();
    const exchangeRate = settings.exchangeRate || 130;

    let message = `\uD83D\uDC64 *Your Profile*\n`;
    message += `\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n`;
    message += `\uD83D\uDC64 *Name:* ${user.firstName} ${user.lastName || ""}\n`;
    if (user.username) {
      message += `\uD83D\uDCE7 *Username:* @${user.username}\n`;
    }
    message += `\uD83C\uDD94 *ID:* \`${user.telegramId}\`\n\n`;
    message += `\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n`;
    message += `\uD83D\uDCB0 *Balance:* ${currencySymbol}${user.balance.toFixed(2)}\n`;
    message += `\uD83D\uDCB1 *Currency:* ${user.currency}\n`;
    message += `\uD83D\uDED2 *Total Purchases:* ${user.totalPurchases}\n`;
    message += `\uD83D\uDCC5 *Joined:* ${new Date(user.joinedAt).toLocaleDateString()}\n`;

    if (user.role !== "user") {
      message += `\n\uD83D\uDC51 *Role:* ${user.role}`;
    }
    if (user.isReseller) {
      message += `\n\u2705 *Reseller:* Active`;
    }

    message += `\n\n\uD83D\uDCA1 *Switch Currency* (Rate: 1 USD = ${exchangeRate} TK)\n`;
    message += `_Your balance will be converted automatically_`;

    const inlineKeyboard: TelegramBot.InlineKeyboardButton[][] = [
      [
        { text: user.currency === "BDT" ? "\u2705 BDT (Taka)" : "BDT (Taka)", callback_data: "currency_BDT" },
        { text: user.currency === "USD" ? "\u2705 USD (Dollar)" : "USD (Dollar)", callback_data: "currency_USD" },
      ],
    ];

    await bot.sendMessage(chatId, message, {
      parse_mode: "Markdown",
      reply_markup: { inline_keyboard: inlineKeyboard },
    });
  }

  async function showDepositMenu(chatId: number, user: TelegramUser) {
    const gateways = await storage.getActivePaymentGateways();

    if (gateways.length === 0) {
      await bot.sendMessage(chatId, "💰 *Deposits Unavailable*\n────────────────────\n\n❌ No payment methods are currently available.\n\nPlease contact support.", {
        parse_mode: "Markdown",
        reply_markup: mainKeyboard,
      });
      return;
    }

    const currencySymbol = user.currency === "BDT" ? "Tk" : "$";

    let message = `💰 *Deposit Funds*\n`;
    message += `────────────────────\n\n`;
    message += `💳 *Your Balance:* ${currencySymbol}${user.balance.toFixed(2)}\n\n`;
    message += `📝 *Enter the amount you want to deposit:*\n\n`;
    message += `_Type the amount below (e.g., 500 or 1000)_`;

    userStates.set(user.telegramId, {
      state: "awaiting_deposit_amount",
      data: {},
    });

    await bot.sendMessage(chatId, message, {
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: [[{ text: "❌ Cancel", callback_data: "cancel_deposit" }]],
      },
    });
  }

  async function showPaymentMethods(chatId: number, user: TelegramUser, amount: number) {
    const gateways = await storage.getActivePaymentGateways();
    const currencySymbol = user.currency === "BDT" ? "Tk" : "$";

    let message = `💰 *Select Payment Method*\n`;
    message += `────────────────────\n\n`;
    message += `💵 *Amount:* ${currencySymbol}${amount}\n\n`;
    message += `📋 Choose your preferred payment method:`;

    const inlineKeyboard: TelegramBot.InlineKeyboardButton[][] = [];

    for (const gateway of gateways) {
      inlineKeyboard.push([{
        text: `💳 ${gateway.name} (${gateway.type})`,
        callback_data: `select_gateway_${gateway.id}`,
      }]);
    }

    inlineKeyboard.push([{ text: "❌ Cancel", callback_data: "cancel_deposit" }]);

    await bot.sendMessage(chatId, message, {
      parse_mode: "Markdown",
      reply_markup: { inline_keyboard: inlineKeyboard },
    });
  }

  async function showPaymentInvoice(chatId: number, user: TelegramUser, gatewayId: string, amount: number) {
    const gateways = await storage.getPaymentGateways();
    const gateway = gateways.find((g) => g.id === gatewayId);

    if (!gateway) {
      await bot.sendMessage(chatId, "Payment method not found.", {
        reply_markup: mainKeyboard,
      });
      return;
    }

    const currencySymbol = user.currency === "BDT" ? "Tk" : "$";

    let message = `🧾 *Payment Invoice*\n`;
    message += `════════════════════\n\n`;
    message += `💵 *Amount:* ${currencySymbol}${amount}\n`;
    message += `💳 *Method:* ${gateway.name}\n\n`;
    message += `────────────────────\n`;
    message += `📍 *Send Payment To:*\n\n`;
    message += `\`${gateway.accountNumber}\`\n\n`;
    if (gateway.instructions) {
      message += `📝 *Instructions:*\n${gateway.instructions}\n\n`;
    }
    message += `────────────────────\n\n`;
    message += `✅ After sending the payment, please submit:\n`;
    message += `• *Transaction ID* (type it below)\n`;
    message += `• OR send a *Screenshot* of payment\n\n`;
    message += `⏰ _Your balance will be updated within 2-3 minutes after verification._`;

    userStates.set(user.telegramId, {
      state: "awaiting_payment_proof",
      data: { gatewayId, gatewayName: gateway.name, gatewayAccount: gateway.accountNumber, amount },
    });

    await bot.sendMessage(chatId, message, {
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: [[{ text: "❌ Cancel", callback_data: "cancel_deposit" }]],
      },
    });
  }

  async function showDepositConfirmation(chatId: number, user: TelegramUser, depositData: any) {
    const currencySymbol = user.currency === "BDT" ? "Tk" : "$";
    const { gatewayName, amount, proofType, transactionId, screenshotFileId } = depositData;

    let message = `📋 *Confirm Your Deposit*\n`;
    message += `════════════════════\n\n`;
    message += `💵 *Amount:* ${currencySymbol}${amount}\n`;
    message += `💳 *Payment Method:* ${gatewayName}\n`;
    message += `📝 *Proof Type:* ${proofType === "screenshot" ? "Screenshot" : "Transaction ID"}\n`;
    if (proofType === "transaction_id") {
      message += `🔖 *Transaction ID:* \`${transactionId}\`\n`;
    } else {
      message += `📸 *Screenshot:* Attached\n`;
    }
    message += `\n────────────────────\n\n`;
    message += `⚠️ *Please verify all details are correct before confirming.*\n\n`;
    message += `❓ *Submit this deposit request?*`;

    const inlineKeyboard: TelegramBot.InlineKeyboardButton[][] = [
      [
        { text: "✅ Confirm", callback_data: "confirm_deposit" },
        { text: "❌ Cancel", callback_data: "cancel_deposit" },
      ],
    ];

    await bot.sendMessage(chatId, message, {
      parse_mode: "Markdown",
      reply_markup: { inline_keyboard: inlineKeyboard },
    });
  }

  async function processDepositSubmission(chatId: number, user: TelegramUser) {
    const userState = userStates.get(user.telegramId);
    if (!userState || userState.state !== "awaiting_deposit_confirm") {
      return;
    }

    const { gatewayName, gatewayAccount, amount, proofType, transactionId, screenshotFileId } = userState.data;
    const currencySymbol = user.currency === "BDT" ? "Tk" : "$";

    // Create deposit
    const deposit = await storage.createDeposit({
      userId: user.id,
      amount: amount,
      currency: user.currency,
      paymentMethod: gatewayName || "Unknown",
      transactionId: transactionId || null,
      proofType: proofType,
      screenshotFileId: screenshotFileId || null,
    });

    userStates.delete(user.telegramId);

    // Send success message to user
    let successMessage = `✅ *Deposit Request Submitted!*\n`;
    successMessage += `════════════════════\n\n`;
    successMessage += `💵 *Amount:* ${currencySymbol}${amount}\n`;
    successMessage += `💳 *Method:* ${gatewayName}\n`;
    successMessage += `🔖 *Deposit ID:* \`${deposit.id}\`\n\n`;
    successMessage += `⏰ Your request is being reviewed.\n`;
    successMessage += `Your balance will be updated within 2-3 minutes after verification.\n\n`;
    successMessage += `_For any issues, please contact support._`;

    await bot.sendMessage(chatId, successMessage, {
      parse_mode: "Markdown",
      reply_markup: mainKeyboard,
    });

    // Send notification to admin
    await sendDepositNotificationToAdmin(deposit, user, gatewayName, screenshotFileId);
  }

  async function sendDepositNotificationToAdmin(deposit: any, user: TelegramUser, gatewayName: string, screenshotFileId?: string) {
    const settings = await storage.getSettings();
    const adminTelegramId = settings.adminTelegramId;
    
    if (!adminTelegramId) {
      console.log("Admin Telegram ID not configured, skipping notification");
      return;
    }

    const currencySymbol = deposit.currency === "BDT" ? "Tk" : "$";

    let message = `🔔 *New Deposit Request*\n`;
    message += `════════════════════\n\n`;
    message += `👤 *User:* ${user.firstName} ${user.lastName || ""}\n`;
    if (user.username) {
      message += `📱 *Username:* @${user.username}\n`;
    }
    message += `🆔 *User ID:* \`${user.telegramId}\`\n\n`;
    message += `────────────────────\n`;
    message += `💵 *Amount:* ${currencySymbol}${deposit.amount}\n`;
    message += `💳 *Method:* ${gatewayName}\n`;
    message += `📝 *Proof:* ${deposit.proofType === "screenshot" ? "Screenshot" : "Transaction ID"}\n`;
    if (deposit.transactionId) {
      message += `🔖 *TxID:* \`${deposit.transactionId}\`\n`;
    }
    message += `🕐 *Time:* ${new Date(deposit.createdAt).toLocaleString()}\n`;
    message += `🔑 *Deposit ID:* \`${deposit.id}\`\n\n`;
    message += `────────────────────\n\n`;
    message += `⚡ *Action Required*`;

    const inlineKeyboard: TelegramBot.InlineKeyboardButton[][] = [
      [
        { text: "✅ Approve", callback_data: `admin_approve_${deposit.id}` },
        { text: "❌ Reject", callback_data: `admin_reject_${deposit.id}` },
      ],
    ];

    try {
      // Send screenshot if available
      if (screenshotFileId) {
        await bot.sendPhoto(adminTelegramId, screenshotFileId, {
          caption: `📸 Payment Screenshot for Deposit #${deposit.id}`,
        });
      }

      await bot.sendMessage(adminTelegramId, message, {
        parse_mode: "Markdown",
        reply_markup: { inline_keyboard: inlineKeyboard },
      });
    } catch (error) {
      console.error("Error sending admin notification:", error);
    }
  }

  async function handleAdminDepositAction(chatId: number, messageId: number, depositId: string, action: "approve" | "reject", adminTelegramId: string) {
    try {
      const deposits = await storage.getDeposits();
      const deposit = deposits.find((d) => d.id === depositId);

      if (!deposit) {
        await bot.sendMessage(chatId, "❌ Deposit not found.");
        return;
      }

      if (deposit.status !== "pending") {
        await bot.sendMessage(chatId, `⚠️ This deposit has already been ${deposit.status}.`);
        return;
      }

      const users = await storage.getUsers();
      const user = users.find((u) => u.id === deposit.userId);

      if (!user) {
        await bot.sendMessage(chatId, "❌ User not found.");
        return;
      }

      const currencySymbol = deposit.currency === "BDT" ? "Tk" : "$";

      if (action === "approve") {
        // Update deposit status
        await storage.approveDeposit(depositId, adminTelegramId);

        // Update user balance
        const newBalance = user.balance + deposit.amount;
        await storage.updateUserBalance(user.id, newBalance);

        // Edit admin message
        await bot.editMessageText(
          `✅ *Deposit Approved*\n\n` +
          `💵 Amount: ${currencySymbol}${deposit.amount}\n` +
          `👤 User: ${user.firstName}\n` +
          `🔑 ID: \`${depositId}\`\n\n` +
          `_Processed by you_`,
          {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: "Markdown",
          }
        );

        // Notify user
        try {
          await bot.sendMessage(user.telegramId,
            `✅ *Deposit Approved!*\n\n` +
            `💵 *Amount:* ${currencySymbol}${deposit.amount}\n` +
            `💰 *New Balance:* ${currencySymbol}${newBalance.toFixed(2)}\n\n` +
            `Thank you for your deposit!`,
            { parse_mode: "Markdown" }
          );
        } catch (e) {
          console.error("Error notifying user:", e);
        }
      } else {
        // Reject deposit
        await storage.rejectDeposit(depositId, adminTelegramId);

        // Edit admin message
        await bot.editMessageText(
          `❌ *Deposit Rejected*\n\n` +
          `💵 Amount: ${currencySymbol}${deposit.amount}\n` +
          `👤 User: ${user.firstName}\n` +
          `🔑 ID: \`${depositId}\`\n\n` +
          `_Processed by you_`,
          {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: "Markdown",
          }
        );

        // Notify user
        try {
          await bot.sendMessage(user.telegramId,
            `❌ *Deposit Rejected*\n\n` +
            `💵 *Amount:* ${currencySymbol}${deposit.amount}\n\n` +
            `Your deposit request was rejected. Please contact support if you believe this is an error.`,
            { parse_mode: "Markdown" }
          );
        } catch (e) {
          console.error("Error notifying user:", e);
        }
      }
    } catch (error) {
      console.error("Error handling admin deposit action:", error);
      await bot.sendMessage(chatId, "❌ An error occurred while processing the deposit.");
    }
  }

  async function showSupportMenu(chatId: number, user: TelegramUser) {
    const settings = await storage.getSettings();
    const platforms = settings.supportPlatforms || {
      telegram: { enabled: false, username: "" },
      whatsapp: { enabled: false, number: "" },
      facebook: { enabled: false, link: "" },
    };

    let message = `\uD83C\uDD98 *Support*\n`;
    message += `\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n`;
    message += `${settings.supportMessage}\n\n`;
    message += `\uD83D\uDCAC *Contact us through:*`;

    const inlineKeyboard: TelegramBot.InlineKeyboardButton[][] = [
      [{ text: "\uD83D\uDCE8 Telegram", callback_data: "support_platform_telegram" }],
      [{ text: "\uD83D\uDCF1 WhatsApp", callback_data: "support_platform_whatsapp" }],
      [{ text: "\uD83D\uDCD8 Facebook", callback_data: "support_platform_facebook" }],
    ];

    await bot.sendMessage(chatId, message, {
      parse_mode: "Markdown",
      reply_markup: { inline_keyboard: inlineKeyboard },
    });
  }

  async function handleSupportPlatform(chatId: number, platform: string) {
    const settings = await storage.getSettings();
    const platforms = settings.supportPlatforms || {
      telegram: { enabled: false, username: "" },
      whatsapp: { enabled: false, number: "" },
      facebook: { enabled: false, link: "" },
    };

    const enabledPlatforms: string[] = [];
    if (platforms.telegram.enabled) enabledPlatforms.push("Telegram");
    if (platforms.whatsapp.enabled) enabledPlatforms.push("WhatsApp");
    if (platforms.facebook.enabled) enabledPlatforms.push("Facebook");

    if (platform === "telegram") {
      if (platforms.telegram.enabled && platforms.telegram.username) {
        const username = platforms.telegram.username.replace("@", "");
        await bot.sendMessage(chatId, 
          `\uD83D\uDCE8 *Telegram Support*\n\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n` +
          `Click the button below to contact us on Telegram:`,
          {
            parse_mode: "Markdown",
            reply_markup: {
              inline_keyboard: [
                [{ text: "\uD83D\uDCE8 Open Telegram Chat", url: `https://t.me/${username}` }],
                [{ text: "\u2B05\uFE0F Back", callback_data: "back_to_support" }],
              ],
            },
          }
        );
      } else {
        const alternatives = enabledPlatforms.filter(p => p !== "Telegram").join(" or ");
        await bot.sendMessage(chatId,
          `\u26A0\uFE0F *Support Unavailable*\n\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n` +
          `Dear user, Telegram support is currently not available.\n\n` +
          (alternatives ? `Please contact us through ${alternatives}.` : `No support channels are currently available. Please try again later.`),
          {
            parse_mode: "Markdown",
            reply_markup: {
              inline_keyboard: [[{ text: "\u2B05\uFE0F Back", callback_data: "back_to_support" }]],
            },
          }
        );
      }
    } else if (platform === "whatsapp") {
      if (platforms.whatsapp.enabled && platforms.whatsapp.number) {
        const number = platforms.whatsapp.number.replace(/[^0-9]/g, "");
        await bot.sendMessage(chatId,
          `\uD83D\uDCF1 *WhatsApp Support*\n\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n` +
          `Click the button below to contact us on WhatsApp:`,
          {
            parse_mode: "Markdown",
            reply_markup: {
              inline_keyboard: [
                [{ text: "\uD83D\uDCF1 Open WhatsApp Chat", url: `https://wa.me/${number}` }],
                [{ text: "\u2B05\uFE0F Back", callback_data: "back_to_support" }],
              ],
            },
          }
        );
      } else {
        const alternatives = enabledPlatforms.filter(p => p !== "WhatsApp").join(" or ");
        await bot.sendMessage(chatId,
          `\u26A0\uFE0F *Support Unavailable*\n\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n` +
          `Dear user, WhatsApp support is currently not available.\n\n` +
          (alternatives ? `Please contact us through ${alternatives}.` : `No support channels are currently available. Please try again later.`),
          {
            parse_mode: "Markdown",
            reply_markup: {
              inline_keyboard: [[{ text: "\u2B05\uFE0F Back", callback_data: "back_to_support" }]],
            },
          }
        );
      }
    } else if (platform === "facebook") {
      if (platforms.facebook.enabled && platforms.facebook.link) {
        await bot.sendMessage(chatId,
          `\uD83D\uDCD8 *Facebook Support*\n\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n` +
          `Click the button below to contact us on Facebook:`,
          {
            parse_mode: "Markdown",
            reply_markup: {
              inline_keyboard: [
                [{ text: "\uD83D\uDCD8 Open Facebook Page", url: platforms.facebook.link }],
                [{ text: "\u2B05\uFE0F Back", callback_data: "back_to_support" }],
              ],
            },
          }
        );
      } else {
        const alternatives = enabledPlatforms.filter(p => p !== "Facebook").join(" or ");
        await bot.sendMessage(chatId,
          `\u26A0\uFE0F *Support Unavailable*\n\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n` +
          `Dear user, Facebook support is currently not available.\n\n` +
          (alternatives ? `Please contact us through ${alternatives}.` : `No support channels are currently available. Please try again later.`),
          {
            parse_mode: "Markdown",
            reply_markup: {
              inline_keyboard: [[{ text: "\u2B05\uFE0F Back", callback_data: "back_to_support" }]],
            },
          }
        );
      }
    }
  }

  async function showResellerPanel(chatId: number, user: TelegramUser) {
    if (!user.isReseller) {
      await bot.sendMessage(chatId, "\uD83D\uDCE6 *Reseller Panel*\n\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n\u274C You are not an approved reseller.\n\nContact admin to become a reseller and get wholesale pricing.", {
        parse_mode: "Markdown",
        reply_markup: mainKeyboard,
      });
      return;
    }

    const products = await storage.getAvailableProducts();
    const settings = await storage.getSettings();
    const pricePerAccount = settings.resellerPricePerAccount;
    const exchangeRate = settings.exchangeRate || 130;

    const regularProducts = products.filter((p) => (p.category || "regular") === "regular");

    if (regularProducts.length === 0) {
      await bot.sendMessage(chatId, "\uD83D\uDCE6 *Reseller Panel*\n\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n\u274C No accounts in stock.\n\nPlease check back later!", {
        parse_mode: "Markdown",
        reply_markup: mainKeyboard,
      });
      return;
    }

    const balanceBDT = user.currency === "BDT" ? user.balance : Math.round(user.balance * exchangeRate * 100) / 100;
    const currencySymbol = user.currency === "BDT" ? "Tk" : "$";
    const pricePerAccountUSD = Math.round((pricePerAccount / exchangeRate) * 100) / 100;

    let message = `\uD83D\uDCE6 *Reseller Panel*\n`;
    message += `\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n`;
    message += `\uD83D\uDCCA *Stock Available:* ${regularProducts.length} accounts\n`;
    if (user.currency === "USD") {
      message += `\uD83D\uDCB5 *Price:* $${pricePerAccountUSD.toFixed(2)} per account\n`;
      message += `\uD83D\uDCB0 *Your Balance:* $${user.balance.toFixed(2)}\n`;
    } else {
      message += `\uD83D\uDCB5 *Price:* ${pricePerAccount} TK per account\n`;
      message += `\uD83D\uDCB0 *Your Balance:* Tk${user.balance.toFixed(2)}\n`;
    }
    message += `\n\u2B07\uFE0F Select quantity to purchase:`;

    const quantities = [1, 2, 3, 5, 10];
    const inlineKeyboard: TelegramBot.InlineKeyboardButton[][] = [];

    for (const qty of quantities) {
      if (qty <= regularProducts.length) {
        const totalPriceBDT = qty * pricePerAccount;
        const totalPriceUSD = Math.round((totalPriceBDT / exchangeRate) * 100) / 100;
        const displayPrice = user.currency === "USD" ? `$${totalPriceUSD.toFixed(2)}` : `${totalPriceBDT} TK`;
        inlineKeyboard.push([{
          text: `\uD83D\uDCE6 ${qty} Account${qty > 1 ? "s" : ""} - ${displayPrice}`,
          callback_data: `reseller_buy_${qty}`,
        }]);
      }
    }

    await bot.sendMessage(chatId, message, {
      parse_mode: "Markdown",
      reply_markup: { inline_keyboard: inlineKeyboard },
    });
  }

  async function processResellerBuy(chatId: number, user: TelegramUser, quantity: number) {
    try {
      if (!user.isReseller) {
        await bot.sendMessage(chatId, "\u274C You are not an approved reseller.", {
          reply_markup: mainKeyboard,
        });
        return;
      }

      const products = await storage.getAvailableProducts();
      const settings = await storage.getSettings();
      const pricePerAccount = settings.resellerPricePerAccount;
      const totalPrice = quantity * pricePerAccount;
      const exchangeRate = settings.exchangeRate || 130;

      const regularProducts = products.filter((p) => (p.category || "regular") === "regular");

      if (regularProducts.length < quantity) {
        await bot.sendMessage(chatId, `\u274C *Insufficient Stock*\n\nRequested: ${quantity} accounts\nAvailable: ${regularProducts.length} accounts`, {
          parse_mode: "Markdown",
          reply_markup: mainKeyboard,
        });
        return;
      }

      const balanceBDT = user.currency === "BDT" ? user.balance : Math.round(user.balance * exchangeRate * 100) / 100;
      const currencySymbol = user.currency === "BDT" ? "Tk" : "$";

      if (balanceBDT < totalPrice) {
        let balanceMsg = `${currencySymbol}${user.balance.toFixed(2)}`;
        if (user.currency === "USD") {
          balanceMsg += ` (\u2248 ${balanceBDT.toFixed(2)} TK)`;
        }
        await bot.sendMessage(chatId, `\u274C *Insufficient Balance*\n\nRequired: ${totalPrice} TK\nYour Balance: ${balanceMsg}\n\nPlease deposit funds first.`, {
          parse_mode: "Markdown",
          reply_markup: mainKeyboard,
        });
        return;
      }

      // Select random products
      const shuffled = [...regularProducts].sort(() => Math.random() - 0.5);
      const selectedProducts = shuffled.slice(0, quantity);

      // Calculate deduction in user's currency
      const deductionInUserCurrency = user.currency === "BDT" 
        ? totalPrice 
        : Math.round((totalPrice / exchangeRate) * 100) / 100;
      const newBalance = Math.round((user.balance - deductionInUserCurrency) * 100) / 100;

      // Update user balance and purchases first
      await storage.updateUser(user.id, {
        balance: newBalance,
        totalPurchases: user.totalPurchases + quantity,
      });

      // Send summary message first
      let message = `\u2705 *Reseller Purchase Successful!*\n`;
      message += `\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n`;
      message += `\uD83D\uDCE6 *Quantity:* ${quantity} account${quantity > 1 ? "s" : ""}\n`;
      message += `\uD83D\uDCB5 *Total Price:* ${totalPrice} TK\n`;
      message += `\uD83D\uDCB0 *Remaining Balance:* ${currencySymbol}${newBalance.toFixed(2)}`;

      await bot.sendMessage(chatId, message, {
        parse_mode: "Markdown",
      });

      // Process and send each account as a separate txt file
      for (let i = 0; i < selectedProducts.length; i++) {
        const product = selectedProducts[i];
        
        await storage.updateProduct(product.id, {
          status: "sold",
          soldTo: user.id,
          soldAt: new Date().toISOString(),
        });

        await storage.createOrder({
          userId: user.id,
          productId: product.id,
          productType: product.planType,
          amount: pricePerAccount,
          currency: "BDT",
        });

        // Send cookie file
        const fileBuffer = Buffer.from(product.fileContent, "utf-8");
        await bot.sendDocument(chatId, fileBuffer, {}, {
          filename: product.fileName || `account_${i + 1}.txt`,
          contentType: "text/plain",
        });
      }

      await bot.sendMessage(chatId, 
        `\u2705 *Order Complete!*\n\n` +
        `Dear ${user.firstName}, all ${quantity} accounts have been delivered successfully.\n\n` +
        `If you face any issues, please contact our support team through the Support button below.`,
        {
          parse_mode: "Markdown",
          reply_markup: mainKeyboard,
        }
      );
    } catch (error) {
      console.error("Error in processResellerBuy:", error);
      await bot.sendMessage(chatId, "\u274C An error occurred during purchase. Please try again.", {
        reply_markup: mainKeyboard,
      });
    }
  }

  async function showBuyConfirmation(chatId: number, user: TelegramUser, planType: "Premium" | "Premium+" | "Pro Team" | "Essential") {
    try {
      const products = await storage.getAvailableProducts();
      const availableProducts = products.filter((p) => p.planType === planType && (p.category || "regular") === "regular");
      const currencySymbol = user.currency === "BDT" ? "Tk" : "$";

      if (availableProducts.length === 0) {
        await bot.sendMessage(chatId, `No ${planType} accounts available.`, {
          reply_markup: mainKeyboard,
        });
        return;
      }

      const pricing = await storage.getPricing();
      const settings = await storage.getSettings();
      const exchangeRate = settings.exchangeRate || 110;
      const pricingItem = pricing.find((p) => p.planType === planType);
      const pricePer100k = user.currency === "BDT"
        ? pricingItem?.pricePer100kBDT || 300
        : pricingItem?.pricePer100kUSD || 2.73;

      // Get a sample product to show estimated price
      const sampleProduct = availableProducts[0];
      const basePrice = getProductPrice(sampleProduct, user.currency, pricePer100k);
      
      // Calculate discount - always check against BDT price
      const priceBDTForDiscount = user.currency === "BDT" 
        ? basePrice 
        : basePrice * exchangeRate;
      const discount = await getApplicableDiscount(priceBDTForDiscount);
      const finalPrice = discount ? applyDiscount(basePrice, discount.discountPercent) : basePrice;

      let message = `🛒 <b>Confirm Purchase</b>\n`;
      message += `────────────────────\n\n`;
      message += `📦 <b>Plan:</b> ${planType}\n`;
      message += `📊 <b>Available:</b> ${availableProducts.length} accounts\n`;
      if (discount) {
        message += `💰 <b>Original Price:</b> <s>${currencySymbol}${basePrice}</s>\n`;
        message += `🎁 <b>Discount:</b> ${discount.discountPercent}% OFF\n`;
        message += `✨ <b>Final Price:</b> ${currencySymbol}${finalPrice}\n`;
      } else {
        message += `💵 <b>Price:</b> ${currencySymbol}${basePrice}\n`;
      }
      message += `💳 <b>Your Balance:</b> ${currencySymbol}${user.balance.toFixed(2)}\n\n`;
      message += `🎲 A random account will be selected for you.\n\n`;
      message += `────────────────────\n`;
      message += `📜 <b>Terms & Conditions</b>\n`;
      message += `• All accounts come with 24-hour warranty\n`;
      message += `• Accounts typically last up to 30 days\n`;
      message += `• Replacement provided if account is damaged within 24 hours\n`;
      message += `────────────────────\n\n`;
      message += `❓ <b>Do you want to proceed?</b>`;

      const confirmKeyboard: TelegramBot.InlineKeyboardButton[][] = [
        [
          { text: "\u2705 Confirm Purchase", callback_data: `buy_confirm_${planType}` },
          { text: "\u274C Cancel", callback_data: "buy_cancel" },
        ],
        [{ text: "\uD83D\uDECD Visit Store", callback_data: "visit_store" }],
      ];

      await bot.sendMessage(chatId, message, {
        parse_mode: "HTML",
        reply_markup: { inline_keyboard: confirmKeyboard },
      });
    } catch (error) {
      console.error("Error in showBuyConfirmation:", error);
      await bot.sendMessage(chatId, "An error occurred. Please try again.", {
        reply_markup: mainKeyboard,
      });
    }
  }

  async function showCustomBuyConfirmation(chatId: number, user: TelegramUser, productId: string) {
    try {
      const product = await storage.getProduct(productId);
      const currencySymbol = user.currency === "BDT" ? "Tk" : "$";

      if (!product || product.status !== "available") {
        await bot.sendMessage(chatId, "This product is no longer available.", {
          reply_markup: mainKeyboard,
        });
        return;
      }

      const pricing = await storage.getPricing();
      const settings = await storage.getSettings();
      const exchangeRate = settings.exchangeRate || 110;
      const effectivePlanType = product.planType === "Pro Team" ? "Premium+" : 
        product.planType === "Essential" ? "Premium" : product.planType;
      const pricingItem = pricing.find((p) => p.planType === effectivePlanType);
      const pricePer100k = user.currency === "BDT"
        ? pricingItem?.pricePer100kBDT || 300
        : pricingItem?.pricePer100kUSD || 2.73;
      const basePrice = getProductPrice(product, user.currency, pricePer100k);
      
      // Calculate discount
      const priceBDTForDiscount = user.currency === "BDT" 
        ? basePrice 
        : basePrice * exchangeRate;
      const discount = await getApplicableDiscount(priceBDTForDiscount);
      const finalPrice = discount ? applyDiscount(basePrice, discount.discountPercent) : basePrice;

      let message = `🛒 <b>Confirm Purchase</b>\n`;
      message += `────────────────────\n\n`;
      message += `📦 <b>Plan:</b> ${product.planType}\n`;
      message += `📧 <b>Email:</b> ${product.email}\n`;
      message += `⭐ <b>Credits:</b> ${formatCredits(product.credits)}\n`;
      message += `📥 <b>Download Limit:</b> ${product.downloadLimit || 100}\n`;
      if (discount) {
        message += `💰 <b>Original Price:</b> <s>${currencySymbol}${basePrice}</s>\n`;
        message += `🎁 <b>Discount:</b> ${discount.discountPercent}% OFF\n`;
        message += `✨ <b>Final Price:</b> ${currencySymbol}${finalPrice}\n`;
      } else {
        message += `💵 <b>Price:</b> ${currencySymbol}${basePrice}\n`;
      }
      message += `💳 <b>Your Balance:</b> ${currencySymbol}${user.balance.toFixed(2)}\n\n`;
      message += `────────────────────\n`;
      message += `📜 <b>Terms & Conditions</b>\n`;
      message += `• All accounts come with 24-hour warranty\n`;
      message += `• Accounts typically last up to 30 days\n`;
      message += `• Replacement provided if account is damaged within 24 hours\n`;
      message += `────────────────────\n\n`;
      message += `❓ <b>Do you want to proceed?</b>`;

      const confirmKeyboard: TelegramBot.InlineKeyboardButton[][] = [
        [
          { text: "\u2705 Confirm Purchase", callback_data: `custom_confirm_${productId}` },
          { text: "\u274C Cancel", callback_data: "buy_cancel" },
        ],
        [{ text: "\uD83D\uDECD Visit Store", callback_data: "visit_store" }],
      ];

      await bot.sendMessage(chatId, message, {
        parse_mode: "HTML",
        reply_markup: { inline_keyboard: confirmKeyboard },
      });
    } catch (error) {
      console.error("Error in showCustomBuyConfirmation:", error);
      await bot.sendMessage(chatId, "An error occurred. Please try again.", {
        reply_markup: mainKeyboard,
      });
    }
  }

  async function showDownloadCookiesConfirmation(chatId: number, user: TelegramUser, productId: string) {
    try {
      const product = await storage.getProduct(productId);
      const settings = await storage.getSettings();
      const price = settings.downloadCookiesPrice || 599;
      const warranty = settings.downloadCookiesWarrantyDays || 30;

      if (!product || product.status !== "available") {
        await bot.sendMessage(chatId, "This product is no longer available.", {
          reply_markup: mainKeyboard,
        });
        return;
      }

      let message = `🍪 *Confirm Purchase*\n`;
      message += `────────────────────\n\n`;
      message += `📦 *Category:* Download Cookies\n`;
      message += `📧 *Email:* ${product.email}\n`;
      message += `⭐ *Credits:* ${formatCredits(product.credits)}\n`;
      message += `📥 *Download Limit:* ${product.downloadLimit || 100}\n`;
      message += `💵 *Price:* ${price} TK (Fixed)\n`;
      message += `🛡️ *Warranty:* ${warranty} days\n`;
      message += `💳 *Your Balance:* Tk${user.balance.toFixed(2)}\n\n`;
      message += `────────────────────\n`;
      message += `📜 *Terms & Conditions*\n`;
      message += `• All Download Cookies come with ${warranty}-day warranty\n`;
      message += `• If your account gets damaged within ${warranty} days, we will provide a replacement\n`;
      message += `• Please contact support immediately if you face any issues\n`;
      message += `────────────────────\n\n`;
      message += `❓ *Do you want to proceed?*`;

      const confirmKeyboard: TelegramBot.InlineKeyboardButton[][] = [
        [
          { text: "\u2705 Confirm Purchase", callback_data: `download_confirm_${productId}` },
          { text: "\u274C Cancel", callback_data: "buy_cancel" },
        ],
        [{ text: "\uD83D\uDECD Visit Store", callback_data: "visit_store" }],
      ];

      await bot.sendMessage(chatId, message, {
        parse_mode: "Markdown",
        reply_markup: { inline_keyboard: confirmKeyboard },
      });
    } catch (error) {
      console.error("Error in showDownloadCookiesConfirmation:", error);
      await bot.sendMessage(chatId, "An error occurred. Please try again.", {
        reply_markup: mainKeyboard,
      });
    }
  }

  async function showResellerBuyConfirmation(chatId: number, user: TelegramUser, quantity: number) {
    try {
      const settings = await storage.getSettings();
      const pricePerAccount = settings.resellerPricePerAccount || 150;
      const totalPriceBDT = pricePerAccount * quantity;
      const exchangeRate = settings.exchangeRate || 130;

      const products = await storage.getAvailableProducts();
      const availableProducts = products.filter((p) => (p.category || "regular") === "regular");

      if (availableProducts.length < quantity) {
        await bot.sendMessage(chatId, `\u274C Not enough accounts available. Only ${availableProducts.length} accounts in stock.`, {
          parse_mode: "Markdown",
          reply_markup: mainKeyboard,
        });
        return;
      }

      const pricePerAccountUSD = Math.round((pricePerAccount / exchangeRate) * 100) / 100;
      const totalPriceUSD = Math.round((totalPriceBDT / exchangeRate) * 100) / 100;
      const currencySymbol = user.currency === "BDT" ? "Tk" : "$";

      let message = `📦 *Confirm Reseller Purchase*\n`;
      message += `────────────────────\n\n`;
      message += `📊 *Quantity:* ${quantity} accounts\n`;
      if (user.currency === "USD") {
        message += `💵 *Price per Account:* $${pricePerAccountUSD.toFixed(2)}\n`;
        message += `💰 *Total Price:* $${totalPriceUSD.toFixed(2)}\n`;
        message += `💳 *Your Balance:* $${user.balance.toFixed(2)}\n\n`;
      } else {
        message += `💵 *Price per Account:* ${pricePerAccount} TK\n`;
        message += `💰 *Total Price:* ${totalPriceBDT} TK\n`;
        message += `💳 *Your Balance:* Tk${user.balance.toFixed(2)}\n\n`;
      }
      message += `🎲 Random accounts will be selected for you.\n\n`;
      message += `────────────────────\n`;
      message += `📜 *Terms & Conditions*\n`;
      message += `• Wholesale accounts contain 18k-20k AI Credits\n`;
      message += `• 18-hour refund policy for invalid or damaged accounts\n`;
      message += `• Please verify accounts immediately after purchase\n`;
      message += `• Contact support within 18 hours for any issues\n`;
      message += `────────────────────\n\n`;
      message += `❓ *Do you want to proceed?*`;

      const confirmKeyboard: TelegramBot.InlineKeyboardButton[][] = [
        [
          { text: "\u2705 Confirm Purchase", callback_data: `reseller_buy_confirm_${quantity}` },
          { text: "\u274C Cancel", callback_data: "reseller_cancel" },
        ],
        [{ text: "\uD83D\uDECD Visit Store", callback_data: "visit_store" }],
      ];

      await bot.sendMessage(chatId, message, {
        parse_mode: "Markdown",
        reply_markup: { inline_keyboard: confirmKeyboard },
      });
    } catch (error) {
      console.error("Error in showResellerBuyConfirmation:", error);
      await bot.sendMessage(chatId, "An error occurred. Please try again.", {
        reply_markup: mainKeyboard,
      });
    }
  }

  async function processBuy(chatId: number, user: TelegramUser, planType: "Premium" | "Premium+" | "Pro Team" | "Essential") {
    try {
      const products = await storage.getAvailableProducts();
      const availableProducts = products.filter((p) => p.planType === planType && (p.category || "regular") === "regular");
      const currencySymbol = user.currency === "BDT" ? "Tk" : "$";

      if (availableProducts.length === 0) {
        await bot.sendMessage(chatId, `No ${planType} accounts available.`, {
          reply_markup: mainKeyboard,
        });
        return;
      }

      const randomIndex = Math.floor(Math.random() * availableProducts.length);
      const product = availableProducts[randomIndex];

      const pricing = await storage.getPricing();
      const settings = await storage.getSettings();
      const exchangeRate = settings.exchangeRate || 110;
      const pricingItem = pricing.find((p) => p.planType === planType);
      const pricePer100k = user.currency === "BDT"
        ? pricingItem?.pricePer100kBDT || 300
        : pricingItem?.pricePer100kUSD || 2.73;
      const basePrice = getProductPrice(product, user.currency, pricePer100k);
      
      // Calculate discount
      const priceBDTForDiscount = user.currency === "BDT" 
        ? basePrice 
        : basePrice * exchangeRate;
      const discount = await getApplicableDiscount(priceBDTForDiscount);
      const price = discount ? applyDiscount(basePrice, discount.discountPercent) : basePrice;

      if (user.balance < price) {
        await bot.sendMessage(chatId, `*Insufficient Balance*\n\nRequired: ${currencySymbol}${price}\nYour Balance: ${currencySymbol}${user.balance}\n\nPlease deposit funds first.`, {
          parse_mode: "Markdown",
          reply_markup: mainKeyboard,
        });
        return;
      }

      await storage.updateProduct(product.id, {
        status: "sold",
        soldTo: user.id,
        soldAt: new Date().toISOString(),
      });

      await storage.updateUser(user.id, {
        balance: user.balance - price,
        totalPurchases: user.totalPurchases + 1,
      });

      await storage.createOrder({
        userId: user.id,
        productId: product.id,
        productType: planType,
        amount: price,
        currency: user.currency,
      });

      let message = `<b>Purchase Successful!</b>\n\n`;
      message += `<b>Product:</b> ${planType}\n`;
      message += `<b>Credits:</b> ${formatCredits(product.credits)}\n`;
      message += `<b>Download Limit:</b> ${product.downloadLimit || 100}\n`;
      if (discount) {
        message += `<b>Original Price:</b> <s>${currencySymbol}${basePrice}</s>\n`;
        message += `<b>Discount:</b> ${discount.discountPercent}% OFF\n`;
        message += `<b>Final Price:</b> ${currencySymbol}${price}\n\n`;
      } else {
        message += `<b>Price:</b> ${currencySymbol}${price}\n\n`;
      }
      message += `Your cookies file is attached below.`;

      await bot.sendMessage(chatId, message, {
        parse_mode: "HTML",
      });

      // Send cookie file
      const fileBuffer = Buffer.from(product.fileContent, "utf-8");
      await bot.sendDocument(chatId, fileBuffer, {}, {
        filename: product.fileName || `${product.email}_cookies.txt`,
        contentType: "text/plain",
      });

      await bot.sendMessage(chatId, 
        `\u2705 *Order Complete!*\n\n` +
        `Dear ${user.firstName}, your order has been delivered successfully.\n\n` +
        `If you face any issues, please contact our support team through the Support button below.`,
        {
          parse_mode: "Markdown",
          reply_markup: mainKeyboard,
        }
      );
    } catch (error) {
      console.error("Error in processBuy:", error);
      await bot.sendMessage(chatId, "An error occurred during purchase. Please try again.", {
        reply_markup: mainKeyboard,
      });
    }
  }

  async function processDownloadCookiesBuy(chatId: number, user: TelegramUser, productId: string) {
    try {
      const product = await storage.getProduct(productId);
      const settings = await storage.getSettings();
      const price = settings.downloadCookiesPrice || 599;
      const warranty = settings.downloadCookiesWarrantyDays || 30;

      if (!product || product.status !== "available") {
        await bot.sendMessage(chatId, "This product is no longer available.", {
          reply_markup: mainKeyboard,
        });
        return;
      }

      if (user.balance < price) {
        await bot.sendMessage(chatId, `*Insufficient Balance*\n\nRequired: ${price} TK\nYour Balance: ${user.balance} TK\n\nPlease deposit funds first.`, {
          parse_mode: "Markdown",
          reply_markup: mainKeyboard,
        });
        return;
      }

      await storage.updateProduct(product.id, {
        status: "sold",
        soldTo: user.id,
        soldAt: new Date().toISOString(),
      });

      await storage.updateUser(user.id, {
        balance: user.balance - price,
        totalPurchases: user.totalPurchases + 1,
      });

      await storage.createOrder({
        userId: user.id,
        productId: product.id,
        productType: "Download Cookies",
        amount: price,
        currency: "BDT",
      });

      let message = `*Purchase Successful!*\n\n`;
      message += `*Product:* Download Cookies (${product.planType})\n`;
      message += `*Credits:* ${formatCredits(product.credits)}\n`;
      message += `*Download Limit:* ${product.downloadLimit || 100}\n`;
      message += `*Price:* ${price} TK\n`;
      message += `*Warranty:* ${warranty} days replacement\n\n`;
      message += `Your cookies file is attached below.`;

      await bot.sendMessage(chatId, message, {
        parse_mode: "Markdown",
      });

      // Send cookie file
      const fileBuffer = Buffer.from(product.fileContent, "utf-8");
      await bot.sendDocument(chatId, fileBuffer, {}, {
        filename: product.fileName || `${product.email}_cookies.txt`,
        contentType: "text/plain",
      });

      await bot.sendMessage(chatId, 
        `\u2705 *Order Complete!*\n\n` +
        `Dear ${user.firstName}, your order has been delivered successfully.\n\n` +
        `If you face any issues, please contact our support team through the Support button below.`,
        {
          parse_mode: "Markdown",
          reply_markup: mainKeyboard,
        }
      );
    } catch (error) {
      console.error("Error in processDownloadCookiesBuy:", error);
      await bot.sendMessage(chatId, "An error occurred during purchase. Please try again.", {
        reply_markup: mainKeyboard,
      });
    }
  }

  async function processCustomBuy(chatId: number, user: TelegramUser, productId: string) {
    try {
      const product = await storage.getProduct(productId);
      const currencySymbol = user.currency === "BDT" ? "Tk" : "$";

      if (!product || product.status !== "available") {
        await bot.sendMessage(chatId, "This product is no longer available.", {
          reply_markup: mainKeyboard,
        });
        return;
      }

      const pricing = await storage.getPricing();
      const settings = await storage.getSettings();
      const exchangeRate = settings.exchangeRate || 110;
      const pricingItem = pricing.find((p) => p.planType === product.planType);
      const pricePer100k = user.currency === "BDT"
        ? pricingItem?.pricePer100kBDT || 300
        : pricingItem?.pricePer100kUSD || 2.73;
      const basePrice = getProductPrice(product, user.currency, pricePer100k);
      
      // Calculate discount
      const priceBDTForDiscount = user.currency === "BDT" 
        ? basePrice 
        : basePrice * exchangeRate;
      const discount = await getApplicableDiscount(priceBDTForDiscount);
      const price = discount ? applyDiscount(basePrice, discount.discountPercent) : basePrice;

      if (user.balance < price) {
        await bot.sendMessage(chatId, `*Insufficient Balance*\n\nRequired: ${currencySymbol}${price}\nYour Balance: ${currencySymbol}${user.balance}\n\nPlease deposit funds first.`, {
          parse_mode: "Markdown",
          reply_markup: mainKeyboard,
        });
        return;
      }

      await storage.updateProduct(product.id, {
        status: "sold",
        soldTo: user.id,
        soldAt: new Date().toISOString(),
      });

      await storage.updateUser(user.id, {
        balance: user.balance - price,
        totalPurchases: user.totalPurchases + 1,
      });

      await storage.createOrder({
        userId: user.id,
        productId: product.id,
        productType: product.planType,
        amount: price,
        currency: user.currency,
      });

      let message = `<b>Purchase Successful!</b>\n\n`;
      message += `<b>Product:</b> ${product.planType}\n`;
      message += `<b>Credits:</b> ${formatCredits(product.credits)}\n`;
      if (discount) {
        message += `<b>Original Price:</b> <s>${currencySymbol}${basePrice}</s>\n`;
        message += `<b>Discount:</b> ${discount.discountPercent}% OFF\n`;
        message += `<b>Final Price:</b> ${currencySymbol}${price}\n\n`;
      } else {
        message += `<b>Price:</b> ${currencySymbol}${price}\n\n`;
      }
      message += `Your cookies file is attached below.`;

      await bot.sendMessage(chatId, message, {
        parse_mode: "HTML",
      });

      // Send cookie file
      const fileBuffer = Buffer.from(product.fileContent, "utf-8");
      await bot.sendDocument(chatId, fileBuffer, {}, {
        filename: product.fileName || `${product.email}_cookies.txt`,
        contentType: "text/plain",
      });

      await bot.sendMessage(chatId, 
        `\u2705 *Order Complete!*\n\n` +
        `Dear ${user.firstName}, your order has been delivered successfully.\n\n` +
        `If you face any issues, please contact our support team through the Support button below.`,
        {
          parse_mode: "Markdown",
          reply_markup: mainKeyboard,
        }
      );
    } catch (error) {
      console.error("Error in processCustomBuy:", error);
      await bot.sendMessage(chatId, "An error occurred during purchase. Please try again.", {
        reply_markup: mainKeyboard,
      });
    }
  }

  // Handle /start command
  bot.onText(/\/start/, async (msg) => {
    const chatId = msg.chat.id;
    const telegramId = msg.from!.id.toString();
    const user = await getOrCreateUser(telegramId);

    userStates.delete(telegramId);

    if (!user) {
      const inlineKeyboard: TelegramBot.InlineKeyboardButton[][] = [
        [
          { text: "BDT (Taka)", callback_data: "set_currency_BDT" },
          { text: "USD (Dollar)", callback_data: "set_currency_USD" },
        ],
      ];

      userStates.set(telegramId, {
        state: "awaiting_currency",
      });

      await bot.sendMessage(chatId, "*Welcome to AI Tools Store!*\n\nPlease select your preferred currency:", {
        parse_mode: "Markdown",
        reply_markup: { inline_keyboard: inlineKeyboard },
      });
    } else {
      await showMainMenu(chatId, user);
    }
  });

  // Handle callback queries (inline button presses)
  bot.on("callback_query", async (query) => {
    if (!query.message || !query.data) return;

    const chatId = query.message.chat.id;
    const data = query.data;
    const telegramId = query.from.id.toString();

    try {
      await bot.answerCallbackQuery(query.id);
    } catch (e) {}

    // Handle currency selection for new users
    if (data.startsWith("set_currency_")) {
      const currency = data.replace("set_currency_", "") as Currency;

      let existingUser = await storage.getUserByTelegramId(telegramId);
      if (!existingUser) {
        existingUser = await storage.createUser({
          telegramId,
          username: query.from.username || null,
          firstName: query.from.first_name,
          lastName: query.from.last_name || null,
          currency,
        });
      }

      userStates.delete(telegramId);

      try {
        await bot.deleteMessage(chatId, query.message.message_id);
      } catch (e) {}

      await showMainMenu(chatId, existingUser);
      return;
    }

    const user = await storage.getUserByTelegramId(telegramId);
    if (!user) {
      await bot.sendMessage(chatId, "Please use /start to begin.");
      return;
    }

    // Handle currency change in profile with balance conversion
    if (data.startsWith("currency_")) {
      const newCurrency = data.replace("currency_", "") as Currency;
      
      if (newCurrency === user.currency) {
        await bot.answerCallbackQuery(query.id, { text: `Already using ${newCurrency}` });
        return;
      }

      const settings = await storage.getSettings();
      const exchangeRate = settings.exchangeRate || 130;
      
      let newBalance: number;
      if (user.currency === "BDT" && newCurrency === "USD") {
        newBalance = Math.round((user.balance / exchangeRate) * 100) / 100;
      } else {
        newBalance = Math.round(user.balance * exchangeRate * 100) / 100;
      }

      await storage.updateUser(user.id, { currency: newCurrency, balance: newBalance });
      const updatedUser = await storage.getUser(user.id);
      
      try {
        await bot.deleteMessage(chatId, query.message.message_id);
      } catch (e) {}
      
      const currencySymbol = newCurrency === "BDT" ? "Tk" : "$";
      await bot.sendMessage(chatId, `\u2705 *Currency Changed*\n\nNew Balance: ${currencySymbol}${newBalance.toFixed(2)}`, {
        parse_mode: "Markdown",
      });
      
      await showProfile(chatId, updatedUser!);
      return;
    }

    // Handle Visit Store button
    if (data === "visit_store") {
      await showCustomCreditsMenu(chatId, user);
      return;
    }

    // Handle credits page navigation
    if (data.startsWith("credits_page_")) {
      const page = parseInt(data.replace("credits_page_", ""), 10);
      await showCustomCreditsMenu(chatId, user, page, query.message.message_id);
      return;
    }

    // Handle back to menu
    if (data === "back_to_menu") {
      await showMainMenu(chatId, user);
      return;
    }

    // Handle buy buttons - show confirmation first
    if (data.startsWith("buy_") && !data.startsWith("buy_confirm_")) {
      const planType = data.replace("buy_", "") as "Premium" | "Premium+" | "Pro Team" | "Essential";
      await showBuyConfirmation(chatId, user, planType);
      return;
    }

    // Handle confirmed buy
    if (data.startsWith("buy_confirm_")) {
      const planType = data.replace("buy_confirm_", "") as "Premium" | "Premium+" | "Pro Team" | "Essential";
      await processBuy(chatId, user, planType);
      return;
    }

    // Handle cancel buy
    if (data === "buy_cancel") {
      await bot.sendMessage(chatId, "Purchase cancelled.", {
        reply_markup: mainKeyboard,
      });
      return;
    }

    // Handle custom product selection - show confirmation first
    if (data.startsWith("custom_") && !data.startsWith("custom_confirm_")) {
      const productId = data.replace("custom_", "");
      await showCustomBuyConfirmation(chatId, user, productId);
      return;
    }

    // Handle confirmed custom buy
    if (data.startsWith("custom_confirm_")) {
      const productId = data.replace("custom_confirm_", "");
      await processCustomBuy(chatId, user, productId);
      return;
    }

    // Handle download cookies purchase - show confirmation first
    if (data.startsWith("download_") && !data.startsWith("download_confirm_")) {
      const productId = data.replace("download_", "");
      await showDownloadCookiesConfirmation(chatId, user, productId);
      return;
    }

    // Handle confirmed download cookies buy
    if (data.startsWith("download_confirm_")) {
      const productId = data.replace("download_confirm_", "");
      await processDownloadCookiesBuy(chatId, user, productId);
      return;
    }

    // Handle gateway selection for deposit
    if (data.startsWith("select_gateway_")) {
      const gatewayId = data.replace("select_gateway_", "");
      const userState = userStates.get(telegramId);
      if (userState && userState.data.amount) {
        await showPaymentInvoice(chatId, user, gatewayId, userState.data.amount);
      }
      return;
    }

    // Handle deposit confirmation
    if (data === "confirm_deposit") {
      await processDepositSubmission(chatId, user);
      return;
    }

    // Handle cancel deposit
    if (data === "cancel_deposit") {
      userStates.delete(telegramId);
      await bot.sendMessage(chatId, "❌ Deposit cancelled.", {
        reply_markup: mainKeyboard,
      });
      return;
    }

    // Handle admin deposit approval
    if (data.startsWith("admin_approve_")) {
      const depositId = data.replace("admin_approve_", "");
      await handleAdminDepositAction(chatId, query.message.message_id, depositId, "approve", telegramId);
      return;
    }

    // Handle admin deposit rejection
    if (data.startsWith("admin_reject_")) {
      const depositId = data.replace("admin_reject_", "");
      await handleAdminDepositAction(chatId, query.message.message_id, depositId, "reject", telegramId);
      return;
    }

    // Handle support category selection
    if (data.startsWith("support_platform_")) {
      const platform = data.replace("support_platform_", "");
      await handleSupportPlatform(chatId, platform);
      return;
    }

    // Handle back to support menu
    if (data === "back_to_support") {
      await showSupportMenu(chatId, user);
      return;
    }

    // Handle reseller buy - show confirmation first
    if (data.startsWith("reseller_buy_") && !data.startsWith("reseller_buy_confirm_")) {
      const quantity = parseInt(data.replace("reseller_buy_", ""), 10);
      await showResellerBuyConfirmation(chatId, user, quantity);
      return;
    }

    // Handle confirmed reseller buy
    if (data.startsWith("reseller_buy_confirm_")) {
      const quantity = parseInt(data.replace("reseller_buy_confirm_", ""), 10);
      await processResellerBuy(chatId, user, quantity);
      return;
    }

    // Handle cancel reseller buy
    if (data === "reseller_cancel") {
      await bot.sendMessage(chatId, "Purchase cancelled.", {
        reply_markup: mainKeyboard,
      });
      return;
    }
  });

  // Handle keyboard button presses and text messages
  bot.on("message", async (msg) => {
    if (!msg.text) return;
    if (msg.text.startsWith("/")) return;

    const chatId = msg.chat.id;
    const telegramId = msg.from!.id.toString();
    const text = msg.text;

    const userState = userStates.get(telegramId);

    // Handle awaiting currency state
    if (userState?.state === "awaiting_currency") {
      await bot.sendMessage(chatId, "Please tap one of the buttons above to select your currency, or use /start to try again.");
      return;
    }

    const user = await storage.getUserByTelegramId(telegramId);
    if (!user) {
      await bot.sendMessage(chatId, "Please use /start to begin.");
      return;
    }

    // Handle keyboard button presses (with emojis)
    if (text === "\uD83D\uDED2 Products" || text === "Products") {
      userStates.delete(telegramId);
      await showProductsMenu(chatId, user);
      return;
    }

    if (text === "\uD83C\uDF6A Download Cookies" || text === "Download Cookies") {
      userStates.delete(telegramId);
      await showDownloadCookiesMenu(chatId, user);
      return;
    }

    if (text === "\uD83D\uDCB3 Buy AI Credits" || text === "Buy AI Credits") {
      userStates.delete(telegramId);
      await showCustomCreditsMenu(chatId, user);
      return;
    }

    if (text === "\uD83D\uDC64 Profile" || text === "Profile") {
      userStates.delete(telegramId);
      await showProfile(chatId, user);
      return;
    }

    if (text === "\uD83D\uDCB0 Deposit" || text === "Deposit") {
      userStates.delete(telegramId);
      await showDepositMenu(chatId, user);
      return;
    }

    if (text === "\uD83C\uDD98 Support" || text === "Support") {
      userStates.delete(telegramId);
      await showSupportMenu(chatId, user);
      return;
    }

    if (text === "\uD83D\uDCE6 Reseller Panel" || text === "Reseller Panel") {
      userStates.delete(telegramId);
      await showResellerPanel(chatId, user);
      return;
    }


    // Handle state-based input
    if (!userState) return;

    // Step 1: User enters deposit amount
    if (userState.state === "awaiting_deposit_amount") {
      const amount = parseFloat(text);
      if (isNaN(amount) || amount <= 0) {
        await bot.sendMessage(chatId, "❌ Please enter a valid amount (a positive number):", {
          reply_markup: {
            inline_keyboard: [[{ text: "❌ Cancel", callback_data: "cancel_deposit" }]],
          },
        });
        return;
      }

      userStates.set(telegramId, {
        state: "awaiting_gateway_selection",
        data: { amount },
      });

      await showPaymentMethods(chatId, user, amount);
      return;
    }

    // Step 2: User submits payment proof (transaction ID as text)
    if (userState.state === "awaiting_payment_proof") {
      // User sent transaction ID as text
      userStates.set(telegramId, {
        state: "awaiting_deposit_confirm",
        data: { 
          ...userState.data, 
          proofType: "transaction_id",
          transactionId: text,
        },
      });

      await showDepositConfirmation(chatId, user, userStates.get(telegramId)!.data);
      return;
    }

    if (userState.state === "awaiting_support_message") {
      await storage.createTicket({
        userId: user.id,
        category: userState.data.category,
        message: text,
      });

      userStates.delete(telegramId);

      await bot.sendMessage(chatId, "*Ticket Submitted!*\n\nYour support ticket has been created. Our team will review it and respond soon.", {
        parse_mode: "Markdown",
        reply_markup: mainKeyboard,
      });
      return;
    }
  });

  // Handle photo messages (for deposit screenshots)
  bot.on("photo", async (msg) => {
    const chatId = msg.chat.id;
    const telegramId = msg.from?.id.toString();

    if (!telegramId) return;

    const user = await getOrCreateUser(telegramId);
    if (!user) {
      await bot.sendMessage(chatId, "Please use /start first to initialize your account.", {
        reply_markup: mainKeyboard,
      });
      return;
    }

    const userState = userStates.get(telegramId);

    // Handle screenshot for deposit proof
    if (userState && userState.state === "awaiting_payment_proof") {
      const photo = msg.photo![msg.photo!.length - 1]; // Get highest resolution
      const fileId = photo.file_id;

      userStates.set(telegramId, {
        state: "awaiting_deposit_confirm",
        data: {
          ...userState.data,
          proofType: "screenshot",
          screenshotFileId: fileId,
        },
      });

      await showDepositConfirmation(chatId, user, userStates.get(telegramId)!.data);
      return;
    }
  });

  console.log("Telegram bot started!");
}

export default {};
