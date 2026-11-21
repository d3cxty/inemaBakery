import { PageHeader } from "../../../components/app-shell";

export default async function RecipeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <section><PageHeader title={`Recipe ${id}`} back="/recipes" /><div className="p-4 md:p-6"><p className="text-ink-muted">Recipe editor and cost preview.</p></div></section>;
}
