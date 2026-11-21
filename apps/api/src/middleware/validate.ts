import type { RequestHandler } from "express";
import type { ZodType } from "zod";

export function validate(schema: ZodType): RequestHandler {
  return (request, _response, next) => {
    const result = schema.safeParse({
      body: request.body,
      params: request.params,
      query: request.query
    });
    if (!result.success) {
      next(Object.assign(new Error("Request validation failed"), {
        code: "VALIDATION_ERROR",
        details: result.error.issues
      }));
      return;
    }
    request.body = result.data.body;
    request.params = result.data.params;
    request.query = result.data.query;
    next();
  };
}
