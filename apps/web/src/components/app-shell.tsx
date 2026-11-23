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
export type NavigationSection = { heading: string; items: NavigationItem[] };
export type MoreRow = NavigationItem | { action: "signOut"; label: string; icon: IconName };
export type RoleNavigation = { primary: NavigationItem[]; sections: NavigationSection[]; more: MoreRow[] };

const home: NavigationItem = { href: "/", label: copy.navigation.home, icon: "home" };
const stock: NavigationItem = { href: "/stock", label: copy.navigation.stock, icon: "stock" };
const bake: NavigationItem = { href: "/production", label: copy.navigation.bake, icon: "bake" };
const shop: NavigationItem = { href: "/shop", label: copy.navigation.shop, icon: "sales" };
const products: NavigationItem = { href: "/products", label: copy.navigation.products, icon: "product" };
const templates: NavigationItem = { href: "/templates", label: copy.navigation.templates, icon: "recipes" };
const requests: NavigationItem = { href: "/requests", label: copy.navigation.requests, icon: "more" };
const deliveries: NavigationItem = { href: "/transfers", label: copy.navigation.deliveries, icon: "restock" };
const shopStock: NavigationItem = { href: "/shop/stock", label: copy.navigation.shopStockHeading, icon: "stock" };
const reports: NavigationItem = { href: "/reports", label: copy.navigation.reports, icon: "reports" };
const allPrices: NavigationItem = { href: "/stock/prices", label: copy.navigation.allPrices, icon: "prices" };
const settings: NavigationItem = { href: "/settings", label: copy.navigation.settings, icon: "settings" };
const users: NavigationItem = { href: "/users", label: copy.navigation.users, icon: "settings" };
const audit: NavigationItem = { href: "/audit", label: copy.navigation.audit, icon: "reports" };
const signOut: MoreRow = { action: "signOut", label: copy.navigation.signOut, icon: "more" };

export function getIconOnlyAriaLabel(label: string): string {
  return label;
}

export function getRoleNavigation(role: PublicRole): RoleNavigation {
  if (role === "alimentation") {
    return {
      primary: [home, shop],
      sections: [{ heading: copy.navigation.shop, items: [shop, requests, deliveries, shopStock] }],
      more: [signOut]
    };
  }
  if (role === "worker") {
    return {
      primary: [home, stock, bake, shop],
      sections: [
        { heading: copy.navigation.bakery, items: [stock, bake, products] },
        { heading: copy.navigation.shop, items: [requests, deliveries] }
      ],
      more: [products, signOut]
    };
  }
  return {
    primary: [home, stock, bake, shop],
    sections: [
      { heading: copy.navigation.bakery, items: [stock, bake, products, templates] },
      { heading: copy.navigation.shop, items: [shop, requests, deliveries, shopStock] },
      { heading: copy.navigation.business, items: [reports, allPrices] },
      { heading: copy.navigation.account, items: [settings, users, audit] }
    ],
    more: [products, templates, reports, audit, users, settings, signOut]
  };
}

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === href : pathname.startsWith(href);
}

function SidebarLink({ item, pathname }: { item: NavigationItem; pathname: string }) {
  const active = isActive(pathname, item.href);
  return (
    <Link
      href={item.href}
      className={`flex min-h-12 items-center gap-2 rounded-xl px-3 text-sm ${active ? "bg-leaf-soft text-leaf" : "text-ink-muted"}`}
      aria-current={active ? "page" : undefined}
    >
      <Icon name={item.icon} size={20} />
      <span>{item.label}</span>
    </Link>
  );
}

function MobileLink({ item, pathname }: { item: NavigationItem; pathname: string }) {
  const active = isActive(pathname, item.href);
  return (
    <Link
      href={item.href}
      className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] ${active ? "bg-leaf-soft text-leaf" : "text-ink-muted"}`}
      aria-current={active ? "page" : undefined}
    >
      <Icon name={item.icon} size={22} />
      <span className="truncate">{item.label}</span>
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

  return (
    <div className="min-h-screen bg-flour">
      <aside className="fixed inset-y-0 left-0 hidden border-r border-mist bg-surface p-3 md:block md:w-52">
        <Link href="/" className="mb-4 flex min-h-12 items-center gap-2 px-2 font-heading text-base font-semibold text-leaf" aria-label={copy.appName}>
          <span className="rounded-xl bg-leaf p-2 text-surface"><Icon name="ingredient" size={22} /></span>
          {copy.appName}
        </Link>
        <nav className="grid gap-1" aria-label="Main navigation">
          {navigation.sections.map((section) => (
            <div key={section.heading} className="pt-3 first:pt-0">
              <p className="px-3 pb-1 text-xs font-medium text-ink-muted">{section.heading}</p>
              {section.items.map((item) => <SidebarLink key={item.href} item={item} pathname={pathname} />)}
            </div>
          ))}
        </nav>
      </aside>
      <main className="pb-28 md:ml-52 md:pb-6">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-10 flex min-h-16 items-stretch justify-around gap-1 border-t border-mist bg-surface p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-2px_8px_rgb(23_33_27/0.08)] md:hidden" aria-label="Main navigation">
        {navigation.primary.map((item) => <MobileLink key={item.href} item={item} pathname={pathname} />)}
        <button type="button" className="flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] text-ink-muted" aria-label={getIconOnlyAriaLabel(copy.navigation.more)} aria-expanded={moreOpen} onClick={() => setMoreOpen(true)}>
          <Icon name="more" size={22} />
          <span>{copy.navigation.more}</span>
        </button>
      </nav>
      <BottomSheet open={moreOpen} title={copy.navigation.more} onClose={() => setMoreOpen(false)}>
        <nav className="grid gap-2" aria-label="Secondary navigation">
          {navigation.more.map((row) => "action" in row ? (
            <button
              key={row.action}
              type="button"
              className="flex min-h-12 items-center gap-3 rounded-xl px-3 text-left text-ink"
              onClick={() => {
                setMoreOpen(false);
                void apiFetch<void>("/auth/logout", { method: "POST" }).catch(() => undefined).then(() => window.location.assign("/login"));
              }}
            >
              <Icon name={row.icon} /><span>{row.label}</span>
            </button>
          ) : (
            <Link key={row.href} href={row.href} className="flex min-h-12 items-center gap-3 rounded-xl px-3 text-ink" onClick={() => setMoreOpen(false)}>
              <Icon name={row.icon} /><span>{row.label}</span>
            </Link>
          ))}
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

export function StickyActionBar({ children, variant = "page" }: Readonly<{ children: React.ReactNode; variant?: "page" | "sheet" }>) {
  const className = variant === "sheet"
    ? "sticky bottom-0 z-10 border-t border-mist bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:pb-4"
    : "fixed inset-x-0 bottom-16 z-10 border-t border-mist bg-surface p-4 shadow-[0_-2px_8px_rgb(23_33_27/0.08)] md:static md:mt-6 md:shadow-none";
  return <div className={className}>{children}</div>;
}
