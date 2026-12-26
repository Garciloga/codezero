"use client";

import LocalizedClient from "../../app/components/localization/client";
import { useEffect, useState } from "react";
import { fromBaseUnits } from "../../lib/inventory/lots.mjs";
import type { InventoryRpc, InventoryScopeId } from "../../lib/inventory/workspace.mjs";
import styles from "./inventory.module.css";

const movementNames: Record<string, string> = {
  receive: "Entrada", sale: "Venta", consume: "Consumo interno", waste: "Merma",
  customer_return: "Devolución de cliente", supplier_return: "Devolución a proveedor",
  adjust_in: "Ajuste de entrada", adjust_out: "Ajuste de salida", reserve: "Reserva",
  release: "Liberación de reserva", fulfill: "Surtido de reserva", dispatch: "Despacho",
  transfer_receive: "Recepción de transferencia",
};

type Movement = {
  id: string;
  kind: string;
  quantity: number;
  unit_scale: number;
  unit: string;
  effective_at: string;
  recorded_at: string;
  reason: string;
  lot_code: string | null;
  actor_name: string;
};

const pageSize = 50;
const button = "rounded-xl border px-3 py-2 text-sm disabled:opacity-50";
const date = new Intl.DateTimeFormat("es-MX", { dateStyle: "short", timeStyle: "short" });

export function InventoryMovementHistory({ rpc, organizationId, locationId, scope, product, onClose }: {
  rpc: InventoryRpc;
  organizationId: string;
  locationId: string;
  scope: InventoryScopeId;
  product: { id: string; name: string };
  onClose: () => void;
}) {
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [rows, setRows] = useState<Movement[] | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const cursor = cursors.at(-1) ?? null;

  useEffect(() => {
    let active = true;
    setRows(null);
    setError(false);
    Promise.resolve(rpc("inventory_movement_history", {
      p_org: organizationId, p_location: locationId, p_scope: scope, p_product: product.id,
      p_before: cursor, p_limit: pageSize,
    })).then(({ data, error }) => {
      if (error || !Array.isArray(data)) throw Error("Movimientos no disponibles");
      if (active) setRows(data);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [rpc, organizationId, locationId, scope, product.id, cursor, retry]);

  return <LocalizedClient><section className="min-w-0 space-y-4" aria-label="Historial de movimientos">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><h3 className="text-lg font-semibold">Historial de movimientos</h3><p translate="no" className="text-sm">{product.name}</p></div>
      <button type="button" className={button} onClick={onClose}>Volver a existencias</button>
    </header>
    {error ? <div role="alert">No se pudieron consultar los movimientos. <button type="button" className="underline" onClick={() => setRetry(n => n + 1)}>Reintentar</button></div>
      : !rows ? <p role="status">Consultando movimientos…</p>
      : rows.length === 0 ? <p>No hay movimientos en esta página.</p>
      : <div className={styles.table} tabIndex={0} role="region" aria-label="Movimientos registrados">
        <table className="w-full min-w-[44rem] text-left text-sm">
          <thead><tr>{["Fecha efectiva / Registro", "Movimiento", "Cantidad", "Lote", "Responsable", "Motivo"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{rows.map(row => <tr key={row.id} className="border-t border-slate-300 dark:border-slate-700">
            <td><time dateTime={row.effective_at}>{date.format(new Date(row.effective_at))}</time><time dateTime={row.recorded_at} className="block text-xs opacity-80">{date.format(new Date(row.recorded_at))}</time></td>
            <td>{movementNames[row.kind] ?? row.kind}</td><td className="tabular-nums">{fromBaseUnits(row.quantity, row.unit_scale)} <span translate="no">{row.unit}</span></td>
            <td>{row.lot_code ?? "—"}</td><td translate="no">{row.actor_name}</td><td translate="no">{row.reason}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    <div className="flex flex-wrap items-center gap-3 text-sm" role="group" aria-label="Paginación de movimientos">
      <button type="button" className={button} disabled={cursors.length === 1} onClick={() => setCursors(v => v.slice(0, -1))}>Anterior</button>
      <span>Página {cursors.length}</span>
      <button type="button" className={button} disabled={rows?.length !== pageSize} onClick={() => {
        const next = rows?.at(-1)?.id;
        if (next) setCursors(v => [...v, next]);
      }}>Siguiente</button>
    </div>
  </section></LocalizedClient>;
}
