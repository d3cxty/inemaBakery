import type { RequestHandler } from "express";

export const requireAuth: RequestHandler = (request, response, next) => {
  if (request.signedCookies.session === "authenticated") {
    next();
    return;
  }
  response.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Authentication required" } });
};
