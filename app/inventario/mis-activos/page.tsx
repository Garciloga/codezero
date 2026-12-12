import { notFound } from "next/navigation";
import styles from "../../../components/inventory/inventory.module.css";
import { inventoryContext } from "../../../lib/inventory/page-context";
import { MyAssetsClient } from "./my-assets-client";

export const dynamic = "force-dynamic";

export default async function MisActivosPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  const { empresa } = await searchParams;
  const ctx = await inventoryContext(empresa);
  if (!ctx || !ctx.assets) notFound();
  return (
    <main className={`${styles.shell} ${styles.personal}`}>
      <p className="text-xs opacity-70">{ctx.organizationName} · Inventory Assets</p>
      <MyAssetsClient key={ctx.organizationId} organizationId={ctx.organizationId} />
    </main>
  );
}
