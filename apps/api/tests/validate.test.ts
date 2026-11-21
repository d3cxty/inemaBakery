import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { validate } from "../src/middleware/validate.js";

describe("validate middleware", () => {
  const app = express();
  const schema = z.object({
    body: z.object({}),
    params: z.object({}),
    query: z.object({ search: z.string().optional() })
  });
  app.get("/items", validate(schema), (request, response) => response.json(request.query));

  it("accepts a bodyless GET request", async () => {
    const response = await request(app).get("/items");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({});
  });
});
