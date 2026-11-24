import { notFound } from "next/navigation";
import { inventoryContext } from "../../../lib/inventory/page-context";
import { MyAssetsClient } from "./my-assets-client";

export const dynamic = "force-dynamic";

export default async function MisActivosPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  const { empresa } = await searchParams;
  const ctx = await inventoryContext(empresa);
  if (!ctx || !ctx.assets) notFound();
  return (
    <main className="mx-auto w-full max-w-4xl min-w-0 space-y-4 px-4 py-6">
      <p className="text-xs opacity-70">{ctx.organizationName} · Inventory Assets</p>
      <MyAssetsClient organizationId={ctx.organizationId} />
    </main>
  );
}
