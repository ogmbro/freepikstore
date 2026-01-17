import { z } from "zod";
import { pgTable, text, integer, boolean, real, jsonb, timestamp, varchar } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// User currencies
export type Currency = "BDT" | "USD";

// Plan types
export type PlanType = "Premium" | "Premium+" | "Pro Team" | "Essential";

// Product categories
export type ProductCategory = "regular" | "download_cookies";

// User roles
export type UserRole = "user" | "admin" | "superadmin";

// =====================
// DRIZZLE TABLE DEFINITIONS
// =====================

// Products table
export const products = pgTable("products", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  credits: integer("credits").notNull(),
  planType: text("plan_type").notNull(),
  fileName: text("file_name").notNull(),
  fileContent: text("file_content").notNull(),
  status: text("status").notNull().default("available"),
  soldTo: text("sold_to"),
  soldAt: text("sold_at"),
  downloadLimit: integer("download_limit").notNull().default(100),
  category: text("category").notNull().default("regular"),
  customPriceBDT: real("custom_price_bdt"),
  customPriceUSD: real("custom_price_usd"),
});

// Telegram users table
export const telegramUsers = pgTable("telegram_users", {
  id: text("id").primaryKey(),
  telegramId: text("telegram_id").notNull().unique(),
  username: text("username"),
  firstName: text("first_name").notNull(),
  lastName: text("last_name"),
  currency: text("currency").notNull().default("BDT"),
  balance: real("balance").notNull().default(0),
  role: text("role").notNull().default("user"),
  isReseller: boolean("is_reseller").notNull().default(false),
  totalPurchases: integer("total_purchases").notNull().default(0),
  joinedAt: text("joined_at").notNull(),
});

// Orders table
export const orders = pgTable("orders", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  productId: text("product_id").notNull(),
  productType: text("product_type").notNull(),
  amount: real("amount").notNull(),
  currency: text("currency").notNull(),
  status: text("status").notNull().default("pending"),
  createdAt: text("created_at").notNull(),
});

// Deposits table
export const deposits = pgTable("deposits", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  amount: real("amount").notNull(),
  currency: text("currency").notNull(),
  paymentMethod: text("payment_method").notNull(),
  transactionId: text("transaction_id"),
  proofType: text("proof_type").notNull().default("transaction_id"),
  screenshotFileId: text("screenshot_file_id"),
  status: text("status").notNull().default("pending"),
  createdAt: text("created_at").notNull(),
  processedAt: text("processed_at"),
  processedBy: text("processed_by"),
});

// Support tickets table
export const supportTickets = pgTable("support_tickets", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  category: text("category").notNull(),
  message: text("message").notNull(),
  status: text("status").notNull().default("open"),
  createdAt: text("created_at").notNull(),
  resolvedAt: text("resolved_at"),
  adminResponse: text("admin_response"),
});

// Payment gateways table
export const paymentGateways = pgTable("payment_gateways", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  type: text("type").notNull(),
  accountNumber: text("account_number").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  instructions: text("instructions").notNull(),
});

// Pricing table
export const pricing = pgTable("pricing", {
  id: text("id").primaryKey(),
  planType: text("plan_type").notNull().unique(),
  pricePer100kBDT: real("price_per_100k_bdt").notNull(),
  pricePer100kUSD: real("price_per_100k_usd").notNull(),
});

// Settings table (single row)
export const settings = pgTable("settings", {
  id: text("id").primaryKey().default("main"),
  exchangeRate: real("exchange_rate").notNull().default(110),
  welcomeMessage: text("welcome_message").notNull().default("Welcome to AI Tools Store!"),
  supportMessage: text("support_message").notNull().default("Need help?"),
  termsAndConditions: text("terms_and_conditions").default(""),
  resellerPricePerAccount: real("reseller_price_per_account").notNull().default(150),
  downloadCookiesPrice: real("download_cookies_price").notNull().default(599),
  downloadCookiesWarrantyDays: integer("download_cookies_warranty_days").notNull().default(30),
  downloadCookiesThreshold: integer("download_cookies_threshold").notNull().default(50000),
  discountTiers: jsonb("discount_tiers").default([]),
  supportPlatforms: jsonb("support_platforms").default({}),
  adminTelegramId: text("admin_telegram_id").default(""),
  adminUsername: text("admin_username").default(""),
});

// =====================
// ZOD SCHEMA DEFINITIONS (for validation)
// =====================

// Product (Cookie file) schema
export const productSchema = z.object({
  id: z.string(),
  email: z.string(),
  credits: z.number(),
  planType: z.enum(["Premium", "Premium+", "Pro Team", "Essential"]),
  fileName: z.string(),
  fileContent: z.string(),
  status: z.enum(["available", "sold"]),
  soldTo: z.string().nullable(),
  soldAt: z.string().nullable(),
  downloadLimit: z.number().default(100),
  category: z.enum(["regular", "download_cookies"]).default("regular"),
  customPriceBDT: z.number().nullable().optional(),
  customPriceUSD: z.number().nullable().optional(),
});

export type Product = z.infer<typeof productSchema>;
export type InsertProduct = Omit<Product, "id" | "status" | "soldTo" | "soldAt" | "customPriceBDT" | "customPriceUSD">;

// Telegram User schema
export const telegramUserSchema = z.object({
  id: z.string(),
  telegramId: z.string(),
  username: z.string().nullable(),
  firstName: z.string(),
  lastName: z.string().nullable(),
  currency: z.enum(["BDT", "USD"]),
  balance: z.number(),
  role: z.enum(["user", "admin", "superadmin"]),
  isReseller: z.boolean(),
  totalPurchases: z.number(),
  joinedAt: z.string(),
});

export type TelegramUser = z.infer<typeof telegramUserSchema>;
export type InsertTelegramUser = Omit<TelegramUser, "id" | "balance" | "role" | "isReseller" | "totalPurchases" | "joinedAt">;

// Order schema
export const orderSchema = z.object({
  id: z.string(),
  userId: z.string(),
  productId: z.string(),
  productType: z.string(),
  amount: z.number(),
  currency: z.enum(["BDT", "USD"]),
  status: z.enum(["pending", "completed", "refunded"]),
  createdAt: z.string(),
});

export type Order = z.infer<typeof orderSchema>;
export type InsertOrder = Omit<Order, "id" | "status" | "createdAt">;

// Deposit schema
export const depositSchema = z.object({
  id: z.string(),
  userId: z.string(),
  amount: z.number(),
  currency: z.enum(["BDT", "USD"]),
  paymentMethod: z.string(),
  transactionId: z.string().nullable(),
  proofType: z.enum(["transaction_id", "screenshot"]).default("transaction_id"),
  screenshotFileId: z.string().nullable().optional(),
  status: z.enum(["pending", "approved", "rejected"]),
  createdAt: z.string(),
  processedAt: z.string().nullable(),
  processedBy: z.string().nullable(),
});

export type Deposit = z.infer<typeof depositSchema>;
export type InsertDeposit = Omit<Deposit, "id" | "status" | "createdAt" | "processedAt" | "processedBy">;

// Support Ticket schema
export const supportTicketSchema = z.object({
  id: z.string(),
  userId: z.string(),
  category: z.enum([
    "invalid_account",
    "no_ai_credit", 
    "max_device",
    "other"
  ]),
  message: z.string(),
  status: z.enum(["open", "in_progress", "resolved", "closed"]),
  createdAt: z.string(),
  resolvedAt: z.string().nullable(),
  adminResponse: z.string().nullable(),
});

export type SupportTicket = z.infer<typeof supportTicketSchema>;
export type InsertSupportTicket = Omit<SupportTicket, "id" | "status" | "createdAt" | "resolvedAt" | "adminResponse">;

// Payment Gateway schema
export const paymentGatewaySchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.string(),
  accountNumber: z.string(),
  isActive: z.boolean(),
  instructions: z.string(),
});

export type PaymentGateway = z.infer<typeof paymentGatewaySchema>;
export type InsertPaymentGateway = Omit<PaymentGateway, "id">;

// Pricing schema
export const pricingSchema = z.object({
  id: z.string(),
  planType: z.enum(["Premium", "Premium+", "Pro Team", "Essential"]),
  pricePer100kBDT: z.number(),
  pricePer100kUSD: z.number(),
});

export type Pricing = z.infer<typeof pricingSchema>;
export type InsertPricing = Omit<Pricing, "id">;

// Discount tier schema
export const discountTierSchema = z.object({
  id: z.string(),
  minPriceBDT: z.number(),
  discountPercent: z.number(),
  enabled: z.boolean().default(true),
});

export type DiscountTier = z.infer<typeof discountTierSchema>;

// Support platform schema
export const supportPlatformSchema = z.object({
  telegram: z.object({
    enabled: z.boolean().default(false),
    username: z.string().default(""),
  }),
  whatsapp: z.object({
    enabled: z.boolean().default(false),
    number: z.string().default(""),
  }),
  facebook: z.object({
    enabled: z.boolean().default(false),
    link: z.string().default(""),
  }),
});

export type SupportPlatform = z.infer<typeof supportPlatformSchema>;

// Settings schema
export const settingsSchema = z.object({
  exchangeRate: z.number(),
  welcomeMessage: z.string(),
  supportMessage: z.string(),
  termsAndConditions: z.string().default(""),
  resellerPricePerAccount: z.number(),
  downloadCookiesPrice: z.number().default(599),
  downloadCookiesWarrantyDays: z.number().default(30),
  downloadCookiesThreshold: z.number().default(50000),
  discountTiers: z.array(discountTierSchema).default([]),
  supportPlatforms: supportPlatformSchema.default({
    telegram: { enabled: false, username: "" },
    whatsapp: { enabled: false, number: "" },
    facebook: { enabled: false, link: "" },
  }),
  adminTelegramId: z.string().default(""),
  adminUsername: z.string().default(""),
});

export type Settings = z.infer<typeof settingsSchema>;

// Admin User for web panel
export const adminUserSchema = z.object({
  id: z.string(),
  username: z.string(),
  password: z.string(),
  role: z.enum(["admin", "superadmin"]),
});

export type AdminUser = z.infer<typeof adminUserSchema>;
export type InsertAdminUser = Omit<AdminUser, "id">;

// API Response types
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

// Dashboard stats
export interface DashboardStats {
  totalUsers: number;
  totalProducts: number;
  availableProducts: number;
  soldProducts: number;
  totalOrders: number;
  totalRevenueBDT: number;
  totalRevenueUSD: number;
  pendingDeposits: number;
  openTickets: number;
}

// File upload response
export interface FileUploadResult {
  success: boolean;
  parsed: number;
  failed: number;
  errors: string[];
}

// Legacy exports for compatibility
export const users = {} as any;
export const insertUserSchema = z.object({
  username: z.string(),
  password: z.string(),
});
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = { id: string; username: string; password: string };
