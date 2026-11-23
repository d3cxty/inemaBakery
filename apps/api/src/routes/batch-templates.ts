import { Router } from "express";
import { z } from "zod";
import { batchTemplateWriteSchema } from "@inema/domain";
import type { createDb } from "../db/client.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { createTemplate, deleteTemplate, getTemplate, listTemplates, updateTemplate } from "../services/batch-templates.js";

const empty = z.object({});
const idSchema = z.object({ body: empty, params: z.object({ id: z.coerce.number().int().positive() }), query: empty });
const writeSchema = z.object({
  body: batchTemplateWriteSchema,
  params: empty,
  query: empty
});
const updateSchema = z.object({
  body: batchTemplateWriteSchema,
  params: z.object({ id: z.coerce.number().int().positive() }),
  query: empty
});

export function batchTemplatesRouter(db: ReturnType<typeof createDb>["db"]) {
  const router = Router();
  router.use(requireAuth);
  router.get("/", requireRole("admin", "worker"), async (_request, response, next) => {
    try { response.json(await listTemplates(db)); } catch (error) { next(error); }
  });
  router.get("/:id", requireRole("admin", "worker"), validate(idSchema), async (request, response, next) => {
    try { response.json(await getTemplate(db, Number(request.params.id))); } catch (error) { next(error); }
  });
  router.post("/", requireRole("admin"), validate(writeSchema), async (request, response, next) => {
    try { response.status(201).json(await createTemplate(db, request.body, request.user?.id ?? null)); } catch (error) { next(error); }
  });
  router.patch("/:id", requireRole("admin"), validate(updateSchema), async (request, response, next) => {
    try { response.json(await updateTemplate(db, Number(request.params.id), request.body, request.user?.id ?? null)); } catch (error) { next(error); }
  });
  router.delete("/:id", requireRole("admin"), validate(idSchema), async (request, response, next) => {
    try { response.json(await deleteTemplate(db, Number(request.params.id), request.user?.id ?? null)); } catch (error) { next(error); }
  });
  return router;
}
