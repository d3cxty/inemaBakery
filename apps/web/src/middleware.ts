import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export type Role = "admin" | "worker" | "alimentation";

function readRole(request: NextRequest): Role | undefined {
  const cookie = request.cookies.get("session")?.value;
  if (!cookie) return undefined;
  try {
    const value = JSON.parse(decodeURIComponent(cookie)) as { role?: unknown };
    if (value.role === "admin" || value.role === "worker" || value.role === "alimentation") return value.role;
  } catch {}
  return undefined;
}

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (pathname === "/login" || pathname.startsWith("/api") || pathname.startsWith("/dev")) return NextResponse.next();

  const role = readRole(request);
  if (!role) return NextResponse.redirect(new URL("/login", request.url));

  if (pathname.startsWith("/reports") || pathname.startsWith("/prices") || pathname.startsWith("/settings") || pathname.startsWith("/audit") || pathname.startsWith("/users")) {
    if (role !== "admin") return NextResponse.redirect(new URL("/", request.url));
  }
  if (pathname.startsWith("/recipes") && role === "alimentation") return NextResponse.redirect(new URL("/", request.url));
  if (pathname.startsWith("/stock") && role === "alimentation") return NextResponse.redirect(new URL("/", request.url));
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|brand).*)"] };
