import { randomUUID } from "crypto";
import { db } from "./db";
import { eq, and, sql } from "drizzle-orm";
import {
  products,
  telegramUsers,
  orders,
  deposits,
  supportTickets,
  paymentGateways,
  pricing,
  settings,
} from "@shared/schema";
import type {
  Product,
  InsertProduct,
  TelegramUser,
  InsertTelegramUser,
  Order,
  InsertOrder,
  Deposit,
  InsertDeposit,
  SupportTicket,
  InsertSupportTicket,
  PaymentGateway,
  InsertPaymentGateway,
  Pricing,
  InsertPricing,
  Settings,
  DashboardStats,
  DiscountTier,
} from "@shared/schema";

export interface IStorage {
  getProducts(): Promise<Product[]>;
  getProduct(id: string): Promise<Product | undefined>;
  getAvailableProducts(): Promise<Product[]>;
  createProduct(product: InsertProduct): Promise<Product>;
  createProducts(products: InsertProduct[]): Promise<Product[]>;
  updateProduct(id: string, updates: Partial<Product>): Promise<Product | undefined>;
  deleteProduct(id: string): Promise<boolean>;

  getUsers(): Promise<TelegramUser[]>;
  getUser(id: string): Promise<TelegramUser | undefined>;
  getUserByTelegramId(telegramId: string): Promise<TelegramUser | undefined>;
  createUser(user: InsertTelegramUser): Promise<TelegramUser>;
  updateUser(id: string, updates: Partial<TelegramUser>): Promise<TelegramUser | undefined>;

  getOrders(): Promise<Order[]>;
  getOrdersByUser(userId: string): Promise<Order[]>;
  createOrder(order: InsertOrder): Promise<Order>;

  getDeposits(): Promise<Deposit[]>;
  getDepositsByUser(userId: string): Promise<Deposit[]>;
  createDeposit(deposit: InsertDeposit): Promise<Deposit>;
  updateDeposit(id: string, updates: Partial<Deposit>): Promise<Deposit | undefined>;

  getTickets(): Promise<SupportTicket[]>;
  getTicketsByUser(userId: string): Promise<SupportTicket[]>;
  createTicket(ticket: InsertSupportTicket): Promise<SupportTicket>;
  updateTicket(id: string, updates: Partial<SupportTicket>): Promise<SupportTicket | undefined>;

  getPaymentGateways(): Promise<PaymentGateway[]>;
  getActivePaymentGateways(): Promise<PaymentGateway[]>;
  createPaymentGateway(gateway: InsertPaymentGateway): Promise<PaymentGateway>;
  updatePaymentGateway(id: string, updates: Partial<PaymentGateway>): Promise<PaymentGateway | undefined>;
  deletePaymentGateway(id: string): Promise<boolean>;

  getPricing(): Promise<Pricing[]>;
  updatePricing(pricing: Partial<Pricing>[]): Promise<Pricing[]>;

  getSettings(): Promise<Settings>;
  updateSettings(settings: Partial<Settings>): Promise<Settings>;

  getDashboardStats(): Promise<DashboardStats>;
}

// Helper to convert database row to Product type
function rowToProduct(row: any): Product {
  return {
    id: row.id,
    email: row.email,
    credits: row.credits,
    planType: row.planType as any,
    fileName: row.fileName,
    fileContent: row.fileContent,
    status: row.status as any,
    soldTo: row.soldTo,
    soldAt: row.soldAt,
    downloadLimit: row.downloadLimit,
    category: row.category as any,
    customPriceBDT: row.customPriceBDT,
    customPriceUSD: row.customPriceUSD,
  };
}

// Helper to convert database row to TelegramUser type
function rowToUser(row: any): TelegramUser {
  return {
    id: row.id,
    telegramId: row.telegramId,
    username: row.username,
    firstName: row.firstName,
    lastName: row.lastName,
    currency: row.currency as any,
    balance: row.balance,
    role: row.role as any,
    isReseller: row.isReseller,
    totalPurchases: row.totalPurchases,
    joinedAt: row.joinedAt,
  };
}

// Helper to convert database row to Order type
function rowToOrder(row: any): Order {
  return {
    id: row.id,
    userId: row.userId,
    productId: row.productId,
    productType: row.productType,
    amount: row.amount,
    currency: row.currency as any,
    status: row.status as any,
    createdAt: row.createdAt,
  };
}

// Helper to convert database row to Deposit type
function rowToDeposit(row: any): Deposit {
  return {
    id: row.id,
    userId: row.userId,
    amount: row.amount,
    currency: row.currency as any,
    paymentMethod: row.paymentMethod,
    transactionId: row.transactionId,
    proofType: row.proofType as any,
    screenshotFileId: row.screenshotFileId,
    status: row.status as any,
    createdAt: row.createdAt,
    processedAt: row.processedAt,
    processedBy: row.processedBy,
  };
}

// Helper to convert database row to SupportTicket type
function rowToTicket(row: any): SupportTicket {
  return {
    id: row.id,
    userId: row.userId,
    category: row.category as any,
    message: row.message,
    status: row.status as any,
    createdAt: row.createdAt,
    resolvedAt: row.resolvedAt,
    adminResponse: row.adminResponse,
  };
}

// Helper to convert database row to PaymentGateway type
function rowToGateway(row: any): PaymentGateway {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    accountNumber: row.accountNumber,
    isActive: row.isActive,
    instructions: row.instructions,
  };
}

// Helper to convert database row to Pricing type
function rowToPricing(row: any): Pricing {
  return {
    id: row.id,
    planType: row.planType as any,
    pricePer100kBDT: row.pricePer100kBDT,
    pricePer100kUSD: row.pricePer100kUSD,
  };
}

// Default settings
const defaultSettings: Settings = {
  exchangeRate: 110,
  welcomeMessage: "Welcome to AI Tools Store! Choose an option below to get started.",
  supportMessage: "Need help? Select the issue you're experiencing:",
  termsAndConditions: "",
  resellerPricePerAccount: 150,
  downloadCookiesPrice: 599,
  downloadCookiesWarrantyDays: 30,
  downloadCookiesThreshold: 50000,
  discountTiers: [
    { id: "1", minPriceBDT: 500, discountPercent: 5, enabled: true },
    { id: "2", minPriceBDT: 1000, discountPercent: 10, enabled: true },
    { id: "3", minPriceBDT: 2000, discountPercent: 15, enabled: true },
  ],
  supportPlatforms: {
    telegram: { enabled: false, username: "" },
    whatsapp: { enabled: false, number: "" },
    facebook: { enabled: false, link: "" },
  },
  adminTelegramId: "",
  adminUsername: "",
};

// Default pricing
const defaultPricing: Pricing[] = [
  { id: "1", planType: "Premium", pricePer100kBDT: 300, pricePer100kUSD: 2.73 },
  { id: "2", planType: "Premium+", pricePer100kBDT: 350, pricePer100kUSD: 3.18 },
  { id: "3", planType: "Pro Team", pricePer100kBDT: 350, pricePer100kUSD: 3.18 },
  { id: "4", planType: "Essential", pricePer100kBDT: 300, pricePer100kUSD: 2.73 },
];

export class DatabaseStorage implements IStorage {
  // Products
  async getProducts(): Promise<Product[]> {
    const rows = await db.select().from(products);
    return rows.map(rowToProduct);
  }

  async getProduct(id: string): Promise<Product | undefined> {
    const [row] = await db.select().from(products).where(eq(products.id, id));
    return row ? rowToProduct(row) : undefined;
  }

  async getAvailableProducts(): Promise<Product[]> {
    const rows = await db.select().from(products).where(eq(products.status, "available"));
    return rows.map(rowToProduct);
  }

  async createProduct(product: InsertProduct): Promise<Product> {
    const category = product.credits < 50000 ? "download_cookies" : "regular";
    const newProduct = {
      id: randomUUID(),
      email: product.email,
      credits: product.credits,
      planType: product.planType,
      fileName: product.fileName,
      fileContent: product.fileContent,
      status: "available",
      soldTo: null,
      soldAt: null,
      downloadLimit: product.downloadLimit || 100,
      category: product.category || category,
      customPriceBDT: null,
      customPriceUSD: null,
    };
    const [row] = await db.insert(products).values(newProduct).returning();
    return rowToProduct(row);
  }

  async createProducts(productList: InsertProduct[]): Promise<Product[]> {
    const newProducts = productList.map((product) => {
      const category = product.credits < 50000 ? "download_cookies" : "regular";
      return {
        id: randomUUID(),
        email: product.email,
        credits: product.credits,
        planType: product.planType,
        fileName: product.fileName,
        fileContent: product.fileContent,
        status: "available",
        soldTo: null,
        soldAt: null,
        downloadLimit: product.downloadLimit || 100,
        category: product.category || category,
        customPriceBDT: null,
        customPriceUSD: null,
      };
    });
    const rows = await db.insert(products).values(newProducts).returning();
    return rows.map(rowToProduct);
  }

  async updateProduct(id: string, updates: Partial<Product>): Promise<Product | undefined> {
    const updateData: any = {};
    if (updates.email !== undefined) updateData.email = updates.email;
    if (updates.credits !== undefined) updateData.credits = updates.credits;
    if (updates.planType !== undefined) updateData.planType = updates.planType;
    if (updates.fileName !== undefined) updateData.fileName = updates.fileName;
    if (updates.fileContent !== undefined) updateData.fileContent = updates.fileContent;
    if (updates.status !== undefined) updateData.status = updates.status;
    if (updates.soldTo !== undefined) updateData.soldTo = updates.soldTo;
    if (updates.soldAt !== undefined) updateData.soldAt = updates.soldAt;
    if (updates.downloadLimit !== undefined) updateData.downloadLimit = updates.downloadLimit;
    if (updates.category !== undefined) updateData.category = updates.category;
    if (updates.customPriceBDT !== undefined) updateData.customPriceBDT = updates.customPriceBDT;
    if (updates.customPriceUSD !== undefined) updateData.customPriceUSD = updates.customPriceUSD;

    const [row] = await db.update(products).set(updateData).where(eq(products.id, id)).returning();
    return row ? rowToProduct(row) : undefined;
  }

  async deleteProduct(id: string): Promise<boolean> {
    const result = await db.delete(products).where(eq(products.id, id)).returning();
    return result.length > 0;
  }

  // Users
  async getUsers(): Promise<TelegramUser[]> {
    const rows = await db.select().from(telegramUsers);
    return rows.map(rowToUser);
  }

  async getUser(id: string): Promise<TelegramUser | undefined> {
    const [row] = await db.select().from(telegramUsers).where(eq(telegramUsers.id, id));
    return row ? rowToUser(row) : undefined;
  }

  async getUserByTelegramId(telegramId: string): Promise<TelegramUser | undefined> {
    const [row] = await db.select().from(telegramUsers).where(eq(telegramUsers.telegramId, telegramId));
    return row ? rowToUser(row) : undefined;
  }

  async createUser(user: InsertTelegramUser): Promise<TelegramUser> {
    const existing = await this.getUserByTelegramId(user.telegramId);
    if (existing) return existing;

    const newUser = {
      id: randomUUID(),
      telegramId: user.telegramId,
      username: user.username || null,
      firstName: user.firstName,
      lastName: user.lastName || null,
      currency: user.currency,
      balance: 0,
      role: "user",
      isReseller: false,
      totalPurchases: 0,
      joinedAt: new Date().toISOString(),
    };
    const [row] = await db.insert(telegramUsers).values(newUser).returning();
    return rowToUser(row);
  }

  async updateUser(id: string, updates: Partial<TelegramUser>): Promise<TelegramUser | undefined> {
    const updateData: any = {};
    if (updates.username !== undefined) updateData.username = updates.username;
    if (updates.firstName !== undefined) updateData.firstName = updates.firstName;
    if (updates.lastName !== undefined) updateData.lastName = updates.lastName;
    if (updates.currency !== undefined) updateData.currency = updates.currency;
    if (updates.balance !== undefined) updateData.balance = updates.balance;
    if (updates.role !== undefined) updateData.role = updates.role;
    if (updates.isReseller !== undefined) updateData.isReseller = updates.isReseller;
    if (updates.totalPurchases !== undefined) updateData.totalPurchases = updates.totalPurchases;

    const [row] = await db.update(telegramUsers).set(updateData).where(eq(telegramUsers.id, id)).returning();
    return row ? rowToUser(row) : undefined;
  }

  // Orders
  async getOrders(): Promise<Order[]> {
    const rows = await db.select().from(orders);
    return rows.map(rowToOrder);
  }

  async getOrdersByUser(userId: string): Promise<Order[]> {
    const rows = await db.select().from(orders).where(eq(orders.userId, userId));
    return rows.map(rowToOrder);
  }

  async createOrder(order: InsertOrder): Promise<Order> {
    const newOrder = {
      id: randomUUID(),
      userId: order.userId,
      productId: order.productId,
      productType: order.productType,
      amount: order.amount,
      currency: order.currency,
      status: "completed",
      createdAt: new Date().toISOString(),
    };
    const [row] = await db.insert(orders).values(newOrder).returning();
    return rowToOrder(row);
  }

  // Deposits
  async getDeposits(): Promise<Deposit[]> {
    const rows = await db.select().from(deposits);
    return rows.map(rowToDeposit);
  }

  async getDepositsByUser(userId: string): Promise<Deposit[]> {
    const rows = await db.select().from(deposits).where(eq(deposits.userId, userId));
    return rows.map(rowToDeposit);
  }

  async createDeposit(deposit: InsertDeposit): Promise<Deposit> {
    const newDeposit = {
      id: randomUUID(),
      userId: deposit.userId,
      amount: deposit.amount,
      currency: deposit.currency,
      paymentMethod: deposit.paymentMethod,
      transactionId: deposit.transactionId || null,
      proofType: deposit.proofType || "transaction_id",
      screenshotFileId: deposit.screenshotFileId || null,
      status: "pending",
      createdAt: new Date().toISOString(),
      processedAt: null,
      processedBy: null,
    };
    const [row] = await db.insert(deposits).values(newDeposit).returning();
    return rowToDeposit(row);
  }

  async updateDeposit(id: string, updates: Partial<Deposit>): Promise<Deposit | undefined> {
    const updateData: any = {};
    if (updates.amount !== undefined) updateData.amount = updates.amount;
    if (updates.currency !== undefined) updateData.currency = updates.currency;
    if (updates.paymentMethod !== undefined) updateData.paymentMethod = updates.paymentMethod;
    if (updates.transactionId !== undefined) updateData.transactionId = updates.transactionId;
    if (updates.proofType !== undefined) updateData.proofType = updates.proofType;
    if (updates.screenshotFileId !== undefined) updateData.screenshotFileId = updates.screenshotFileId;
    if (updates.status !== undefined) updateData.status = updates.status;
    if (updates.processedAt !== undefined) updateData.processedAt = updates.processedAt;
    if (updates.processedBy !== undefined) updateData.processedBy = updates.processedBy;

    const [row] = await db.update(deposits).set(updateData).where(eq(deposits.id, id)).returning();
    return row ? rowToDeposit(row) : undefined;
  }

  async approveDeposit(id: string, processedBy: string): Promise<Deposit | undefined> {
    return this.updateDeposit(id, {
      status: "approved",
      processedAt: new Date().toISOString(),
      processedBy,
    });
  }

  async rejectDeposit(id: string, processedBy: string): Promise<Deposit | undefined> {
    return this.updateDeposit(id, {
      status: "rejected",
      processedAt: new Date().toISOString(),
      processedBy,
    });
  }

  async updateUserBalance(userId: string, newBalance: number): Promise<TelegramUser | undefined> {
    return this.updateUser(userId, { balance: newBalance });
  }

  // Tickets
  async getTickets(): Promise<SupportTicket[]> {
    const rows = await db.select().from(supportTickets);
    return rows.map(rowToTicket);
  }

  async getTicketsByUser(userId: string): Promise<SupportTicket[]> {
    const rows = await db.select().from(supportTickets).where(eq(supportTickets.userId, userId));
    return rows.map(rowToTicket);
  }

  async createTicket(ticket: InsertSupportTicket): Promise<SupportTicket> {
    const newTicket = {
      id: randomUUID(),
      userId: ticket.userId,
      category: ticket.category,
      message: ticket.message,
      status: "open",
      createdAt: new Date().toISOString(),
      resolvedAt: null,
      adminResponse: null,
    };
    const [row] = await db.insert(supportTickets).values(newTicket).returning();
    return rowToTicket(row);
  }

  async updateTicket(id: string, updates: Partial<SupportTicket>): Promise<SupportTicket | undefined> {
    const updateData: any = {};
    if (updates.category !== undefined) updateData.category = updates.category;
    if (updates.message !== undefined) updateData.message = updates.message;
    if (updates.status !== undefined) updateData.status = updates.status;
    if (updates.resolvedAt !== undefined) updateData.resolvedAt = updates.resolvedAt;
    if (updates.adminResponse !== undefined) updateData.adminResponse = updates.adminResponse;

    const [row] = await db.update(supportTickets).set(updateData).where(eq(supportTickets.id, id)).returning();
    return row ? rowToTicket(row) : undefined;
  }

  // Payment Gateways
  async getPaymentGateways(): Promise<PaymentGateway[]> {
    const rows = await db.select().from(paymentGateways);
    return rows.map(rowToGateway);
  }

  async getActivePaymentGateways(): Promise<PaymentGateway[]> {
    const rows = await db.select().from(paymentGateways).where(eq(paymentGateways.isActive, true));
    return rows.map(rowToGateway);
  }

  async createPaymentGateway(gateway: InsertPaymentGateway): Promise<PaymentGateway> {
    const newGateway = {
      id: randomUUID(),
      name: gateway.name,
      type: gateway.type,
      accountNumber: gateway.accountNumber,
      isActive: gateway.isActive,
      instructions: gateway.instructions,
    };
    const [row] = await db.insert(paymentGateways).values(newGateway).returning();
    return rowToGateway(row);
  }

  async updatePaymentGateway(id: string, updates: Partial<PaymentGateway>): Promise<PaymentGateway | undefined> {
    const updateData: any = {};
    if (updates.name !== undefined) updateData.name = updates.name;
    if (updates.type !== undefined) updateData.type = updates.type;
    if (updates.accountNumber !== undefined) updateData.accountNumber = updates.accountNumber;
    if (updates.isActive !== undefined) updateData.isActive = updates.isActive;
    if (updates.instructions !== undefined) updateData.instructions = updates.instructions;

    const [row] = await db.update(paymentGateways).set(updateData).where(eq(paymentGateways.id, id)).returning();
    return row ? rowToGateway(row) : undefined;
  }

  async deletePaymentGateway(id: string): Promise<boolean> {
    const result = await db.delete(paymentGateways).where(eq(paymentGateways.id, id)).returning();
    return result.length > 0;
  }

  // Pricing
  async getPricing(): Promise<Pricing[]> {
    const rows = await db.select().from(pricing);
    if (rows.length === 0) {
      for (const p of defaultPricing) {
        await db.insert(pricing).values(p).onConflictDoNothing();
      }
      const newRows = await db.select().from(pricing);
      return newRows.map(rowToPricing);
    }
    return rows.map(rowToPricing);
  }

  async updatePricing(pricingUpdates: Partial<Pricing>[]): Promise<Pricing[]> {
    for (const update of pricingUpdates) {
      if (update.planType) {
        const existing = await db.select().from(pricing).where(eq(pricing.planType, update.planType));
        if (existing.length > 0) {
          await db.update(pricing).set({
            pricePer100kBDT: update.pricePer100kBDT ?? existing[0].pricePer100kBDT,
            pricePer100kUSD: update.pricePer100kUSD ?? existing[0].pricePer100kUSD,
          }).where(eq(pricing.planType, update.planType));
        } else {
          await db.insert(pricing).values({
            id: randomUUID(),
            planType: update.planType,
            pricePer100kBDT: update.pricePer100kBDT || 0,
            pricePer100kUSD: update.pricePer100kUSD || 0,
          });
        }
      }
    }
    return this.getPricing();
  }

  // Settings
  async getSettings(): Promise<Settings> {
    const [row] = await db.select().from(settings).where(eq(settings.id, "main"));
    if (!row) {
      await db.insert(settings).values({
        id: "main",
        exchangeRate: defaultSettings.exchangeRate,
        welcomeMessage: defaultSettings.welcomeMessage,
        supportMessage: defaultSettings.supportMessage,
        termsAndConditions: defaultSettings.termsAndConditions,
        resellerPricePerAccount: defaultSettings.resellerPricePerAccount,
        downloadCookiesPrice: defaultSettings.downloadCookiesPrice,
        downloadCookiesWarrantyDays: defaultSettings.downloadCookiesWarrantyDays,
        downloadCookiesThreshold: defaultSettings.downloadCookiesThreshold,
        discountTiers: defaultSettings.discountTiers as any,
        supportPlatforms: defaultSettings.supportPlatforms as any,
        adminTelegramId: defaultSettings.adminTelegramId,
        adminUsername: defaultSettings.adminUsername,
      });
      return defaultSettings;
    }
    return {
      exchangeRate: row.exchangeRate,
      welcomeMessage: row.welcomeMessage,
      supportMessage: row.supportMessage,
      termsAndConditions: row.termsAndConditions || "",
      resellerPricePerAccount: row.resellerPricePerAccount,
      downloadCookiesPrice: row.downloadCookiesPrice,
      downloadCookiesWarrantyDays: row.downloadCookiesWarrantyDays,
      downloadCookiesThreshold: row.downloadCookiesThreshold,
      discountTiers: (row.discountTiers as DiscountTier[]) || [],
      supportPlatforms: (row.supportPlatforms as any) || defaultSettings.supportPlatforms,
      adminTelegramId: row.adminTelegramId || "",
      adminUsername: row.adminUsername || "",
    };
  }

  async updateSettings(updates: Partial<Settings>): Promise<Settings> {
    const current = await this.getSettings();
    const updateData: any = {};
    
    if (updates.exchangeRate !== undefined) updateData.exchangeRate = updates.exchangeRate;
    if (updates.welcomeMessage !== undefined) updateData.welcomeMessage = updates.welcomeMessage;
    if (updates.supportMessage !== undefined) updateData.supportMessage = updates.supportMessage;
    if (updates.termsAndConditions !== undefined) updateData.termsAndConditions = updates.termsAndConditions;
    if (updates.resellerPricePerAccount !== undefined) updateData.resellerPricePerAccount = updates.resellerPricePerAccount;
    if (updates.downloadCookiesPrice !== undefined) updateData.downloadCookiesPrice = updates.downloadCookiesPrice;
    if (updates.downloadCookiesWarrantyDays !== undefined) updateData.downloadCookiesWarrantyDays = updates.downloadCookiesWarrantyDays;
    if (updates.downloadCookiesThreshold !== undefined) updateData.downloadCookiesThreshold = updates.downloadCookiesThreshold;
    if (updates.discountTiers !== undefined) updateData.discountTiers = updates.discountTiers;
    if (updates.supportPlatforms !== undefined) updateData.supportPlatforms = updates.supportPlatforms;
    if (updates.adminTelegramId !== undefined) updateData.adminTelegramId = updates.adminTelegramId;
    if (updates.adminUsername !== undefined) updateData.adminUsername = updates.adminUsername;

    await db.update(settings).set(updateData).where(eq(settings.id, "main"));
    return this.getSettings();
  }

  // Dashboard Stats
  async getDashboardStats(): Promise<DashboardStats> {
    const allProducts = await this.getProducts();
    const allOrders = await this.getOrders();
    const allUsers = await this.getUsers();
    const allDeposits = await this.getDeposits();
    const allTickets = await this.getTickets();

    const availableProducts = allProducts.filter((p) => p.status === "available").length;
    const soldProducts = allProducts.filter((p) => p.status === "sold").length;

    const totalRevenueBDT = allOrders
      .filter((o) => o.currency === "BDT" && o.status === "completed")
      .reduce((sum, o) => sum + o.amount, 0);

    const totalRevenueUSD = allOrders
      .filter((o) => o.currency === "USD" && o.status === "completed")
      .reduce((sum, o) => sum + o.amount, 0);

    return {
      totalUsers: allUsers.length,
      totalProducts: allProducts.length,
      availableProducts,
      soldProducts,
      totalOrders: allOrders.length,
      totalRevenueBDT,
      totalRevenueUSD,
      pendingDeposits: allDeposits.filter((d) => d.status === "pending").length,
      openTickets: allTickets.filter((t) => t.status === "open" || t.status === "in_progress").length,
    };
  }
}

export const storage = new DatabaseStorage();
