import { Router } from "express";
import { z } from "zod";
import type { createDb } from "../db/client.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { listAudit } from "../services/users.js";

const empty = z.object({});
const schema = z.object({ body: empty, params: empty, query: empty });

export function auditRouter(db: ReturnType<typeof createDb>["db"]) {
  const router = Router();
  router.use(requireAuth, requireRole("admin"));
  router.get("/", validate(schema), async (_request, response, next) => {
    try { response.json(await listAudit(db)); }
    catch (error) { next(error); }
  });
  return router;
}
