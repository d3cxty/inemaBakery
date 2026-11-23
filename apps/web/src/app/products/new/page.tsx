"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PageHeader, type PublicRole } from "../../../components/app-shell";
import { ProductForm } from "../../../components/product-form";
import { ErrorState, Skeleton } from "../../../components/ui";
import { apiFetch } from "../../../lib/api";
import { copy } from "../../../lib/copy";

export default function NewProductPage() {
  const router = useRouter();
  const [role, setRole] = useState<PublicRole | undefined>();
  const [loadError, setLoadError] = useState("");

  const load = () => {
    setLoadError("");
    return apiFetch<{ user: { role: PublicRole } }>("/auth/me")
      .then((auth) => setRole(auth.user.role))
      .catch((reason: unknown) => {
        setRole(undefined);
        setLoadError(reason instanceof Error ? reason.message : copy.screens.retryLoad);
      });
  };

  useEffect(() => { void load(); }, []);

  const create = async (values: { name: string; active: boolean }) => {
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
          <ProductForm mode="create" onSubmit={(values) => void create(values)} submitLabel={copy.products.add} />
        ) : null}
      </div>
    </section>
  );
}
