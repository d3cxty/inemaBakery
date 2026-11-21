"use client";

import Link from "next/link";
import { PageHeader } from "../../components/app-shell";
import { Icon } from "../../components/icons";
import { EmptyState } from "../../components/ui";

export default function ProductionPage() {
  return <section><PageHeader title="Bake" actions={<Link href="/production/new" className="flex min-h-12 items-center gap-2 rounded-xl bg-leaf px-4 text-surface"><Icon name="bake" />Log a batch</Link>} /><div className="p-4 md:p-6"><EmptyState icon="product" message="No batches logged yet. Log your first batch." action={<Link href="/production/new" className="rounded-xl bg-leaf px-4 py-3 text-surface">Log a batch</Link>} /></div></section>;
}
