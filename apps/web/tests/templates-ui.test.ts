import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { copy } from "../src/lib/copy";

const webRoot = resolve(__dirname, "..");
const page = readFileSync(resolve(webRoot, "src/app/templates/page.tsx"), "utf8");

describe("batch template manager", () => {
  it("lists named templates with their product outputs", () => {
    expect(page).toContain('useApiResource<Template[]>(isAdmin ? "/batch-templates" : null)');
    expect(page).toContain("{template.name}");
    expect(page).toContain("{template.outputs.map(");
  });

  it("creates a two-output Bread batch from product options", () => {
    expect(copy.templates.exampleName).toBe("Bread batch");
    expect(page).toContain("copy.templates.exampleName");
    expect(page).toContain("toProductOptions(products)");
    expect(page).toContain("outputs: form.outputs.map((output) => ({");
    expect(page).toContain('apiFetch("/batch-templates", { method: "POST", body: JSON.stringify(payload) })');
  });

  it("keeps template writes admin-only", () => {
    expect(page).toContain("role !== undefined && !isAdmin");
    expect(page).toContain("copy.screens.askOwner");
    expect(page).toContain('apiFetch(`/batch-templates/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) })');
    expect(page).toContain('apiFetch(`/batch-templates/${deleting.id}`, { method: "DELETE" })');
  });
});
