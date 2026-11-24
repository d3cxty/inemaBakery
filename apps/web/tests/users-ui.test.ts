import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(resolve(__dirname, "../src/app/users/page.tsx"), "utf8");

describe("users screen", () => {
  it("wires every user and audit endpoint", () => {
    expect(page).toContain('useApiResource<UserRow[]>("/users")');
    expect(page).toContain('useApiResource<AuditRow[]>("/audit")');
    expect(page).toContain('apiFetch("/users", {');
    expect(page).toContain('method: "POST"');
    expect(page).toContain('method: "PATCH"');
    expect(page).toContain('method: "DELETE"');
    expect(page).toContain("`/users/${id}/pin`");
  });

  it("renders a PIN field, a role select and a delete confirmation", () => {
    expect(page).toContain("copy.users.pin");
    expect(page).toContain('inputMode="numeric"');
    expect(page).toContain('type="password"');
    expect(page).toContain("copy.users.role");
    expect(page).toContain("<select");
    expect(page).toContain("copy.users.deleteConfirm");
    expect(page).toContain("deleteSheet");
  });

  it("has loading, empty and error states and refetches after a mutation", () => {
    expect(page).toContain("<Skeleton");
    expect(page).toContain("copy.screens.noUsers");
    expect(page).toContain("<ErrorState");
    expect(page).toContain("usersResource.reload()");
  });

  it("keeps sheet actions sticky without remounting phone or PIN inputs", () => {
    expect(page.match(/<StickyActionBar variant="sheet">/g)?.length).toBe(4);
    expect(page).toContain("<StickyActionBar>\n        <button");
    expect(page).toContain("value={newPhone} onChange={(event) => setNewPhone(event.target.value)}");
    expect(page).toContain("value={newPin} onChange={(event) => setNewPin(event.target.value)}");
    expect(page).not.toContain("key={newPhone}");
    expect(page).not.toContain("key={newPin}");
  });
});
