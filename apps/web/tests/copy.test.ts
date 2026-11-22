import { describe, expect, it } from "vitest";
import { copy } from "../src/lib/copy";

describe("centralized copy", () => {
  it("owns every new UI string", () => {
    expect(copy.appName).toBe("INEMA BAKERY");
    expect(copy.navigation.signOut).toBe("Sign out");
    expect(copy.navigation.deliveries).toBe("Deliveries");
    expect(copy.screens.endOfDay).toBe("End of day");
    expect(copy.form.rename).toBe("Rename");
  });
});
