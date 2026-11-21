import { Router } from "express";
import { z } from "zod";
import type { createDb } from "../db/client.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { summary, tiers } from "../services/reports.js";

const range = z.object({ body: z.object({}), params: z.object({}), query: z.object({ from: z.string(), to: z.string() }) });
export function reportsRouter(db: ReturnType<typeof createDb>["db"]) {
  const router = Router();
  router.use(requireAuth);
  router.get("/summary", validate(range), async (request, response, next) => { try { response.json(await summary(db, String(request.query.from), String(request.query.to))); } catch (error) { next(error); } });
  router.get("/tiers", validate(range), async (request, response, next) => { try { response.json(await tiers(db, String(request.query.from), String(request.query.to))); } catch (error) { next(error); } });
  router.get("/dashboard/today", async (_request, response) => response.json({ revenue: "0", cost: "0", grossProfit: "0", marginPct: null, lowStock: [], priceMissing: 0 }));
  return router;
}
