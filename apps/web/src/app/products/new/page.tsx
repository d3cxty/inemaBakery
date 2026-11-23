"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PageHeader, type PublicRole } from "../../../components/app-shell";
import { ProductForm, type ProductPayload } from "../../../components/product-form";
import { ErrorState, Skeleton } from "../../../components/ui";
import { apiFetch } from "../../../lib/api";
import { copy } from "../../../lib/copy";
import { toNameOptions } from "../../../lib/options";

type Ingredient = { id: number; name: string };

export default function NewProductPage() {
  const router = useRouter();
  const [role, setRole] = useState<PublicRole | undefined>();
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [loadError, setLoadError] = useState("");

  const load = () => {
    setLoadError("");
    return apiFetch<{ user: { role: PublicRole } }>("/auth/me").then(async (auth) => {
      setRole(auth.user.role);
      if (auth.user.role === "admin") setIngredients(await apiFetch<Ingredient[]>("/ingredients"));
    }).catch((reason: unknown) => {
      setRole(undefined);
      setLoadError(reason instanceof Error ? reason.message : copy.screens.retryLoad);
    });
  };

  useEffect(() => { void load(); }, []);

  const create = async (values: ProductPayload) => {
    await apiFetch("/products", { method: "POST", body: JSON.stringify(values) });
    router.push("/products?created=1");
  };

  return (
    <section>
      <PageHeader title={copy.products.new} back="/products" />
      <div className="grid gap-4 p-4 md:max-w-2xl md:p-6">
        {loadError ? <ErrorState message={loadError} onRetry={() => { void load(); }} /> : null}
        {!loadError && role === undefined ? <Skeleton className="h-32" /> : null}
        {!loadError && role !== undefined && role !== "admin" ? <ErrorState message={copy.screens.askOwner} /> : null}
        {!loadError && role === "admin" ? (
          <ProductForm
            mode="create"
            ingredientOptions={toNameOptions(ingredients)}
            onSubmit={(values) => void create(values)}
            submitLabel={copy.products.add}
          />
        ) : null}
      </div>
    </section>
  );
}
