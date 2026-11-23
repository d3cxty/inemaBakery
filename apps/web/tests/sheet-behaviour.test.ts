import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const webRoot = resolve(__dirname, "..");
const source = (path: string) => readFileSync(resolve(webRoot, path), "utf8");
const ui = source("src/components/ui.tsx");
const shell = source("src/components/app-shell.tsx");

describe("bottom sheet behaviour", () => {
  it("fits the viewport and scrolls long forms", () => {
    expect(ui).toContain("max-h-[calc(100dvh-2rem)]");
    expect(ui).toContain("overflow-y-auto");
    expect(ui).toContain("pb-24");
  });

  it("does not grab focus while a sheet input is edited", () => {
    expect(ui).not.toContain("dialogRef.current?.focus()");
    expect(ui).not.toContain("tabIndex={-1}");
    expect(ui).toContain("}, [open]);");
  });

  it("closes only from a backdrop click or tap", () => {
    expect(ui).toContain("onClick={onClose}");
    expect(ui).not.toContain("onMouseDown={onClose}");
    expect(ui).toContain("onClick={(event) => event.stopPropagation()}");
  });

  it("keeps page bars fixed and sheet bars sticky with safe-area padding", () => {
    expect(shell).toContain('variant === "sheet"');
    expect(shell).toContain("sticky bottom-0 z-10 border-t border-mist bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:pb-4");
    expect(shell).toContain("fixed inset-x-0 bottom-16");
  });

  it("uses sticky actions inside every sheet form", () => {
    const sheetPages: Record<string, string> = {
      users: source("src/app/users/page.tsx"),
      productionDetail: source("src/app/production/[id]/page.tsx"),
      requests: source("src/app/requests/page.tsx"),
      stockDetail: source("src/app/stock/[id]/page.tsx"),
      stockPrices: source("src/app/stock/prices/page.tsx"),
      templates: source("src/app/templates/page.tsx")
    };
    const sheetComponents: Record<string, string> = {
      productForm: source("src/components/product-form.tsx"),
      ingredientForm: source("src/components/ingredient-form.tsx")
    };
    for (const [name, text] of Object.entries(sheetPages)) {
      expect(text.match(/<BottomSheet/g)?.length ?? 0, name).toBeGreaterThan(0);
      expect(text.match(/<StickyActionBar variant="sheet"/g)?.length ?? 0, name).toBeGreaterThan(0);
    }
    for (const [name, text] of Object.entries(sheetComponents)) {
      expect(text.match(/<StickyActionBar variant="sheet"/g)?.length ?? 0, name).toBeGreaterThan(0);
    }
  });
});
