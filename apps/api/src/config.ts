import { z } from "zod";

const configSchema = z.object({
  DATABASE_URL: z.string().url().or(z.string().startsWith("postgres://")).optional(),
  SEED_ADMIN_PHONE: z.string().regex(/^(?:0(?:78|79)\d{7}|\+250(?:78|79)\d{7})$/).optional(),
  SEED_ADMIN_PIN: z.string().min(4).max(6).optional(),
  SESSION_SECRET: z.string().min(32).default("test-session-secret-that-is-at-least-32-chars"),
  WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development")
});

export function getConfig(env: NodeJS.ProcessEnv = process.env) {
  return configSchema.parse(env);
}
