import { Router } from "express";
import { z } from "zod";
import type { createDb } from "../db/client.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { getDailySales, replaceDailySales } from "../services/sales.js";

const dateSchema = z.object({ body: z.object({}), params: z.object({ date: z.string() }), query: z.object({}) });
const rowsSchema = z.object({ body: z.object({ rows: z.array(z.object({ tierId: z.number().int().positive(), unitsSold: z.number().int().nonnegative(), paymentMethod: z.enum(["cash", "momo", "credit"]) })) }), params: z.object({ date: z.string() }), query: z.object({}) });
export function salesRouter(db: ReturnType<typeof createDb>["db"]) {
  const router = Router();
  router.use(requireAuth, requireRole("admin", "alimentation"));
  router.get("/:date", validate(dateSchema), async (request, response, next) => { try { response.json(await getDailySales(db, String(request.params.date))); } catch (error) { next(error); } });
  router.put("/day/:date", validate(rowsSchema), async (request, response, next) => { try { response.json(await replaceDailySales(db, String(request.params.date), request.body.rows)); } catch (error) { next(error); } });
  return router;
}
