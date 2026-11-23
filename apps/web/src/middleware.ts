import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export type Role = "admin" | "worker" | "alimentation";

const PUBLIC_PATHS = ["/login", "/manifest.webmanifest", "/sw.js"];

function isRole(value: unknown): value is Role {
  return value === "admin" || value === "worker" || value === "alimentation";
}

async function readRole(request: NextRequest): Promise<Role | undefined> {
  const cookie = request.headers.get("cookie");
  if (!cookie || !cookie.includes("session=")) return undefined;

  const apiUrl = process.env.API_URL ?? "http://localhost:4000";
  try {
    const response = await fetch(`${apiUrl}/api/v1/auth/me`, {
      headers: { cookie },
      cache: "no-store"
    });
    if (!response.ok) return undefined;
    const body = (await response.json()) as { authenticated?: unknown; user?: { role?: unknown } };
    const user = body.user;
    if (body.authenticated !== true || !user || !isRole(user.role)) return undefined;
    return user.role;
  } catch {
    return undefined;
  }
}

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (PUBLIC_PATHS.includes(pathname) || pathname.startsWith("/api") || pathname.startsWith("/dev")) return NextResponse.next();

  const role = await readRole(request);
  if (!role) return NextResponse.redirect(new URL("/login", request.url));

  if (pathname.startsWith("/reports") || pathname.startsWith("/stock/prices") || pathname.startsWith("/settings") || pathname.startsWith("/audit") || pathname.startsWith("/users")) {
    if (role !== "admin") return NextResponse.redirect(new URL("/", request.url));
  }
  if (pathname.startsWith("/recipes") && role === "alimentation") return NextResponse.redirect(new URL("/", request.url));
  if (pathname.startsWith("/stock") && role === "alimentation") return NextResponse.redirect(new URL("/", request.url));
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|brand).*)"] };
