import { eq } from "drizzle-orm";
import type { createDb } from "../db/client.js";
import { auditLog, batchTemplateItems, batchTemplateOutputs, batchTemplates } from "../db/schema.js";

type Db = ReturnType<typeof createDb>["db"];
type TransactionDb = Parameters<Parameters<Db["transaction"]>[0]>[0];
type TemplateDb = Db | TransactionDb;

export type TemplateInput = {
  name: string;
  overheadCostRwf?: string;
  lines: Array<{ ingredientId: number; qtyBase: string; note?: string }>;
  outputs: Array<{ productId: number; units: number }>;
};

function notFound() {
  return Object.assign(new Error("Template not found"), { code: "NOT_FOUND", status: 404 });
}

function conflict(message: string) {
  return Object.assign(new Error(message), { code: "CONFLICT", status: 409 });
}

async function assemble(db: TemplateDb, rows: Array<{ id: number }>) {
  if (!rows.length) return [];
  const [lines, outputs] = await Promise.all([
    db.select().from(batchTemplateItems),
    db.select().from(batchTemplateOutputs)
  ]);
  return rows.map((row) => ({
    ...row,
    lines: lines.filter((line) => line.templateId === row.id).map((line) => ({
      ingredientId: line.ingredientId, qtyBase: line.qtyBase, note: line.note
    })),
    outputs: outputs.filter((output) => output.templateId === row.id).map((output) => ({
      productId: output.productId, units: output.units
    }))
  }));
}

export async function listTemplates(db: Db) {
  return assemble(db, await db.select().from(batchTemplates));
}

export async function getTemplate(db: TemplateDb, id: number) {
  const [row] = await db.select().from(batchTemplates).where(eq(batchTemplates.id, id));
  if (!row) throw notFound();
  const [template] = await assemble(db, [row]);
  return template;
}

async function writeChildren(db: TemplateDb, templateId: number, input: TemplateInput, actorUserId: number | null) {
  if (input.lines.length) {
    await db.insert(batchTemplateItems).values(input.lines.map((line) => ({
      templateId, ingredientId: line.ingredientId, qtyBase: line.qtyBase, note: line.note ?? null, actorUserId
    })));
  }
  await db.insert(batchTemplateOutputs).values(input.outputs.map((output) => ({
    templateId, productId: output.productId, units: output.units, actorUserId
  })));
}

export async function createTemplate(db: Db, input: TemplateInput, actorUserId: number | null = null) {
  try {
    return await db.transaction(async (tx) => {
      const [created] = await tx.insert(batchTemplates).values({
        name: input.name, overheadCostRwf: input.overheadCostRwf ?? "0", actorUserId
      }).returning();
      await writeChildren(tx, created.id, input, actorUserId);
      await tx.insert(auditLog).values({ actorUserId, action: "template.create", entityType: "batch_templates", entityId: created.id, details: { name: created.name } });
      return getTemplate(tx, created.id);
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: unknown }).code === "23505") {
      throw conflict("Template name already in use");
    }
    throw error;
  }
}

export async function updateTemplate(db: Db, id: number, input: TemplateInput, actorUserId: number | null = null) {
  const [current] = await db.select().from(batchTemplates).where(eq(batchTemplates.id, id));
  if (!current) throw notFound();
  try {
    return await db.transaction(async (tx) => {
      await tx.update(batchTemplates).set({
        name: input.name,
        ...(input.overheadCostRwf === undefined ? {} : { overheadCostRwf: input.overheadCostRwf })
      }).where(eq(batchTemplates.id, id));
      await tx.delete(batchTemplateItems).where(eq(batchTemplateItems.templateId, id));
      await tx.delete(batchTemplateOutputs).where(eq(batchTemplateOutputs.templateId, id));
      await writeChildren(tx, id, input, actorUserId);
      await tx.insert(auditLog).values({ actorUserId, action: "template.update", entityType: "batch_templates", entityId: id, details: { name: input.name } });
      return getTemplate(tx, id);
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: unknown }).code === "23505") {
      throw conflict("Template name already in use");
    }
    throw error;
  }
}

export async function deleteTemplate(db: Db, id: number, actorUserId: number | null = null) {
  const [deleted] = await db.delete(batchTemplates).where(eq(batchTemplates.id, id)).returning();
  if (!deleted) throw notFound();
  await db.insert(auditLog).values({ actorUserId, action: "template.delete", entityType: "batch_templates", entityId: id, details: { name: deleted.name } });
  return deleted;
}
