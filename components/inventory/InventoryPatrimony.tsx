"use client";
import LocalizedClient from "../../app/components/localization/client";
import { useInventoryLanguage } from "../../lib/inventory/language";
import { useState } from "react";
import type {
  InventoryRpc,
  WorkspaceSnapshot,
} from "../../lib/inventory/workspace.mjs";
type Plan = {
  id: string;
  due: string;
  ready: boolean;
  interval_days: number;
  sku: string;
  name: string;
  status: string | null;
  difference: number | null;
  unit_scale: number;
};
type Value = {
  tag: string;
  name: string;
  original: number;
  residual: number;
  current_minor: number;
  currency: string;
  life_expired: boolean;
};
export function InventoryPatrimony({
  rpc,
  snapshot,
  refresh,
  readonly,
}: {
  rpc: InventoryRpc;
  snapshot: WorkspaceSnapshot;
  refresh: () => void;
  readonly: boolean;
}) {
  const t = useInventoryLanguage();
  const [plans, setPlans] = useState<Plan[]>([]),
    [values, setValues] = useState<Value[]>([]);
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const loc = snapshot.location,
    financial = snapshot.scope.scope === "assets" && loc.can_view_cost;
  async function run(action = "list", data: Record<string, unknown> = {}) {
    setBusy(true);
    setNotice("");
    try {
      const base = {
        p_org: snapshot.access.organization_id,
        p_location: loc.id,
        p_scope: snapshot.scope.scope,
      };
      const reply = await rpc("inventory_patrimony", {
        ...base,
        p_action: action,
        p_data: data,
      });
      if (reply.error || !Array.isArray(reply.data)) throw Error();
      setPlans(reply.data);
      if (action === "start") {
        refresh();
        return;
      }
      if (action !== "list") setNotice(t("Guardado"));
      if (financial) {
        const chart = await rpc("inventory_exchange", {
          ...base,
          p_action: "chart",
          p_kind: "valuation",
          p_data: {},
        });
        if (chart.error || !Array.isArray(chart.data)) throw Error();
        setValues(chart.data);
      }
    } catch {
      setNotice(
        t("No se pudo completar la consulta. Revisa los datos y permisos."),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <LocalizedClient><details
      className="rounded-xl border p-3 text-sm"
      onToggle={(e) => {
        if (e.currentTarget.open) void run();
      }}
    >
      <summary className="cursor-pointer">
        {t("Calendario y auditoría patrimonial")}
      </summary>
      <fieldset
        disabled={busy}
        className="min-w-0 space-y-3 [&_form]:flex [&_form]:flex-wrap [&_form]:gap-2 [&_input]:w-36 [&_input]:border [&_input]:p-2 [&_select]:max-w-full [&_select]:border [&_button]:rounded-lg [&_button]:border [&_button]:p-2"
      >
        {!readonly && loc.can_approve && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run("schedule", {
                ...Object.fromEntries(new FormData(e.currentTarget)),
                id: crypto.randomUUID(),
              });
            }}
          >
            <select required name="product" aria-label="Producto">
              <option value="">{t("Producto sin lote")}</option>
              {snapshot.products
                .filter((p) => !p.tracksLots)
                .map((p) => (
                  <option translate="no" key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
            </select>
            <input type="date" name="due" aria-label={t("Fecha")} required />
            <label>
              {t("Repetir cada días (0 = extraordinario)")}{" "}
              <input
                type="number"
                min={0}
                max={3650}
                name="days"
                defaultValue={0}
                required
              />
            </label>
            <button>{t("Programar conteo")}</button>
          </form>
        )}
        <p role="status">{busy ? t("Consultando…") : notice}</p>
        <p>
          {t("Conteos pendientes")} ·{" "}
          {plans.filter((p) => !p.status && p.ready).length}
        </p>
        {plans.map((p) => (
          <p key={p.id}>
            {p.due} · <span translate="no">{p.sku}</span> · <span translate="no">{p.name}</span> ·{" "}
            {p.interval_days
              ? "Cada " + p.interval_days + " días"
              : t("Extraordinario")}{" "}
            · {p.status ?? t("Programado")}
            {p.difference !== null && (
              <strong>
                {" "}
                {p.difference < 0
                  ? t("Faltante")
                  : p.difference > 0
                    ? t("Sobrante")
                    : t("Conciliado")}{" "}
                {Math.abs(p.difference) / 10 ** p.unit_scale}
              </strong>
            )}
            {!readonly && !p.status && p.ready && loc.can_operate && (
              <button onClick={() => void run("start", { id: p.id })}>
                {t("Iniciar conteo")}
              </button>
            )}
          </p>
        ))}
        {!readonly && snapshot.scope.scope === "assets" && loc.can_approve && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(
                "review",
                Object.fromEntries(new FormData(e.currentTarget)),
              );
            }}
          >
            <input required name="tag" placeholder={t("Código del activo")} />
            <select name="obsolete" aria-label={t("Obsolescencia")}>
              <option value="true">{t("Obsoleto")}</option>
              <option value="false">{t("Vigente")}</option>
            </select>
            <input
              name="reason"
              required
              maxLength={500}
              placeholder={t("Motivo")}
            />
            <button>{t("Registrar dictamen")}</button>
          </form>
        )}
        {financial && (
          <>
            {!readonly && loc.can_approve && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(
                    "value",
                    Object.fromEntries(new FormData(e.currentTarget)),
                  );
                }}
              >
                <input
                  name="tag"
                  required
                  placeholder={t("Código del activo")}
                />
                <label>
                  {t("Adquisición")} <input name="start" type="date" required />
                </label>
                <input
                  name="currency"
                  required
                  pattern="[A-Z]{3}"
                  placeholder={t("Moneda ISO")}
                />
                <label>
                  {t("Valor original (unidad mínima)")}{" "}
                  <input name="original" type="number" min={0} required />
                </label>
                <label>
                  {t("Residual (unidad mínima)")}{" "}
                  <input name="residual" type="number" min={0} required />
                </label>
                <label>
                  {t("Vida útil en meses")}{" "}
                  <input
                    name="months"
                    type="number"
                    min={1}
                    max={1200}
                    required
                  />
                </label>
                <select name="method" aria-label="Depreciación">
                  <option value="linear">{t("Lineal")}</option>
                  <option value="none">{t("Sin depreciación")}</option>
                </select>
                <button>{t("Guardar valoración")}</button>
              </form>
            )}
            <h3>
              {t("Activos valorados")} · {values.length} ·{" "}
              {t("Vida útil agotada")} ·{" "}
              {values.filter((v) => v.life_expired).length}
            </h3>
            {values.map((v) => (
              <div key={v.tag}>
                <p>
                  <span translate="no">{v.tag}</span> · <span translate="no">{v.name}</span> · {t("Actual")} {v.current_minor} /{" "}
                  {v.original} · Residual {v.residual} · {v.currency} (mín.)
                </p>
                <progress
                  aria-label={v.tag}
                  className="w-full accent-emerald-600"
                  value={v.current_minor}
                  max={v.original || 1}
                />
              </div>
            ))}
          </>
        )}
      </fieldset>
    </details></LocalizedClient>
  );
}
