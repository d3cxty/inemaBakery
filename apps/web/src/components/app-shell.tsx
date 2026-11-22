"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BottomSheet } from "./ui";
import { Icon, type IconName } from "./icons";
import { apiFetch } from "../lib/api";
import { copy } from "../lib/copy";

export type PublicRole = "admin" | "worker" | "alimentation";
export type NavigationItem = { href: string; label: string; icon: IconName };

const primaryNavigation: NavigationItem[] = [
  { href: "/", label: copy.navigation.home, icon: "home" },
  { href: "/sales", label: copy.navigation.sales, icon: "sales" },
  { href: "/production", label: copy.navigation.bake, icon: "bake" },
  { href: "/stock", label: copy.navigation.stock, icon: "stock" }
];

export function getIconOnlyAriaLabel(label: string): string {
  return label;
}

export function getRoleNavigation(role: PublicRole): { primary: NavigationItem[]; secondary: NavigationItem[] } {
  if (role === "alimentation") {
    return {
      primary: [primaryNavigation[0], primaryNavigation[1]],
      secondary: [
        { href: "/requests", label: copy.navigation.requests, icon: "more" },
        { href: "/shop", label: copy.navigation.shop, icon: "sales" },
        { href: "/transfers", label: copy.navigation.transfers, icon: "restock" }
      ]
    };
  }
  if (role === "worker") {
    return {
      primary: primaryNavigation,
      secondary: [
        { href: "/recipes", label: copy.navigation.recipes, icon: "recipes" },
        { href: "/requests", label: copy.navigation.requests, icon: "more" },
        { href: "/transfers", label: copy.navigation.transfers, icon: "restock" }
      ]
    };
  }
  return {
    primary: primaryNavigation,
    secondary: [
      { href: "/recipes", label: copy.navigation.recipes, icon: "recipes" },
      { href: "/reports", label: copy.navigation.reports, icon: "reports" },
      { href: "/prices", label: copy.navigation.prices, icon: "prices" },
      { href: "/requests", label: copy.navigation.requests, icon: "more" },
      { href: "/transfers", label: copy.navigation.transfers, icon: "restock" },
      { href: "/audit", label: copy.navigation.audit, icon: "reports" },
      { href: "/users", label: copy.navigation.users, icon: "settings" },
      { href: "/settings", label: copy.navigation.settings, icon: "settings" }
    ]
  };
}

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === href : pathname.startsWith(href);
}

function NavigationLink({ item, pathname }: { item: (typeof primaryNavigation)[number]; pathname: string }) {
  const active = isActive(pathname, item.href);
  return (
    <Link
      href={item.href}
      className={`flex min-h-12 items-center gap-2 rounded-full px-3 text-sm ${active ? "bg-leaf-soft text-leaf" : "text-ink-muted"}`}
      aria-current={active ? "page" : undefined}
    >
      <Icon name={item.icon} size={24} />
      <span>{item.label}</span>
    </Link>
  );
}

export function AppShell({ children }: Readonly<{ children: React.ReactNode }>) {
  const pathname = usePathname();
  const [role, setRole] = useState<PublicRole | undefined>();
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (pathname === "/login" || pathname.startsWith("/dev")) return;
    void apiFetch<{ user: { role: PublicRole } }>("/auth/me")
      .then((result) => setRole(result.user.role))
      .catch(() => setRole(undefined));
  }, [pathname]);

  if (pathname === "/login" || pathname.startsWith("/dev")) return <>{children}</>;

  const navigation = getRoleNavigation(role ?? "alimentation");
  const mobileNavigation = role === "alimentation"
    ? [navigation.primary[0], navigation.primary[1]]
    : navigation.primary;

  return (
    <div className="min-h-screen bg-flour">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-mist bg-surface p-4 md:block">
        <Link href="/" className="mb-6 flex min-h-12 items-center gap-2 px-3 font-heading text-lg font-semibold text-leaf" aria-label={copy.appName}>
          <span className="rounded-xl bg-leaf p-2 text-surface"><Icon name="ingredient" size={24} /></span>
          {copy.appName}
        </Link>
        <nav className="grid gap-2" aria-label="Main navigation">
          {navigation.primary.map((item) => <NavigationLink key={item.href} item={item} pathname={pathname} />)}
          {navigation.secondary.map((item) => <NavigationLink key={item.href} item={item} pathname={pathname} />)}
        </nav>
      </aside>
      <main className="pb-28 md:ml-64 md:pb-6">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-10 flex min-h-16 justify-around border-t border-mist bg-surface p-2 shadow-[0_-2px_8px_rgb(23_33_27/0.08)] md:hidden" aria-label="Main navigation">
        {mobileNavigation.map((item) => <NavigationLink key={item.href} item={item} pathname={pathname} />)}
        <button type="button" className="flex min-h-12 flex-col items-center justify-center gap-0.5 px-2 text-xs text-ink-muted" aria-label={getIconOnlyAriaLabel(copy.navigation.more)} aria-expanded={moreOpen} onClick={() => setMoreOpen(true)}>
          <Icon name="more" size={24} />
          <span>{copy.navigation.more}</span>
        </button>
      </nav>
      <BottomSheet open={moreOpen} title={copy.navigation.more} onClose={() => setMoreOpen(false)}>
        <nav className="grid gap-2" aria-label="Secondary navigation">
          {navigation.secondary.map((item) => <Link key={item.href} href={item.href} className="flex min-h-12 items-center gap-3 rounded-xl px-3 text-ink" onClick={() => setMoreOpen(false)}><Icon name={item.icon} /><span>{item.label}</span></Link>)}
        </nav>
      </BottomSheet>
    </div>
  );
}

export function PageHeader({ title, back, actions }: { title: string; back?: string; actions?: React.ReactNode }) {
  return (
    <header className="flex min-h-16 items-center justify-between border-b border-mist bg-surface px-4 md:px-6">
      <div className="flex items-center gap-2">
        {back ? <Link href={back} className="flex min-h-12 min-w-12 items-center justify-center" aria-label="Go back"><Icon name="prev" /></Link> : null}
        <h1 className="font-heading text-2xl font-semibold">{title}</h1>
      </div>
      {actions}
    </header>
  );
}

export function StickyActionBar({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="fixed inset-x-0 bottom-16 z-10 border-t border-mist bg-surface p-4 shadow-[0_-2px_8px_rgb(23_33_27/0.08)] md:static md:mt-6 md:shadow-none">{children}</div>;
}
