"use client";

import LocalizedClient from "../../app/components/localization/client";
import { useRef, useState, type FormEvent } from "react";
import type { InventoryRpc } from "../../lib/inventory/workspace.mjs";

export type Warranty = {
  acquired_on: string | null;
  warranty_until: string | null;
  supplier_id: string | null;
  supplier_name: string | null;
};

const button = "rounded-xl border px-3 py-2 text-sm";
const field = "block w-full rounded-xl border px-3 py-2 text-sm";

export function InventoryAssetWarranty({ rpc, organizationId, assetId, initial, suppliers }: {
  rpc: InventoryRpc;
  organizationId: string;
  assetId: string;
  initial: Warranty;
  suppliers: readonly { value: string; label: string }[];
}) {
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(initial);
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const request = useRef<{ fingerprint: string; id: string } | null>(null);
  const locked = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    setNotice(null);
    if (form.acquired_on && form.warranty_until && form.warranty_until < form.acquired_on) {
      setNotice({ ok: false, text: "La fecha de vencimiento debe ser igual o posterior a la de compra." });
      return;
    }
    const fingerprint = JSON.stringify(form);
    if (request.current?.fingerprint !== fingerprint) request.current = { fingerprint, id: crypto.randomUUID() };
    locked.current = true;
    setBusy(true);
    try {
      const { data, error } = await rpc("inventory_warranty_set", {
        p_org: organizationId, p_asset: assetId, p_request: request.current.id,
        p_acquired: form.acquired_on, p_until: form.warranty_until, p_supplier: form.supplier_id,
      });
      if (error || (data as { ok?: boolean } | null)?.ok !== true) throw Error("Warranty update failed");
      setSaved(form);
      setEditing(false);
      request.current = null;
      setNotice({ ok: true, text: "Garantía guardada." });
    } catch {
      setNotice({ ok: false, text: "No se pudo guardar la garantía. Revisa los datos y tus permisos." });
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return <LocalizedClient><section className="min-w-0 space-y-3 rounded-2xl border p-4" aria-label="Garantía del activo">
    <header className="flex flex-wrap items-start justify-between gap-2">
      <div><h3 className="font-semibold">Garantía del activo</h3>
        <p className="text-sm">Vence: {saved.warranty_until ?? "Sin fecha"}{saved.supplier_name ? ` · ${saved.supplier_name}` : ""}</p>
      </div>
      <button className={button} type="button" aria-pressed={editing} disabled={busy} onClick={() => {
        setEditing(!editing); setForm(saved); setNotice(null);
      }}>{editing ? "Cerrar edición" : "Editar garantía"}</button>
    </header>
    {editing ? <form onSubmit={submit} className="space-y-3">
      <fieldset disabled={busy} className="grid gap-3 md:grid-cols-3">
        <label className="text-sm">Fecha de compra<input className={field} type="date" value={form.acquired_on ?? ""} onChange={e => setForm(v => ({ ...v, acquired_on: e.target.value || null }))} /></label>
        <label className="text-sm">Vencimiento de garantía<input className={field} type="date" value={form.warranty_until ?? ""} onChange={e => setForm(v => ({ ...v, warranty_until: e.target.value || null }))} /></label>
        <label className="text-sm">Proveedor<select className={field} value={form.supplier_id ?? ""} onChange={e => {
          const supplier = suppliers.find(x => x.value === e.target.value);
          setForm(v => ({ ...v, supplier_id: supplier?.value ?? null, supplier_name: supplier?.label ?? null }));
        }}>
          <option value="">Sin proveedor</option>
          {saved.supplier_id && !suppliers.some(s => s.value === saved.supplier_id) ? <option value={saved.supplier_id}>{saved.supplier_name ?? "Proveedor registrado"}</option> : null}
          {suppliers.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select></label>
      </fieldset>
      <button className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold" type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar garantía"}</button>
    </form> : null}
    {notice ? <p role={notice.ok ? "status" : "alert"}>{notice.text}</p> : null}
  </section></LocalizedClient>;
}
