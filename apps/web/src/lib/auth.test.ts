import { describe, expect, it } from "vitest";
import { loginErrorMessage } from "./auth.js";

describe("loginErrorMessage", () => {
  it("shows the database setup message from the API", () => {
    expect(loginErrorMessage("Set up the database and seed an admin before signing in.", "Login failed. Try again."))
      .toBe("Set up the database and seed an admin before signing in.");
  });

  it("keeps the friendly rate limit and credential messages", () => {
    expect(loginErrorMessage("Too many login attempts", "Login failed. Try again.")).toBe("Too many login attempts");
    expect(loginErrorMessage("Wrong phone or PIN", "Login failed. Try again.")).toBe("Wrong phone or PIN");
  });

  it("falls back for unknown errors", () => {
    expect(loginErrorMessage("Request failed", "Login failed. Try again.")).toBe("Login failed. Try again.");
  });
});
