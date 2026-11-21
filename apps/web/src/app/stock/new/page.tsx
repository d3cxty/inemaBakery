import { PageHeader } from "../../../components/app-shell";

export default function NewIngredientPage() {
  return <section><PageHeader title="Add ingredient" back="/stock" /><div className="p-4 md:max-w-2xl md:p-6"><p className="text-ink-muted">Ingredient form is ready for the stock workflow.</p></div></section>;
}
