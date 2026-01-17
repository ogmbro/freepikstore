import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import multer from "multer";
import { storage } from "./storage";
import type { InsertProduct, FileUploadResult } from "@shared/schema";

const upload = multer({ storage: multer.memoryStorage() });

type PlanType = "Premium" | "Premium+" | "Pro Team" | "Essential";

function parseFileName(fileName: string): { email: string; credits: number; planType: PlanType } | null {
  const emailMatch = fileName.match(/\[([^\]]+@[^\]]+)\]/);
  const creditsMatch = fileName.match(/Credits\[(\d+)\]/i);
  const planMatch = fileName.match(/Plan\[(Premium\+?|Pro Team|Pro|Teams|Essential)\]/i);

  if (!emailMatch || !creditsMatch || !planMatch) {
    return null;
  }

  let planType: PlanType;
  const rawPlan = planMatch[1].toLowerCase();
  if (rawPlan === "pro" || rawPlan === "teams") {
    planType = "Pro Team";
  } else {
    planType = planMatch[1] as PlanType;
  }
  if (planType.toLowerCase() === "premium+") {
    planType = "Premium+";
  } else if (planType.toLowerCase() === "premium") {
    planType = "Premium";
  } else if (planType.toLowerCase() === "pro team") {
    planType = "Pro Team";
  } else if (planType.toLowerCase() === "essential") {
    planType = "Essential";
  }

  return {
    email: emailMatch[1],
    credits: parseInt(creditsMatch[1], 10),
    planType,
  };
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  app.get("/api/dashboard/stats", async (req: Request, res: Response) => {
    try {
      const stats = await storage.getDashboardStats();
      res.json(stats);
    } catch (error) {
      res.status(500).json({ error: "Failed to get stats" });
    }
  });

  app.get("/api/products", async (req: Request, res: Response) => {
    try {
      const products = await storage.getProducts();
      res.json(products);
    } catch (error) {
      res.status(500).json({ error: "Failed to get products" });
    }
  });

  app.post("/api/products/upload", upload.array("files"), async (req: Request, res: Response) => {
    try {
      const files = req.files as Express.Multer.File[];
      if (!files || files.length === 0) {
        return res.status(400).json({ error: "No files uploaded" });
      }

      const result: FileUploadResult = { success: true, parsed: 0, failed: 0, errors: [] };
      const productsToCreate: InsertProduct[] = [];

      const settings = await storage.getSettings();
      const threshold = settings.downloadCookiesThreshold || 50000;

      for (const file of files) {
        const parsed = parseFileName(file.originalname);
        if (parsed) {
          const category = parsed.credits < threshold ? "download_cookies" : "regular";
          productsToCreate.push({
            email: parsed.email,
            credits: parsed.credits,
            planType: parsed.planType,
            fileName: file.originalname,
            fileContent: file.buffer.toString("utf-8"),
            downloadLimit: 100,
            category,
          });
          result.parsed++;
        } else {
          result.failed++;
          result.errors.push(`Failed to parse: ${file.originalname}`);
        }
      }

      if (productsToCreate.length > 0) {
        await storage.createProducts(productsToCreate);
      }

      res.json(result);
    } catch (error) {
      res.status(500).json({ error: "Failed to upload products" });
    }
  });

  app.post("/api/products/single", async (req: Request, res: Response) => {
    try {
      const { fileName, content } = req.body;
      if (!fileName || !content) {
        return res.status(400).json({ error: "Missing fileName or content" });
      }

      const parsed = parseFileName(fileName);
      if (!parsed) {
        return res.status(400).json({ error: "Invalid file name format" });
      }

      const settings = await storage.getSettings();
      const threshold = settings.downloadCookiesThreshold || 50000;
      const category = parsed.credits < threshold ? "download_cookies" : "regular";
      const product = await storage.createProduct({
        email: parsed.email,
        credits: parsed.credits,
        planType: parsed.planType,
        fileName,
        fileContent: content,
        downloadLimit: 100,
        category,
      });

      res.json(product);
    } catch (error) {
      res.status(500).json({ error: "Failed to create product" });
    }
  });

  app.delete("/api/products/:id", async (req: Request, res: Response) => {
    try {
      const deleted = await storage.deleteProduct(req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: "Product not found" });
      }
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to delete product" });
    }
  });

  app.patch("/api/products/:id/price", async (req: Request, res: Response) => {
    try {
      const { customPriceBDT, customPriceUSD } = req.body;
      const updates: Partial<{ customPriceBDT: number | null; customPriceUSD: number | null }> = {};
      
      if (customPriceBDT !== undefined) {
        updates.customPriceBDT = typeof customPriceBDT === 'number' ? customPriceBDT : null;
      }
      if (customPriceUSD !== undefined) {
        updates.customPriceUSD = typeof customPriceUSD === 'number' ? customPriceUSD : null;
      }
      
      const product = await storage.updateProduct(req.params.id, updates);
      if (!product) {
        return res.status(404).json({ error: "Product not found" });
      }
      res.json(product);
    } catch (error) {
      res.status(500).json({ error: "Failed to update product price" });
    }
  });

  app.get("/api/users", async (req: Request, res: Response) => {
    try {
      const users = await storage.getUsers();
      res.json(users);
    } catch (error) {
      res.status(500).json({ error: "Failed to get users" });
    }
  });

  app.patch("/api/users/:id/role", async (req: Request, res: Response) => {
    try {
      const { role } = req.body;
      if (!["user", "admin", "superadmin"].includes(role)) {
        return res.status(400).json({ error: "Invalid role" });
      }
      const user = await storage.updateUser(req.params.id, { role });
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      res.json(user);
    } catch (error) {
      res.status(500).json({ error: "Failed to update user role" });
    }
  });

  app.patch("/api/users/:id/balance", async (req: Request, res: Response) => {
    try {
      const { amount } = req.body;
      const user = await storage.getUser(req.params.id);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      const updated = await storage.updateUser(req.params.id, {
        balance: user.balance + amount,
      });
      res.json(updated);
    } catch (error) {
      res.status(500).json({ error: "Failed to update balance" });
    }
  });

  app.patch("/api/users/:id/reseller", async (req: Request, res: Response) => {
    try {
      const { isReseller } = req.body;
      const user = await storage.updateUser(req.params.id, { isReseller });
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      res.json(user);
    } catch (error) {
      res.status(500).json({ error: "Failed to update reseller status" });
    }
  });

  app.get("/api/deposits", async (req: Request, res: Response) => {
    try {
      const deposits = await storage.getDeposits();
      res.json(deposits);
    } catch (error) {
      res.status(500).json({ error: "Failed to get deposits" });
    }
  });

  app.patch("/api/deposits/:id/approve", async (req: Request, res: Response) => {
    try {
      const deposit = await storage.getDeposits().then((d) => d.find((x) => x.id === req.params.id));
      if (!deposit) {
        return res.status(404).json({ error: "Deposit not found" });
      }

      const user = await storage.getUser(deposit.userId);
      if (user) {
        await storage.updateUser(user.id, {
          balance: user.balance + deposit.amount,
        });
      }

      const updated = await storage.updateDeposit(req.params.id, {
        status: "approved",
        processedAt: new Date().toISOString(),
      });
      res.json(updated);
    } catch (error) {
      res.status(500).json({ error: "Failed to approve deposit" });
    }
  });

  app.patch("/api/deposits/:id/reject", async (req: Request, res: Response) => {
    try {
      const updated = await storage.updateDeposit(req.params.id, {
        status: "rejected",
        processedAt: new Date().toISOString(),
      });
      if (!updated) {
        return res.status(404).json({ error: "Deposit not found" });
      }
      res.json(updated);
    } catch (error) {
      res.status(500).json({ error: "Failed to reject deposit" });
    }
  });

  app.get("/api/tickets", async (req: Request, res: Response) => {
    try {
      const tickets = await storage.getTickets();
      res.json(tickets);
    } catch (error) {
      res.status(500).json({ error: "Failed to get tickets" });
    }
  });

  app.patch("/api/tickets/:id/respond", async (req: Request, res: Response) => {
    try {
      const { response, status } = req.body;
      const updated = await storage.updateTicket(req.params.id, {
        adminResponse: response,
        status,
        resolvedAt: status === "resolved" ? new Date().toISOString() : null,
      });
      if (!updated) {
        return res.status(404).json({ error: "Ticket not found" });
      }
      res.json(updated);
    } catch (error) {
      res.status(500).json({ error: "Failed to respond to ticket" });
    }
  });

  app.get("/api/payment-gateways", async (req: Request, res: Response) => {
    try {
      const gateways = await storage.getPaymentGateways();
      res.json(gateways);
    } catch (error) {
      res.status(500).json({ error: "Failed to get payment gateways" });
    }
  });

  app.post("/api/payment-gateways", async (req: Request, res: Response) => {
    try {
      const gateway = await storage.createPaymentGateway(req.body);
      res.json(gateway);
    } catch (error) {
      res.status(500).json({ error: "Failed to create payment gateway" });
    }
  });

  app.put("/api/payment-gateways/:id", async (req: Request, res: Response) => {
    try {
      const updated = await storage.updatePaymentGateway(req.params.id, req.body);
      if (!updated) {
        return res.status(404).json({ error: "Payment gateway not found" });
      }
      res.json(updated);
    } catch (error) {
      res.status(500).json({ error: "Failed to update payment gateway" });
    }
  });

  app.patch("/api/payment-gateways/:id/toggle", async (req: Request, res: Response) => {
    try {
      const { isActive } = req.body;
      const updated = await storage.updatePaymentGateway(req.params.id, { isActive });
      if (!updated) {
        return res.status(404).json({ error: "Payment gateway not found" });
      }
      res.json(updated);
    } catch (error) {
      res.status(500).json({ error: "Failed to toggle payment gateway" });
    }
  });

  app.delete("/api/payment-gateways/:id", async (req: Request, res: Response) => {
    try {
      const deleted = await storage.deletePaymentGateway(req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: "Payment gateway not found" });
      }
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to delete payment gateway" });
    }
  });

  app.get("/api/pricing", async (req: Request, res: Response) => {
    try {
      const pricing = await storage.getPricing();
      res.json(pricing);
    } catch (error) {
      res.status(500).json({ error: "Failed to get pricing" });
    }
  });

  app.put("/api/pricing", async (req: Request, res: Response) => {
    try {
      const { 
        pricing, 
        exchangeRate, 
        downloadCookiesPrice, 
        downloadCookiesWarrantyDays,
        downloadCookiesThreshold,
        discountTiers 
      } = req.body;
      const updatedPricing = await storage.updatePricing(pricing);
      const settingsUpdates: any = {};
      if (exchangeRate !== undefined) {
        settingsUpdates.exchangeRate = exchangeRate;
      }
      if (downloadCookiesPrice !== undefined) {
        settingsUpdates.downloadCookiesPrice = downloadCookiesPrice;
      }
      if (downloadCookiesWarrantyDays !== undefined) {
        settingsUpdates.downloadCookiesWarrantyDays = downloadCookiesWarrantyDays;
      }
      if (downloadCookiesThreshold !== undefined) {
        settingsUpdates.downloadCookiesThreshold = downloadCookiesThreshold;
      }
      if (discountTiers !== undefined) {
        settingsUpdates.discountTiers = discountTiers;
      }
      if (Object.keys(settingsUpdates).length > 0) {
        await storage.updateSettings(settingsUpdates);
      }
      res.json(updatedPricing);
    } catch (error) {
      res.status(500).json({ error: "Failed to update pricing" });
    }
  });

  app.get("/api/settings", async (req: Request, res: Response) => {
    try {
      const settings = await storage.getSettings();
      res.json(settings);
    } catch (error) {
      res.status(500).json({ error: "Failed to get settings" });
    }
  });

  app.put("/api/settings", async (req: Request, res: Response) => {
    try {
      const updated = await storage.updateSettings(req.body);
      res.json(updated);
    } catch (error) {
      res.status(500).json({ error: "Failed to update settings" });
    }
  });

  return httpServer;
}
