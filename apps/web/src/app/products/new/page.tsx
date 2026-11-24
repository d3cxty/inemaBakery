"use client";

import { useRouter } from "next/navigation";
import { PageHeader } from "../../../components/app-shell";
import { ProductForm, type ProductPayload } from "../../../components/product-form";
import { DataState, ErrorState, Skeleton } from "../../../components/ui";
import { apiFetch } from "../../../lib/api";
import { useApiResource } from "../../../lib/use-api-resource";
import { useRole } from "../../../lib/use-role";
import { copy } from "../../../lib/copy";
import { toNameOptions } from "../../../lib/options";

type Ingredient = { id: number; name: string };

export default function NewProductPage() {
  const router = useRouter();
  const { role, loading: roleLoading } = useRole();
  const ingredientsResource = useApiResource<Ingredient[]>(role === "admin" ? "/ingredients" : null);
  const formState = {
    data: role === "admin" && ingredientsResource.data !== null ? { ingredients: ingredientsResource.data } : null,
    error: role === "admin" ? ingredientsResource.error : "",
    loading: roleLoading || (role === "admin" && ingredientsResource.loading),
    refreshing: ingredientsResource.refreshing,
    reload: ingredientsResource.reload,
  };

  const create = async (values: ProductPayload) => {
    await apiFetch("/products", { method: "POST", body: JSON.stringify(values) });
    router.push("/products?created=1");
  };

  return (
    <section>
      <PageHeader title={copy.products.new} back="/products" />
      <div className="grid gap-4 p-4 md:max-w-2xl md:p-6">
        {role !== undefined && role !== "admin" ? <ErrorState message={copy.screens.askOwner} /> : null}
        {role === "admin" ? (
          <DataState state={formState} emptyText={copy.form.noIngredients} skeleton={<Skeleton className="h-32" />}>
            {({ ingredients }) => (
              <ProductForm
                mode="create"
                ingredientOptions={toNameOptions(ingredients)}
                onSubmit={(values) => void create(values)}
                submitLabel={copy.products.add}
              />
            )}
          </DataState>
        ) : null}
      </div>
    </section>
  );
}
