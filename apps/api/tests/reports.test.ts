import crypto from "node:crypto";
import request from "supertest";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { profit, safePercent } from "@inema/domain";
import { createApp } from "../src/app.js";
import { createDb } from "../src/db/client.js";
import { ingredients, products, productTiers, productionBatchItems, productionBatchOutputs, productionBatches, recipeItems, recipes, sales } from "../src/db/schema.js";
import { exportReport } from "../src/services/reports.js";

function appFor(role: "admin" | "worker" | "alimentation") {
  const user = { id: 1, phone: "0788123456", role, active: true };
  return createApp("http://localhost:3000", {
    sessionSecret: "test-session-secret-that-is-at-least-32-chars",
    production: false,
    login: async () => ({ token: JSON.stringify(user), user })
  });
}

async function agentFor(role: "admin" | "worker" | "alimentation") {
  const app = appFor(role);
  const agent = request.agent(app);
  await agent.post("/api/v1/auth/login").send({ phone: "0788123456", pin: "2468" });
  return agent;
}

describe("reports", () => {
  it("uses shared safe-profit calculations", () => {
    expect(profit("100", "40").grossProfit.toString()).toBe("60");
    expect(profit("0", "40").marginPct).toBeNull();
    expect(safePercent("40", "0")).toBeNull();
  });

  it("returns 403 for non-admin report routes", async () => {
    for (const role of ["worker", "alimentation"] as const) {
      const agent = await agentFor(role);
      expect((await agent.get("/api/v1/reports/summary?from=2026-11-22&to=2026-11-22")).status).toBe(403);
      expect((await agent.get("/api/v1/reports/by-product?from=2026-11-22&to=2026-11-22")).status).toBe(403);
      expect((await agent.get("/api/v1/reports/export?format=json&from=2026-11-22&to=2026-11-22")).status).toBe(403);
    }
  });
});

const testUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testUrl)("Task 10 reporting database integration", () => {
  it("computes revenue, cost, wastage and exports from seeded-style rows", async () => {
    if (!testUrl) throw new Error("TEST_DATABASE_URL is required");
    const { db, client } = createDb(testUrl);
    const suffix = crypto.randomUUID();
    let tierId = -1;
    let batchId = -1;
    let recipeId = -1;
    let productId = -1;
    let ingredientId = -1;

    try {
      const [ingredient] = await db.insert(ingredients).values({ name: `Report Ingredient ${suffix}`, baseUnit: "gram", purchaseUnitType: "kg", baseQtyPerPurchaseUnit: "1000", purchasePriceRwf: "1000", unitCostRwf: "1", currentStock: "1000" }).returning();
      ingredientId = ingredient.id;
      const [product] = await db.insert(products).values({ name: `Report Product ${suffix}` }).returning();
      productId = product.id;
      const [tier] = await db.insert(productTiers).values({ productId: product.id, label: `Report Tier ${suffix}`, priceRwf: "150", effectiveDate: "2026-11-22" }).returning();
      tierId = tier.id;
      const [recipe] = await db.insert(recipes).values({ productId: product.id, name: `Report Recipe ${suffix}`, overheadCostRwf: "0", baseRecipeUnits: 10 }).returning();
      recipeId = recipe.id;
      await db.insert(recipeItems).values({ recipeId: recipe.id, ingredientId: ingredient.id, qtyBase: "100", overrideUnitCostRwf: null });
      const [batch] = await db.insert(productionBatches).values({ batchDate: "2026-11-22", recipeId: recipe.id, productId: product.id, mode: "default", ingredientCostRwf: "100", overheadCostRwf: "0", totalProductionCostRwf: "100", costComplete: true }).returning();
      batchId = batch.id;
      await db.insert(productionBatchItems).values({ batchId: batch.id, ingredientId: ingredient.id, qtyBase: "100", unitCostRwfSnapshot: "1", lineCostRwfSnapshot: "100" });
      await db.insert(productionBatchOutputs).values({ batchId: batch.id, tierId: tier.id, units: 10 });
      await db.insert(sales).values({ saleDate: "2026-11-22", tierId: tier.id, unitsSold: 4, unitPriceRwf: "150", totalRevenueRwf: "600", paymentMethod: "cash" });

      const report = await import("../src/services/reports.js").then(({ summary }) => summary(db, "2026-11-22", "2026-11-22"));
      expect(report.revenue).toBe("600.00");
      expect(report.productionCost).toBe("40.00");
      expect(report.wastageImpact).toBe("60.00");
      expect(report.grossProfit).toBe("560.00");
      expect(report.marginPct).toBe("93.33");
      expect(report.costToRevenuePct).toBe("6.67");

      const exported = await exportReport(db, "2026-11-22", "2026-11-22");
      expect(exported.products).toHaveLength(1);
      expect(exported.tiers[0].unsoldUnits).toBe(6);
      expect(exported.ingredients[0].sharePct).toBe("100.00");
    } finally {
      await db.delete(sales).where(eq(sales.tierId, tierId));
      await db.delete(productionBatchItems).where(eq(productionBatchItems.batchId, batchId));
      await db.delete(productionBatchOutputs).where(eq(productionBatchOutputs.batchId, batchId));
      await db.delete(productionBatches).where(eq(productionBatches.id, batchId));
      await db.delete(recipeItems).where(eq(recipeItems.recipeId, recipeId));
      await db.delete(recipes).where(eq(recipes.name, `Report Recipe ${suffix}`));
      await db.delete(productTiers).where(eq(productTiers.id, tierId));
      await db.delete(products).where(eq(products.id, productId));
      await db.delete(ingredients).where(eq(ingredients.id, ingredientId));
      await client.end();
    }
  });
});
