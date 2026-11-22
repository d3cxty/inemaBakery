import type { ErrorRequestHandler } from "express";

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  const code = typeof error.code === "string" && ["VALIDATION_ERROR", "UNAUTHENTICATED", "FORBIDDEN", "NOT_FOUND", "CONFLICT"].includes(error.code)
    ? error.code
    : "INTERNAL";
  const status = typeof error.status === "number" ? error.status
    : code === "VALIDATION_ERROR" ? 400
      : code === "UNAUTHENTICATED" ? 401
        : code === "FORBIDDEN" ? 403
          : code === "NOT_FOUND" ? 404
            : code === "CONFLICT" ? 409
              : 500;
  response.status(status).json({
    error: {
      code,
      message: code === "VALIDATION_ERROR" || code === "CONFLICT" || code === "NOT_FOUND" ? error.message : "Internal server error",
      ...(error.details ? { details: error.details } : {})
    }
  });
};
