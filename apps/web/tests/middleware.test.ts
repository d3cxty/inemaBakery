import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { middleware } from "../src/middleware";

const SIGNED_COOKIE = "session=s%3A%7B%22id%22%3A1%2C%22role%22%3A%22admin%22%7D.abc123signature";

function meResponse(role: string, status = 200) {
  return new Response(
    JSON.stringify(
      status === 200
        ? { authenticated: true, user: { id: 1, phone: "0780000000", role, active: true } }
        : { error: { code: "UNAUTHENTICATED", message: "Not signed in" } }
    ),
    { status, headers: { "content-type": "application/json" } }
  );
}

function requestFor(path: string, cookie?: string) {
  return new NextRequest(`http://localhost:3000${path}`, {
    headers: cookie ? { cookie } : {}
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("auth middleware", () => {
  it("keeps a signed-cookie user on a protected page after the API confirms the session", async () => {
    vi.stubEnv("API_URL", "http://api.test");
    const fetchMock = vi.fn().mockResolvedValue(meResponse("admin"));
    vi.stubGlobal("fetch", fetchMock);

    const response = await middleware(requestFor("/", SIGNED_COOKIE));

    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("http://api.test/api/v1/auth/me");
    expect(fetchMock.mock.calls[0]?.[1]?.headers?.cookie).toContain("session=");
  });

  it("redirects to login when the API rejects the session", async () => {
    vi.stubEnv("API_URL", "http://api.test");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(meResponse("admin", 401)));

    const response = await middleware(requestFor("/", SIGNED_COOKIE));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/login");
  });

  it("redirects a confirmed worker away from admin-only pages", async () => {
    vi.stubEnv("API_URL", "http://api.test");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(meResponse("worker")));

    const response = await middleware(requestFor("/reports", SIGNED_COOKIE));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/");
  });

  it("redirects a confirmed worker away from bulk prices", async () => {
    vi.stubEnv("API_URL", "http://api.test");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(meResponse("worker")));

    const response = await middleware(requestFor("/stock/prices", SIGNED_COOKIE));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/");
  });

  it("lets the old /sales page redirect itself for a signed-in user", async () => {
    vi.stubEnv("API_URL", "http://api.test");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(meResponse("admin")));

    const response = await middleware(requestFor("/sales", SIGNED_COOKIE));

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("does not call the API for the login page", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await middleware(requestFor("/login"));

    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("serves the PWA manifest without a session so browsers can parse valid JSON", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await middleware(requestFor("/manifest.webmanifest"));

    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("serves the service worker without a session", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await middleware(requestFor("/sw.js"));

    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
