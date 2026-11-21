import { PageHeader } from "../../../components/app-shell";

export default async function StockDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <section><PageHeader title={`Ingredient ${id}`} back="/stock" /><div className="p-4 md:p-6"><p className="text-ink-muted">Stock detail, restock, adjustment, wastage, and movement history.</p></div></section>;
}
