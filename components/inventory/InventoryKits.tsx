"use client";
import { useMemo, useState, type FormEvent } from "react";
import {
  computeConsumption, kitQuantityFromBaseUnits, kitQuantityToBaseUnits,
  validateAvailability, validateKitDefinition,
} from "../../lib/inventory/kits.mjs";
import type { BalanceLine, KitDefinition, KitLine } from "../../lib/inventory/kits.mjs";

export type KitSummary = { id: string; name: string; version: number; status: "draft" | "active" | "archived"; lines: KitLine[]; outputProductId: string | null; outputQuantity: number | null };
export type ProductionSummary = { id: string; kitId: string; kitName: string; version: number; quantity: number; status: "produced" | "reversed"; createdAt: string };
type ProductOption = { value: string; label: string; unitScale: number; tracksLots: boolean };
type Props = {
  kits: readonly KitSummary[];
  productions: readonly ProductionSummary[];
  products: readonly ProductOption[];
  balances: readonly BalanceLine[];
  locationId: string;
  busy: boolean;
  onCreateKit: (def: KitDefinition) => Promise<{ ok: true } | { ok: false; message: string }>;
  onProduce: (args: { kitId: string; version: number; quantity: number; reason: string }) => Promise<{ ok: true } | { ok: false; message: string }>;
  onReverse: (productionId: string, reason: string) => Promise<{ ok: true } | { ok: false; message: string }>;
};
const field = "w-full min-w-0 rounded-xl border border-slate-300 bg-white/80 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900";

export function InventoryKits({ kits, productions, products, balances, locationId, busy, onCreateKit, onProduce, onReverse }: Props) {
  const [kitName, setKitName] = useState("");
  const [kitDescription, setKitDescription] = useState("");
  const [lines, setLines] = useState<Array<{ productId: string; amount: string }>>([{ productId: "", amount: "" }]);
  const [selectedKitId, setSelectedKitId] = useState("");
  const [produceQty, setProduceQty] = useState("1");
  const [reason, setReason] = useState("");
  const [reverseReason, setReverseReason] = useState("");
  const [status, setStatus] = useState<{ kind: "error" | "success"; message: string } | null>(null);

  const selectedKit = kits.find((k) => k.id === selectedKitId) ?? null;
  const kitQty = Number(produceQty);
  const consumption = useMemo(() => {
    if (!selectedKit || !Number.isSafeInteger(kitQty) || kitQty < 1) return null;
    try { return computeConsumption(selectedKit.lines, kitQty); } catch { return null; }
  }, [selectedKit, kitQty]);
  const availability = useMemo(() => {
    if (!consumption) return null;
    try { return validateAvailability(consumption, balances, locationId); } catch { return null; }
  }, [consumption, balances, locationId]);

  function productLabel(id: string) { return products.find((p) => p.value === id)?.label ?? id; }

  async function createKit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setStatus(null);
    try {
      const parsed = lines.map((l) => {
        const p = products.find((x) => x.value === l.productId);
        if (!p) throw new Error("Selecciona un producto en cada componente.");
        return { productId: l.productId, quantity: kitQuantityToBaseUnits(l.amount, p.unitScale), unit: "unidad", unitScale: p.unitScale, lotId: null };
      });
      const def = validateKitDefinition({ name: kitName, description: kitDescription || null, lines: parsed, outputProductId: null, outputQuantity: undefined });
      const r = await onCreateKit(def);
      if (!r.ok) { setStatus({ kind: "error", message: r.message }); return; }
      setStatus({ kind: "success", message: "Kit guardado como borrador (versión 1). Actívalo desde Ajustes de inventario." }); setKitName(""); setKitDescription(""); setLines([{ productId: "", amount: "" }]);
    } catch (err) { setStatus({ kind: "error", message: err instanceof Error ? err.message : "Revisa los datos del kit." }); }
  }

  async function produce(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !selectedKit) return;
    setStatus(null);
    if (!availability?.ok) { setStatus({ kind: "error", message: "Faltan existencias para uno o más componentes. Revisa la lista antes de producir." }); return; }
    if (!reason.trim()) { setStatus({ kind: "error", message: "Escribe el motivo de la producción." }); return; }
    const r = await onProduce({ kitId: selectedKit.id, version: selectedKit.version, quantity: kitQty, reason: reason.trim() });
    if (!r.ok) { setStatus({ kind: "error", message: r.message }); return; }
    setStatus({ kind: "success", message: "Producción confirmada por el servidor. Los componentes se descontaron en una sola operación." }); setReason("");
  }

  async function reverse(productionId: string) {
    if (busy) return;
    setStatus(null);
    if (!reverseReason.trim()) { setStatus({ kind: "error", message: "Escribe el motivo de la reversión." }); return; }
    const r = await onReverse(productionId, reverseReason.trim());
    if (!r.ok) { setStatus({ kind: "error", message: r.message }); return; }
    setStatus({ kind: "success", message: "Producción revertida: los componentes volvieron a existencias y quedó el registro." }); setReverseReason("");
  }

  return (
    <section aria-label="Kits y recetas" className="min-w-0 space-y-4 rounded-2xl border border-slate-300/60 p-4 dark:border-slate-700">
      <h3 className="text-lg font-semibold">Kits y recetas</h3>
      <p className="text-sm opacity-80">Un kit consume sus componentes en una sola operación. Si falta un componente, no se descuenta ninguno. La reversión devuelve los componentes y deja el registro en el historial.</p>

      <form onSubmit={createKit} aria-label="Definir kit" className="space-y-3">
        <h4 className="font-medium">Definir kit</h4>
        <label className="block space-y-1 text-sm font-medium"><span>Nombre del kit *</span><input className={field} required value={kitName} onChange={(e) => setKitName(e.target.value)} maxLength={160} /></label>
        <label className="block space-y-1 text-sm font-medium"><span>Descripción</span><input className={field} value={kitDescription} onChange={(e) => setKitDescription(e.target.value)} maxLength={500} /></label>
        {lines.map((l, i) => (
          <div key={i} className="grid min-w-0 gap-2 md:grid-cols-2">
            <label className="block space-y-1 text-sm font-medium"><span>Componente {i + 1} *</span>
              <select className={field} required value={l.productId} onChange={(e) => setLines((prev) => prev.map((x, j) => (j === i ? { ...x, productId: e.target.value } : x)))}>
                <option value="">Seleccionar</option>
                {products.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </label>
            <label className="block space-y-1 text-sm font-medium"><span>Cantidad por kit *</span>
              <input className={field} required inputMode="decimal" value={l.amount} onChange={(e) => setLines((prev) => prev.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
            </label>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={field} disabled={lines.length >= 100} onClick={() => setLines((prev) => [...prev, { productId: "", amount: "" }])}>Agregar componente</button>
          <button type="submit" className={field} disabled={busy}>Guardar kit</button>
        </div>
      </form>

      <form onSubmit={produce} aria-label="Ejecutar producción" className="space-y-3">
        <h4 className="font-medium">Ejecutar producción</h4>
        <label className="block space-y-1 text-sm font-medium"><span>Kit *</span>
          <select className={field} required value={selectedKitId} onChange={(e) => setSelectedKitId(e.target.value)}>
            <option value="">Seleccionar</option>
            {kits.filter((k) => k.status === "active").map((k) => <option key={k.id} value={k.id}>{k.name} · v{k.version}</option>)}
          </select>
        </label>
        <label className="block space-y-1 text-sm font-medium"><span>Cantidad de kits *</span><input className={field} required inputMode="numeric" value={produceQty} onChange={(e) => setProduceQty(e.target.value)} /></label>
        {consumption ? (
          <ul className="space-y-1 text-sm">
            {consumption.map((c) => {
              const shortage = availability?.shortages.find((s) => s.productId === c.productId);
              return <li key={c.productId}>{productLabel(c.productId)}: {kitQuantityFromBaseUnits(c.total, c.unitScale)} {shortage ? `· Faltan ${kitQuantityFromBaseUnits(shortage.required - shortage.available, c.unitScale)} (hay ${kitQuantityFromBaseUnits(shortage.available, c.unitScale)})` : "· Suficiente"}</li>;
            })}
          </ul>
        ) : null}
        <label className="block space-y-1 text-sm font-medium"><span>Motivo *</span><input className={field} required value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} /></label>
        <button type="submit" className={field} disabled={busy || !selectedKit || !availability?.ok}>Producir</button>
      </form>

      <div className="space-y-3">
        <h4 className="font-medium">Producciones</h4>
        {productions.length === 0 ? <p className="text-sm opacity-80">Aún no hay producciones en esta ubicación.</p> : null}
        <ul className="space-y-2">
          {productions.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-300/60 p-3 text-sm dark:border-slate-700">
              <span>{p.kitName} · v{p.version} · {p.quantity} kit(s) · {p.status === "produced" ? "Producida" : "Revertida"}</span>
              {p.status === "produced" ? (
                <span className="flex min-w-0 flex-1 gap-2">
                  <input className={field} placeholder="Motivo de la reversión" value={reverseReason} onChange={(e) => setReverseReason(e.target.value)} maxLength={500} />
                  <button type="button" className={field} disabled={busy} onClick={() => reverse(p.id)}>Revertir</button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
      {status ? <p role="status" className={status.kind === "error" ? "text-sm text-red-700 dark:text-red-300" : "text-sm text-emerald-700 dark:text-emerald-300"}>{status.message}</p> : null}
    </section>
  );
}
