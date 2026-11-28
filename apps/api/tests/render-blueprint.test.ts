import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "../../..");

describe("render blueprint", () => {
  it("defines the Docker API service without storing secrets", () => {
    const blueprint = readFileSync(join(root, "render.yaml"), "utf8");

    expect(blueprint).toContain("name: inema-bakery-api");
    expect(blueprint).toContain("runtime: docker");
    expect(blueprint).toContain("dockerfilePath: ./apps/api/Dockerfile");
    expect(blueprint).toContain("dockerContext: .");
    expect(blueprint).toContain("plan: free");
    expect(blueprint).toContain("healthCheckPath: /api/v1/health");
    expect(blueprint).toContain("key: NODE_ENV");
    expect(blueprint).toContain("value: production");
    for (const key of ["DATABASE_URL", "SESSION_SECRET", "WEB_ORIGIN"]) {
      expect(blueprint).toMatch(new RegExp(`key: ${key}\\n\\s+sync: false`));
    }
    expect(blueprint).not.toContain("postgres://");
  });
});
