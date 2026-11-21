import Link from "next/link";
import { Icon, type IconName } from "../../components/icons";

const links: Array<{ href: string; label: string; icon: IconName }> = [
  { href: "/recipes", label: "Recipes", icon: "recipes" },
  { href: "/reports", label: "Reports", icon: "reports" },
  { href: "/prices", label: "Prices", icon: "prices" },
  { href: "/settings", label: "Settings", icon: "settings" }
];

export default function MorePage() {
  return (
    <section>
      <div className="border-b border-mist bg-surface px-4 py-5"><h1 className="font-heading text-2xl font-semibold">More</h1></div>
      <div className="grid gap-2 p-4 md:max-w-2xl md:p-6">
        {links.map((link) => <Link key={link.href} href={link.href} className="flex min-h-12 items-center gap-3 rounded-xl border border-mist bg-surface px-4 text-ink"><Icon name={link.icon} />{link.label}</Link>)}
      </div>
    </section>
  );
}
