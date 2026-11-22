"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "../../components/icons";
import { getRoleNavigation, type PublicRole } from "../../components/app-shell";
import { apiFetch } from "../../lib/api";

export default function MorePage() {
  const [links, setLinks] = useState<Array<{ href: string; label: string; icon: IconName }>>([]);
  useEffect(() => { apiFetch<{ user: { role: PublicRole } }>("/auth/me").then((auth) => setLinks(getRoleNavigation(auth.user.role).secondary)).catch(() => setLinks([])); }, []);
  return <section><div className="border-b border-mist bg-surface px-4 py-5"><h1 className="font-heading text-2xl font-semibold">More</h1></div><div className="grid gap-2 p-4 md:max-w-2xl md:p-6">{links.map((link) => <Link key={link.href} href={link.href} className="flex min-h-12 items-center gap-3 rounded-xl border border-mist bg-surface px-4 text-ink"><Icon name={link.icon} />{link.label}</Link>)}</div></section>;
}
