"use client";
import type { InventoryDraft, OutboxSummary } from "../../lib/inventory/offline-outbox.mjs";

type Props = {
  drafts: readonly InventoryDraft[];
  summary: OutboxSummary;
  online: boolean;
  syncing: boolean;
  onSync: () => void;
  /** choice "retry" needs a fresh server snapshot; the parent reads it before calling. */
  onResolve: (draftId: string, choice: "discard" | "retry") => void;
  onDelete: (draftId: string) => void;
  onEdit: (draftId: string) => void;
};
const field = "w-full min-w-0 rounded-xl border border-slate-300 bg-white/80 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900";
const statusLabel: Record<InventoryDraft["status"], string> = {
  pending: "Pendiente de sincronizar",
  syncing: "Sincronizando…",
  synced: "Sincronizado",
  conflict: "Conflicto: revisa antes de sincronizar",
  failed: "Falló: reintenta sin cambiar los datos",
};
const kindLabel: Record<InventoryDraft["kind"], string> = {
  stock: "Movimiento",
  count_submit: "Conteo",
  purchase_receive: "Recepción de compra",
};
export function InventoryOfflineStatus({ drafts, summary, online, syncing, onSync, onResolve, onDelete, onEdit }: Props) {
  const visible = drafts.filter((d) => d.status !== "synced");
  return (
    <section aria-label="Borradores sin conexión" className="min-w-0 space-y-4 rounded-2xl border border-slate-300/60 p-4 dark:border-slate-700">
      <h3 className="text-lg font-semibold">Borradores sin conexión</h3>
      <p className="text-sm opacity-80">
        {online ? "Tienes conexión." : "Sin conexión: los borradores se guardan en este dispositivo."}{" "}
        Los borradores no descuentan existencias hasta que el servidor los confirma.
      </p>
      <p className="text-sm" aria-live="polite">
        Pendientes: {summary.pending} · En conflicto: {summary.conflict} · Fallidos: {summary.failed} · Sincronizados: {summary.synced}
      </p>
      <button type="button" className={field} disabled={!online || syncing || summary.pending + summary.failed === 0} onClick={onSync}>
        {syncing ? "Sincronizando…" : "Sincronizar ahora"}
      </button>
      {visible.length === 0 ? (
        <p className="text-sm opacity-80">No hay borradores pendientes.</p>
      ) : (
        <ul className="space-y-3">
          {visible.map((d) => (
            <li key={d.id} className="min-w-0 space-y-2 rounded-xl border border-slate-300/60 p-3 dark:border-slate-700">
              <p className="text-sm font-medium">{kindLabel[d.kind]} · {statusLabel[d.status]}</p>
              <p className="text-xs opacity-80">Guardado: {new Date(d.createdAt).toLocaleString("es-MX")} · Intentos: {d.attempts}</p>
              {d.lastError ? <p className="text-sm text-red-700 dark:text-red-300">{d.lastError}</p> : null}
              {d.status === "conflict" && d.conflict ? (
                <div className="space-y-2">
                  <p className="text-sm">Las existencias cambiaron en el servidor desde que guardaste este borrador. Elige qué hacer:</p>
                  <ul className="list-disc space-y-1 pl-5 text-sm">
                    {d.conflict.details.map((c, i) => (
                      <li key={i}>
                        {c.type === "insufficient" ? `Faltan existencias: necesitas ${c.required ?? "?"} y hay ${c.available ?? "?"} disponibles.` : null}
                        {c.type === "balance_changed" ? `El saldo cambió: era ${c.snapshotPhysical ?? "?"} y ahora es ${c.serverPhysical ?? "?"} en el servidor.` : null}
                        {c.type === "missing" ? "El producto o lote ya no tiene existencias en esta ubicación." : null}
                        {c.type === "server_rejected" ? "El servidor rechazó el borrador: revisa las existencias y el lote." : null}
                      </li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={field} onClick={() => onResolve(d.id, "retry")}>Reintentar con saldo actual</button>
                    <button type="button" className={field} onClick={() => onResolve(d.id, "discard")}>Descartar borrador</button>
                  </div>
                </div>
              ) : null}
              {d.status !== "conflict" && d.status !== "syncing" ? (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={field} onClick={() => onEdit(d.id)}>Editar borrador</button>
                  <button type="button" className={field} onClick={() => onDelete(d.id)}>Eliminar borrador</button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
