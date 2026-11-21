import { timingSafeEqual } from "node:crypto";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";

const loginSchema = z.object({
  body: z.object({ pin: z.string().regex(/^\d{4,6}$/) }),
  params: z.object({}),
  query: z.object({})
});

function pinsMatch(actual: string, expected: string) {
  const actualBuffer = Buffer.from(actual);
  const expectedBuffer = Buffer.from(expected);
  return actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer);
}

export function authRouter(options: { appPin: string; sessionSecret: string; production: boolean }) {
  const router = Router();
  const limiter = rateLimit({
    windowMs: 60_000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_request, response) => response.status(429).json({
      error: { code: "RATE_LIMITED", message: "Too many login attempts. Try again in a minute." }
    })
  });

  router.post("/login", limiter, validate(loginSchema), (request, response) => {
    if (!pinsMatch(request.body.pin, options.appPin)) {
      response.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Wrong PIN" } });
      return;
    }
    response.cookie("session", "authenticated", {
      signed: true,
      httpOnly: true,
      secure: options.production,
      sameSite: "lax",
      maxAge: 24 * 60 * 60 * 1000
    });
    response.json({ authenticated: true });
  });

  router.post("/logout", requireAuth, (_request, response) => {
    response.clearCookie("session", { httpOnly: true, secure: options.production, sameSite: "lax" });
    response.status(204).send();
  });

  router.get("/me", requireAuth, (_request, response) => response.json({ authenticated: true }));
  return router;
}
