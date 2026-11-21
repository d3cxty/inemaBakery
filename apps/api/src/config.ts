import { z } from "zod";

const configSchema = z.object({
  DATABASE_URL: z.string().url().or(z.string().startsWith("postgres://")),
  APP_PIN: z.string().min(4),
  SESSION_SECRET: z.string().min(32),
  WEB_ORIGIN: z.string().url(),
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development")
});

export function getConfig(env: NodeJS.ProcessEnv = process.env) {
  return configSchema.parse(env);
}
