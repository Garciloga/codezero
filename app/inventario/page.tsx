import { notFound } from "next/navigation";
import Link from "next/link";
import { inventoryContext } from "../../lib/inventory/page-context";
import { InventoryClient } from "./inventory-client";

export const dynamic = "force-dynamic";

export default async function InventarioPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  const { empresa } = await searchParams;
  const ctx = await inventoryContext(empresa);
  if (!ctx) notFound();
  return (
    <main className="mx-auto w-full max-w-6xl min-w-0 space-y-4 px-4 py-6">
      <p className="text-xs opacity-70">{ctx.organizationName}</p>
      {ctx.assets ? <Link className="inline-block rounded-xl border border-emerald-600/60 px-3 py-2 text-sm" href={`/inventario/mis-activos?empresa=${ctx.organizationId}`}>Mis activos</Link> : null}
      <InventoryClient organizationId={ctx.organizationId} />
    </main>
  );
}
