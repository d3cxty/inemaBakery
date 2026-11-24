import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "..");
const layoutPath = resolve(root, "src/app/layout.tsx");

describe("font loading", () => {
  it("does not fetch Google Fonts at dev startup", () => {
    const layout = readFileSync(layoutPath, "utf8");
    expect(layout).not.toContain("next/font/google");
    expect(layout).toContain("next/font/local");
  });

  it("bundles both brand typefaces locally", () => {
    const layout = readFileSync(layoutPath, "utf8");
    for (const name of ["figtree-latin.woff2", "bricolage-grotesque-latin.woff2"]) {
      expect(existsSync(resolve(root, `src/app/fonts/${name}`))).toBe(true);
    }
    expect(layout).toContain("--font-figtree");
    expect(layout).toContain("--font-bricolage");
  });
});
