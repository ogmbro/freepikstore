import * as fs from "fs";
import * as path from "path";
import { db } from "./db";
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

const DATA_DIR = "./data";

function readJsonFile<T>(filePath: string, defaultValue: T): T {
  try {
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, "utf-8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error(`Error reading ${filePath}:`, error);
  }
  return defaultValue;
}

async function migrateData() {
  console.log("Starting data migration from JSON files to PostgreSQL...");

  const productsData = readJsonFile<any[]>(path.join(DATA_DIR, "products.json"), []);
  const usersData = readJsonFile<any[]>(path.join(DATA_DIR, "users.json"), []);
  const ordersData = readJsonFile<any[]>(path.join(DATA_DIR, "orders.json"), []);
  const depositsData = readJsonFile<any[]>(path.join(DATA_DIR, "deposits.json"), []);
  const ticketsData = readJsonFile<any[]>(path.join(DATA_DIR, "tickets.json"), []);
  const gatewaysData = readJsonFile<any[]>(path.join(DATA_DIR, "gateways.json"), []);
  const pricingData = readJsonFile<any[]>(path.join(DATA_DIR, "pricing.json"), []);
  const settingsData = readJsonFile<any>(path.join(DATA_DIR, "settings.json"), null);

  try {
    if (productsData.length > 0) {
      console.log(`Migrating ${productsData.length} products...`);
      for (const p of productsData) {
        await db.insert(products).values({
          id: p.id,
          email: p.email,
          credits: p.credits,
          planType: p.planType,
          fileName: p.fileName,
          fileContent: p.fileContent,
          status: p.status,
          soldTo: p.soldTo || null,
          soldAt: p.soldAt || null,
          downloadLimit: p.downloadLimit || 100,
          category: p.category || "regular",
          customPriceBDT: p.customPriceBDT || null,
          customPriceUSD: p.customPriceUSD || null,
        }).onConflictDoNothing();
      }
      console.log("Products migrated.");
    }

    if (usersData.length > 0) {
      console.log(`Migrating ${usersData.length} users...`);
      for (const u of usersData) {
        await db.insert(telegramUsers).values({
          id: u.id,
          telegramId: u.telegramId,
          username: u.username || null,
          firstName: u.firstName,
          lastName: u.lastName || null,
          currency: u.currency,
          balance: u.balance,
          role: u.role,
          isReseller: u.isReseller,
          totalPurchases: u.totalPurchases,
          joinedAt: u.joinedAt,
        }).onConflictDoNothing();
      }
      console.log("Users migrated.");
    }

    if (ordersData.length > 0) {
      console.log(`Migrating ${ordersData.length} orders...`);
      for (const o of ordersData) {
        await db.insert(orders).values({
          id: o.id,
          userId: o.userId,
          productId: o.productId,
          productType: o.productType,
          amount: o.amount,
          currency: o.currency,
          status: o.status,
          createdAt: o.createdAt,
        }).onConflictDoNothing();
      }
      console.log("Orders migrated.");
    }

    if (depositsData.length > 0) {
      console.log(`Migrating ${depositsData.length} deposits...`);
      for (const d of depositsData) {
        await db.insert(deposits).values({
          id: d.id,
          userId: d.userId,
          amount: d.amount,
          currency: d.currency,
          paymentMethod: d.paymentMethod,
          transactionId: d.transactionId || null,
          proofType: d.proofType || "transaction_id",
          screenshotFileId: d.screenshotFileId || null,
          status: d.status,
          createdAt: d.createdAt,
          processedAt: d.processedAt || null,
          processedBy: d.processedBy || null,
        }).onConflictDoNothing();
      }
      console.log("Deposits migrated.");
    }

    if (ticketsData.length > 0) {
      console.log(`Migrating ${ticketsData.length} tickets...`);
      for (const t of ticketsData) {
        await db.insert(supportTickets).values({
          id: t.id,
          userId: t.userId,
          category: t.category,
          message: t.message,
          status: t.status,
          createdAt: t.createdAt,
          resolvedAt: t.resolvedAt || null,
          adminResponse: t.adminResponse || null,
        }).onConflictDoNothing();
      }
      console.log("Tickets migrated.");
    }

    if (gatewaysData.length > 0) {
      console.log(`Migrating ${gatewaysData.length} payment gateways...`);
      for (const g of gatewaysData) {
        await db.insert(paymentGateways).values({
          id: g.id,
          name: g.name,
          type: g.type,
          accountNumber: g.accountNumber,
          isActive: g.isActive,
          instructions: g.instructions,
        }).onConflictDoNothing();
      }
      console.log("Payment gateways migrated.");
    }

    if (pricingData.length > 0) {
      console.log(`Migrating ${pricingData.length} pricing records...`);
      for (const p of pricingData) {
        await db.insert(pricing).values({
          id: p.id,
          planType: p.planType,
          pricePer100kBDT: p.pricePer100kBDT,
          pricePer100kUSD: p.pricePer100kUSD,
        }).onConflictDoNothing();
      }
      console.log("Pricing migrated.");
    }

    if (settingsData) {
      console.log("Migrating settings...");
      await db.insert(settings).values({
        id: "main",
        exchangeRate: settingsData.exchangeRate || 110,
        welcomeMessage: settingsData.welcomeMessage || "Welcome!",
        supportMessage: settingsData.supportMessage || "Need help?",
        termsAndConditions: settingsData.termsAndConditions || "",
        resellerPricePerAccount: settingsData.resellerPricePerAccount || 150,
        downloadCookiesPrice: settingsData.downloadCookiesPrice || 599,
        downloadCookiesWarrantyDays: settingsData.downloadCookiesWarrantyDays || 30,
        downloadCookiesThreshold: settingsData.downloadCookiesThreshold || 50000,
        discountTiers: settingsData.discountTiers || [],
        supportPlatforms: settingsData.supportPlatforms || {},
        adminTelegramId: settingsData.adminTelegramId || "",
        adminUsername: settingsData.adminUsername || "",
      }).onConflictDoNothing();
      console.log("Settings migrated.");
    }

    console.log("Data migration complete!");
  } catch (error) {
    console.error("Migration error:", error);
    process.exit(1);
  }

  process.exit(0);
}

migrateData();
