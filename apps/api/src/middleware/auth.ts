import type { RequestHandler } from "express";
import type { PublicUser, Role } from "../services/auth.js";

declare global {
  namespace Express {
    interface Request { user?: PublicUser }
  }
}

function readSession(request: Parameters<RequestHandler>[0]): PublicUser | undefined {
  const serialized = request.signedCookies.session;
  if (typeof serialized !== "string") return undefined;
  try {
    const value: unknown = JSON.parse(serialized);
    if (typeof value !== "object" || value === null) return undefined;
    const candidate = value as Partial<PublicUser>;
    if (typeof candidate.id !== "number" || typeof candidate.phone !== "string" || typeof candidate.active !== "boolean") return undefined;
    if (candidate.role !== "admin" && candidate.role !== "worker" && candidate.role !== "alimentation") return undefined;
    return candidate as PublicUser;
  } catch { return undefined; }
}

export type SessionUserLoader = (id: number) => Promise<PublicUser | undefined>;

export const requireAuth: RequestHandler = async (request, response, next) => {
  const sessionUser = readSession(request);
  if (!sessionUser) {
    response.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Authentication required" } });
    return;
  }
  const loader = request.app.locals.sessionUserLoader as SessionUserLoader | undefined;
  if (!loader) {
    if (!sessionUser.active) {
      response.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Authentication required" } });
      return;
    }
    request.user = sessionUser;
    next();
    return;
  }
  try {
    const user = await loader(sessionUser.id);
    if (!user || !user.active) {
      response.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Authentication required" } });
      return;
    }
    request.user = user;
    next();
  } catch {
    response.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Authentication required" } });
  }
};

export function requireRole(...roles: Role[]): RequestHandler {
  return (request, response, next) => {
    if (!request.user || !roles.includes(request.user.role)) {
      response.status(403).json({ error: { code: "FORBIDDEN", message: "You do not have permission to perform this action." } });
      return;
    }
    next();
  };
}

export function stripCostFields(payload: unknown, role: Role): unknown {
  const sensitiveKeys = role === "alimentation"
    ? new Set(["unitCostRwf", "unit_cost_at_move_rwf", "totalCostRwf", "marginPct", "grossProfit", "profit", "profitRwf", "expectedSaleRwf", "cost", "ingredientCostRwf", "overheadCostRwf", "totalProductionCostRwf", "purchasePriceRwf", "unitCost", "overrideUnitCost", "overrideUnitCostRwf", "lineCostRwfSnapshot", "unitCostRwfSnapshot", "overrideUnitCostRwfSnapshot", "unsoldValue"])
    : role === "worker"
      ? new Set(["marginPct", "grossProfit", "profit", "profitRwf", "expectedSaleRwf", "revenue", "margin"])
      : null;
  if (sensitiveKeys === null) return payload;
  if (Array.isArray(payload)) return payload.map((item) => stripCostFields(item, role));
  if (typeof payload !== "object" || payload === null) return payload;
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (!sensitiveKeys.has(key)) result[key] = stripCostFields(value, role);
  }
  return result;
}
