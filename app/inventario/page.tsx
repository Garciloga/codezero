import { notFound } from "next/navigation";
import styles from "../../components/inventory/inventory.module.css";
import Link from "next/link";
import LocalizedContent from "../components/localization/server";
import { inventoryContext } from "../../lib/inventory/page-context";
import { InventoryClient } from "./inventory-client";

export const dynamic = "force-dynamic";

export default async function InventarioPage({ searchParams }: { searchParams: Promise<{ empresa?: string; escanear?: string; alcance?: string; ubicacion?: string }> }) {
  const { empresa, escanear, alcance, ubicacion } = await searchParams;
  const ctx = await inventoryContext(empresa);
  if (!ctx) notFound();
  const scanner = escanear === "1" ? { scope: alcance, location: ubicacion } : undefined;
  return (
    <LocalizedContent><main className={styles.shell}>
      <p translate="no" className="text-xs opacity-70">{ctx.organizationName}</p>
      {ctx.assets ? <Link className="inline-block rounded-xl border border-emerald-600/60 px-3 py-2 text-sm" href={`/inventario/mis-activos?empresa=${ctx.organizationId}`}>Mis activos</Link> : null}
      <InventoryClient actor={ctx.userId} organizationId={ctx.organizationId} scanner={scanner} />
    </main></LocalizedContent>
  );
}
