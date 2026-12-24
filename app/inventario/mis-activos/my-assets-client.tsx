"use client";
import LocalizedClient from "../../components/localization/client";
import { useEffect, useMemo, useState } from "react";
import { createAssetReader } from "../../../lib/inventory/asset-reader.mjs";
import { MyInventoryAssets } from "../../../components/inventory/MyInventoryAssets";
import { useInventoryRpc } from "../inventory-client";
import { MyInventoryDocuments } from "../../../components/inventory/InventoryAssetDocuments";
import { MyInventoryIncidents } from "../../../components/inventory/MyInventoryIncidents";

import styles from "../../../components/inventory/inventory.module.css";

type Items = Parameters<typeof MyInventoryAssets>[0]["items"];

export function MyAssetsClient({ organizationId }: { organizationId: string }) {
  const rpc = useInventoryRpc();
  const reader = useMemo(() => createAssetReader(rpc, organizationId), [rpc, organizationId]);
  const [pages, setPages] = useState<Items>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [after, setAfter] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    let active = true;
    setState("loading");
    reader.mine({ after }).then(r => {
      if (!active) return;
      setPages(prev => (after ? [...prev, ...r.items] : r.items));
      setCursor(r.nextCursor);
      setState("ready");
    }).catch(() => { if (active) setState("error"); });
    return () => { active = false; };
  }, [reader, after, retry]);
  return (
    <LocalizedClient><div className={`min-w-0 space-y-4 ${styles.surface}`} aria-busy={state === "loading"}>
      {state === "error" ? <p role="alert" className="rounded-xl border border-slate-300 p-4 text-sm dark:border-slate-700">No se pudieron consultar tus activos. <button type="button" className="underline" onClick={() => setRetry(v => v + 1)}>Reintentar</button></p> : null}
      {pages.length > 0 || state === "ready" ? <MyInventoryAssets items={pages} /> : null}
      {state === "loading" ? <p role="status">Consultando tus activos…</p> : null}
      {cursor && state === "ready" ? <button type="button" className="rounded-xl border border-emerald-600 px-4 py-2 text-sm font-semibold" onClick={() => setAfter(cursor)}>Cargar más</button> : null}
      <MyInventoryDocuments rpc={rpc} organizationId={organizationId} />
      <MyInventoryIncidents rpc={rpc} organizationId={organizationId} assets={pages.map(a => ({ id: a.id, name: a.name, tag: a.tag }))} />
      <p className="text-xs opacity-70">Solo puedes consultar tu custodia. Las asignaciones y devoluciones las registra el responsable de inventario de tu empresa.</p>
    </div></LocalizedClient>
  );
}
