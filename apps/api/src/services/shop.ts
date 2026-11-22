import { Decimal } from "decimal.js";
import { and, eq } from "drizzle-orm";
import type { createDb } from "../db/client.js";
import { auditLog, productTiers, sales, shopReconciliations, shopStock, shopTransfers } from "../db/schema.js";

type Db = ReturnType<typeof createDb>["db"];

type SalesRow = {
  tierId: number;
  unitsSold: number;
  paymentMethod: "cash" | "momo" | "credit";
};

type EndOfDayRow = {
  tierId: number;
  unsoldUnits?: number;
  leftoverUnits?: number;
  wastageUnits?: number;
};

export function calculateTransferRevenue(unitsSold: number | string, unitPriceRwf: number | string): string {
  return new Decimal(unitsSold).times(new Decimal(unitPriceRwf)).toString();
}

export function calculateShopBalance(sent: number | string, sold: number | string, unsoldOrWasted: number | string): string {
  return new Decimal(sent).minus(new Decimal(sold)).minus(new Decimal(unsoldOrWasted)).toString();
}

export function calculateReconciliation(expectedRwf: number | string, countedCashRwf: number | string, countedMomoRwf: number | string) {
  const expected = new Decimal(expectedRwf);
  const counted = new Decimal(countedCashRwf).plus(new Decimal(countedMomoRwf));
  return { expected: expected.toString(), counted: counted.toString(), variance: counted.minus(expected).toString() };
}

export async function getShopSales(db: Db, saleDate: string) {
  if (!db) return [];
  return db.select().from(sales).where(eq(sales.saleDate, saleDate));
}

export async function replaceShopSales(db: Db, saleDate: string, rows: SalesRow[], actorUserId: number) {
  if (!db) return rows.map((row) => ({ saleDate, tierId: row.tierId, unitsSold: row.unitsSold, paymentMethod: row.paymentMethod, unitPriceRwf: "0", totalRevenueRwf: "0", actorUserId }));
  return db.transaction(async (tx) => {
    const previousRows = await tx.select({ tierId: sales.tierId, unitsSold: sales.unitsSold }).from(sales).where(eq(sales.saleDate, saleDate));
    await tx.delete(sales).where(eq(sales.saleDate, saleDate));
    const values = [];
    for (const row of rows) {
      const [tier] = await tx.select().from(productTiers).where(eq(productTiers.id, row.tierId));
      if (!tier) throw Object.assign(new Error("Tier not found"), { code: "NOT_FOUND", status: 404 });
      if (tier.priceRwf === null) throw Object.assign(new Error("price missing"), { code: "CONFLICT", status: 409 });
      const unitPrice = new Decimal(tier.priceRwf);
      values.push({
        saleDate,
        tierId: row.tierId,
        unitsSold: row.unitsSold,
        unitPriceRwf: unitPrice.toString(),
        totalRevenueRwf: unitPrice.times(row.unitsSold).toString(),
        paymentMethod: row.paymentMethod,
        actorUserId
      });
    }

    const inserted = values.length ? await tx.insert(sales).values(values).returning() : [];
    const previousByTier = new Map<number, number>();
    for (const row of previousRows) previousByTier.set(row.tierId, (previousByTier.get(row.tierId) ?? 0) + row.unitsSold);
    const nextByTier = new Map<number, number>();
    for (const row of rows) nextByTier.set(row.tierId, (nextByTier.get(row.tierId) ?? 0) + row.unitsSold);
    const affectedTiers = new Set([...previousByTier.keys(), ...nextByTier.keys()]);
    for (const tierId of affectedTiers) {
      const [stock] = await tx.select().from(shopStock).where(eq(shopStock.tierId, tierId));
      if (stock) {
        const oldUnits = previousByTier.get(tierId) ?? 0;
        const nextUnits = nextByTier.get(tierId) ?? 0;
        await tx.update(shopStock).set({
          unitsAvailable: stock.unitsAvailable + oldUnits - nextUnits,
          unitsSold: stock.unitsSold - oldUnits + nextUnits,
          actorUserId,
          updatedAt: new Date()
        }).where(eq(shopStock.id, stock.id));
      }
    }
    await tx.insert(auditLog).values({
      actorUserId,
      action: "shop_sales.saved",
      entityType: "sales",
      entityId: null,
      details: { saleDate, rowCount: rows.length }
    });
    return inserted;
  });
}

export async function getShopBalance(db: Db, productTierId: number) {
  if (!db) return { sent: 0, sold: 0, unsoldOrWasted: 0, balance: 0 };
  const sentRows = await db.select({ unitsSent: shopTransfers.unitsSent }).from(shopTransfers).where(and(eq(shopTransfers.tierId, productTierId), eq(shopTransfers.status, "confirmed")));
  const saleRows = await db.select({ unitsSold: sales.unitsSold }).from(sales).where(eq(sales.tierId, productTierId));
  const [stock] = await db.select().from(shopStock).where(eq(shopStock.tierId, productTierId));
  const sentTotal = sentRows.reduce((total, row) => total + row.unitsSent, 0);
  const soldTotal = saleRows.reduce((total, row) => total + row.unitsSold, 0);
  const unsoldOrWasted = (stock?.unsoldUnits ?? 0) + (stock?.wastedUnits ?? 0);
  return {
    sent: sentTotal,
    sold: soldTotal,
    unsoldOrWasted,
    balance: Number(calculateShopBalance(sentTotal, soldTotal, unsoldOrWasted))
  };
}

export async function reconcile(db: Db, saleDate: string) {
  if (!db) return { expected: "0", counted: "0", variance: "0" };
  const rows = await db.select().from(sales).where(eq(sales.saleDate, saleDate));
  const expected = rows.reduce((total, row) => total.plus(row.totalRevenueRwf), new Decimal("0"));
  const [row] = await db.select().from(shopReconciliations).where(eq(shopReconciliations.reconciliationDate, saleDate));
  if (!row) return { expected: expected.toString(), counted: "0", variance: new Decimal("0").minus(expected).toString() };
  const counted = new Decimal(row.countedCashRwf).plus(row.countedMomoRwf);
  return { expected: expected.toString(), counted: counted.toString(), variance: counted.minus(expected).toString() };
}

export async function endOfDay(db: Db, input: {
  date: string;
  countedCashRwf: number | string;
  countedMomoRwf: number | string;
  reason?: string;
  rows: EndOfDayRow[];
  actorUserId: number;
}) {
  if (!db) {
    const reconciliation = calculateReconciliation("0", input.countedCashRwf, input.countedMomoRwf);
    return { reconciliation: null, expected: reconciliation.expected, counted: reconciliation.counted, variance: reconciliation.variance, counts: input.rows };
  }
  return db.transaction(async (tx) => {
    const salesRows = await tx.select().from(sales).where(eq(sales.saleDate, input.date));
    const expected = salesRows.reduce((total, row) => total.plus(row.totalRevenueRwf), new Decimal("0"));
    const reconciliation = calculateReconciliation(expected.toString(), input.countedCashRwf, input.countedMomoRwf);

    const [saved] = await tx.insert(shopReconciliations).values({
      reconciliationDate: input.date,
      countedCashRwf: new Decimal(input.countedCashRwf).toString(),
      countedMomoRwf: new Decimal(input.countedMomoRwf).toString(),
      expectedRwf: reconciliation.expected,
      varianceRwf: reconciliation.variance,
      reason: input.reason ?? null,
      signedOffByUserId: input.actorUserId,
      actorUserId: input.actorUserId
    }).onConflictDoUpdate({
      target: shopReconciliations.reconciliationDate,
      set: {
        countedCashRwf: new Decimal(input.countedCashRwf).toString(),
        countedMomoRwf: new Decimal(input.countedMomoRwf).toString(),
        expectedRwf: reconciliation.expected,
        varianceRwf: reconciliation.variance,
        reason: input.reason ?? null,
        signedOffByUserId: input.actorUserId,
        actorUserId: input.actorUserId
      }
    }).returning();

    for (const row of input.rows) {
      const unsold = row.unsoldUnits ?? 0;
      const leftover = row.leftoverUnits ?? 0;
      const wastage = row.wastageUnits ?? 0;
      const [existing] = await tx.select().from(shopStock).where(eq(shopStock.tierId, row.tierId));
      if (existing) {
        const removed = unsold + wastage;
        await tx.update(shopStock).set({
          unitsAvailable: Math.max(0, existing.unitsAvailable - removed),
          unsoldUnits: existing.unsoldUnits + unsold,
          wastedUnits: existing.wastedUnits + wastage,
          actorUserId: input.actorUserId,
          updatedAt: new Date()
        }).where(eq(shopStock.id, existing.id));
      }
    }

    await tx.insert(auditLog).values({
      actorUserId: input.actorUserId,
      action: "shop.end_of_day",
      entityType: "shop_reconciliation",
      entityId: saved.id,
      details: {
        date: input.date,
        countedCashRwf: reconciliation.counted,
        countedMomoRwf: new Decimal(input.countedMomoRwf).toString(),
        expectedRwf: reconciliation.expected,
        varianceRwf: reconciliation.variance,
        reason: input.reason ?? null,
        counts: input.rows.map((row) => ({
          tierId: row.tierId,
          unsoldUnits: row.unsoldUnits ?? 0,
          leftoverUnits: row.leftoverUnits ?? 0,
          wastageUnits: row.wastageUnits ?? 0
        }))
      }
    });

    return {
      reconciliation: saved,
      expected: reconciliation.expected,
      counted: reconciliation.counted,
      variance: reconciliation.variance,
      counts: input.rows
    };
  });
}

export const getDailyShopSales = getShopSales;
export const replaceDailyShopSales = replaceShopSales;
