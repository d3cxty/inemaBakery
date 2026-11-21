import type { ErrorRequestHandler } from "express";

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  const code = error.code === "VALIDATION_ERROR" ? error.code : "INTERNAL";
  const status = code === "VALIDATION_ERROR" ? 400 : 500;
  response.status(status).json({
    error: {
      code,
      message: code === "VALIDATION_ERROR" ? error.message : "Internal server error",
      ...(error.details ? { details: error.details } : {})
    }
  });
};
