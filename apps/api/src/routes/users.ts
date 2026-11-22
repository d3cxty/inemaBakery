import { createUserSchema, resetPinSchema, updateUserSchema } from "@inema/domain";
import { Router } from "express";
import { z } from "zod";
import type { createDb } from "../db/client.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { createUser, deleteUser, listUsers, resetPin, updateUser } from "../services/users.js";

const empty = z.object({});
const idParams = z.object({ id: z.coerce.number().int().positive() });
const listSchema = z.object({ body: empty, params: empty, query: empty });
const createSchema = z.object({ body: createUserSchema, params: empty, query: empty });
const updateSchema = z.object({ body: updateUserSchema, params: idParams, query: empty });
const deleteSchema = z.object({ body: empty, params: idParams, query: empty });
const resetSchema = z.object({ body: resetPinSchema, params: idParams, query: empty });

export function usersRouter(db: ReturnType<typeof createDb>["db"]) {
  const router = Router();
  router.use(requireAuth, requireRole("admin"));

  router.get("/", validate(listSchema), async (_request, response, next) => {
    try { response.json(await listUsers(db)); }
    catch (error) { next(error); }
  });

  router.post("/", validate(createSchema), async (request, response, next) => {
    try {
      const row = await createUser(db, request.body, request.user?.id ?? 0);
      response.status(201).json(row);
    } catch (error) { next(error); }
  });

  router.patch("/:id", validate(updateSchema), async (request, response, next) => {
    try { response.json(await updateUser(db, Number(request.params.id), request.body, request.user?.id ?? 0)); }
    catch (error) { next(error); }
  });

  router.post("/:id/pin", validate(resetSchema), async (request, response, next) => {
    try {
      await resetPin(db, Number(request.params.id), request.body.pin, request.user?.id ?? 0);
      response.json({ ok: true });
    } catch (error) { next(error); }
  });

  router.delete("/:id", validate(deleteSchema), async (request, response, next) => {
    try {
      await deleteUser(db, Number(request.params.id), request.user?.id ?? 0);
      response.json({ ok: true });
    } catch (error) { next(error); }
  });

  return router;
}
