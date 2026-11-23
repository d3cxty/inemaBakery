"use client";

import { useRouter } from "next/navigation";
import { PageHeader } from "../../../components/app-shell";
import { IngredientForm } from "../../../components/ingredient-form";
import { apiFetch } from "../../../lib/api";
import { copy } from "../../../lib/copy";
import type { IngredientFormValues } from "../../../lib/ingredient-form";

export default function NewIngredientPage() {
  const router = useRouter();

  const save = async (values: IngredientFormValues) => {
    await apiFetch("/ingredients", { method: "POST", body: JSON.stringify(values) });
    router.push("/stock");
  };

  return (
    <section>
      <PageHeader title={copy.form.addIngredient} back="/stock" />
      <div className="p-4 md:p-6">
        <IngredientForm mode="create" onSubmit={save} submitLabel={copy.form.addIngredient} />
      </div>
    </section>
  );
}
