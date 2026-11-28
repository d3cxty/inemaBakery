import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { normalizePhone, type Login } from "../services/auth.js";

const loginSchema = z.object({
  body: z.object({
    phone: z.string().refine((phone) => /^0(?:78|79)\d{7}$/.test(normalizePhone(phone)) && !phone.includes("+") || /^\+250(?:78|79)\d{7}$/.test(phone.trim()), "Malformed phone number"),
    pin: z.string().regex(/^\d{4,6}$/)
  }),
  params: z.object({}),
  query: z.object({})
});

export function authRouter(options: { sessionSecret: string; production: boolean; login: Login }) {
  const router = Router();
  const limiter = rateLimit({
    windowMs: 60_000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (request) => {
      const body = request.body as { phone?: unknown } | undefined;
      return typeof body?.phone === "string" ? normalizePhone(body.phone) : request.ip ?? "unknown";
    },
    handler: (_request, response) => response.status(429).json({
      error: { code: "RATE_LIMITED", message: "Too many login attempts. Try again in a minute." }
    })
  });

  router.post("/login", limiter, validate(loginSchema), async (request, response, next) => {
    try {
      const result = await options.login(normalizePhone(request.body.phone), request.body.pin);
      response.cookie("session", result.token, {
        signed: true,
        httpOnly: true,
        secure: options.production,
        sameSite: "lax",
        maxAge: 8 * 60 * 60 * 1000
      });
      response.json({ authenticated: true, user: result.user });
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error) {
        const authError = error as Error & { code?: string; status?: number };
        response.status(authError.status ?? 401).json({ error: { code: authError.code ?? "UNAUTHENTICATED", message: authError.message } });
        return;
      }
      next(error);
    }
  });

  router.post("/logout", requireAuth, (_request, response) => {
    response.clearCookie("session", { httpOnly: true, secure: options.production, sameSite: "lax" });
    response.status(204).send();
  });

  router.get("/me", requireAuth, (request, response) => response.json({ authenticated: true, user: request.user }));
  return router;
}
