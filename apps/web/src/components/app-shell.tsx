"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";

const primaryNavigation: Array<{ href: string; label: string; icon: IconName }> = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/sales", label: "Sales", icon: "sales" },
  { href: "/production", label: "Bake", icon: "bake" },
  { href: "/stock", label: "Stock", icon: "stock" }
];

const moreNavigation: Array<{ href: string; label: string; icon: IconName }> = [
  { href: "/recipes", label: "Recipes", icon: "recipes" },
  { href: "/reports", label: "Reports", icon: "reports" },
  { href: "/prices", label: "Prices", icon: "prices" },
  { href: "/settings", label: "Settings", icon: "settings" }
];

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
  if (pathname === "/login" || pathname.startsWith("/dev")) return <>{children}</>;
  return (
    <div className="min-h-screen bg-flour">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-mist bg-surface p-4 md:block">
        <Link href="/" className="mb-6 flex min-h-12 items-center gap-2 px-3 font-heading text-lg font-semibold text-leaf">
          <span className="rounded-xl bg-leaf p-2 text-surface"><Icon name="ingredient" size={24} /></span>
          INEMA BAKERY
        </Link>
        <nav className="grid gap-2" aria-label="Main navigation">
          {primaryNavigation.map((item) => <NavigationLink key={item.href} item={item} pathname={pathname} />)}
          {moreNavigation.map((item) => <NavigationLink key={item.href} item={item} pathname={pathname} />)}
        </nav>
      </aside>
      <main className="pb-20 md:ml-64 md:pb-6">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-10 flex min-h-16 justify-around border-t border-mist bg-surface p-2 shadow-[0_-2px_8px_rgb(23_33_27/0.08)] md:hidden" aria-label="Main navigation">
        {primaryNavigation.map((item) => <NavigationLink key={item.href} item={item} pathname={pathname} />)}
        <Link href="/more" className="flex min-h-12 flex-col items-center justify-center gap-0.5 px-2 text-xs text-ink-muted">
          <Icon name="more" size={24} />
          <span>More</span>
        </Link>
      </nav>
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
