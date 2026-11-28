import { describe, expect, it } from "vitest";
import { buildLoginPayload, isValidLoginPhone, normalizeLoginPhone } from "../src/lib/auth";
import { getRoleNavigation, getIconOnlyAriaLabel } from "../src/components/app-shell";

describe("Task 12 login and role-aware shell", () => {
  it("normalizes accepted phone formats and submits the PIN", () => {
    expect(normalizeLoginPhone("0781234567")).toBe("0781234567");
    expect(normalizeLoginPhone("+250781234567")).toBe("0781234567");
    expect(normalizeLoginPhone("0790078092")).toBe("0790078092");
    expect(normalizeLoginPhone("+250790078092")).toBe("0790078092");
    expect(buildLoginPayload("+250781234567", "1234")).toEqual({
      phone: "0781234567",
      pin: "1234"
    });
    expect(buildLoginPayload("+250790078092", "1234")).toEqual({
      phone: "0790078092",
      pin: "1234"
    });
  });

  it("accepts 078 and 079 login phones but rejects other prefixes", () => {
    expect(isValidLoginPhone("0781234567")).toBe(true);
    expect(isValidLoginPhone("+250781234567")).toBe(true);
    expect(isValidLoginPhone("0790078092")).toBe(true);
    expect(isValidLoginPhone("+250790078092")).toBe(true);
    expect(isValidLoginPhone("0771234567")).toBe(false);
  });

  it("never exposes cost or profit navigation to alimentation", () => {
    const navigation = getRoleNavigation("alimentation");
    const labels = [...navigation.primary, ...navigation.sections.flatMap((section) => section.items), ...navigation.more].map((item) => item.label);

    expect(labels).not.toContain("Reports");
    expect(labels).not.toContain("Prices");
    expect(labels).not.toContain("Recipes");
  });

  it("lets a worker access batch modes but not price tiers", () => {
    const navigation = getRoleNavigation("worker");
    const labels = [...navigation.primary, ...navigation.sections.flatMap((section) => section.items), ...navigation.more].map((item) => item.label);

    expect(labels).toContain("Bake");
    expect(labels).toContain("Products");
    expect(labels).not.toContain("Prices");
    expect(labels).not.toContain("All prices");
  });

  it("provides aria labels for icon-only navigation controls", () => {
    expect(getIconOnlyAriaLabel("More")).toBe("More");
    expect(getIconOnlyAriaLabel("Close")).toBe("Close");
  });
});
