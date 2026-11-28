import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "../../..");

function read(relativePath: string) {
  return readFileSync(join(root, relativePath), "utf8");
}

describe("deployment hygiene", () => {
  it("emits buildable API and domain dist layouts", () => {
    const dockerfile = read("apps/api/Dockerfile");
    const apiConfig = read("apps/api/tsconfig.json");
    const domainConfig = read("packages/domain/tsconfig.json");

    expect(dockerfile).toContain("pnpm --filter @inema/domain build");
    expect(dockerfile).toContain("node apps/api/dist/index.js");
    expect(apiConfig).toContain('"rootDir": "src"');
    expect(apiConfig).toContain('"outDir": "dist"');
    expect(domainConfig).not.toContain('"noEmit": true');
  });

  it("configures the monorepo root for Vercel", () => {
    const vercel = JSON.parse(read("vercel.json")) as {
      framework?: string;
      buildCommand?: string;
      installCommand?: string;
      outputDirectory?: string;
    };

    expect(vercel.framework).toBe("nextjs");
    expect(vercel.buildCommand).toBe("pnpm --filter @inema/web build");
    expect(vercel.installCommand).toContain("pnpm install --frozen-lockfile");
    expect(vercel.outputDirectory).toBe("apps/web/.next");
  });

  it("has a snapshot for every migration", () => {
    const journal = JSON.parse(read("apps/api/src/db/migrations/meta/_journal.json")) as {
      entries: Array<{ idx: number; tag: string }>;
    };

    for (const entry of journal.entries) {
      const snapshot = join(root, "apps/api/src/db/migrations/meta", `${String(entry.idx).padStart(4, "0")}_snapshot.json`);
      expect(existsSync(snapshot), `missing snapshot ${snapshot}`).toBe(true);
    }
  });

  it("includes deploy migration, pool shutdown, request IDs, CSV limit and restore steps", () => {
    const index = read("apps/api/src/index.ts");
    const app = read("apps/api/src/app.ts");
    const ingredientRoute = read("apps/api/src/routes/ingredients.ts");
    const restore = read("docs/RESTORE.md");

    expect(index).toContain("SIGTERM");
    expect(index).toContain("SIGINT");
    expect(index).toMatch(/client\.end|databaseClient|pool\.end|closeDb/);
    expect(app).toContain("requestId");
    expect(app).toMatch(/pinoHttp/);
    expect(ingredientRoute).toContain("1_048_576");
    expect(restore).toContain("pg_restore");
    expect(restore).toContain("pnpm db:migrate");
  });
});
