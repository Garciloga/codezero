import { localeContext } from "../../../lib/localization/server";
import { st } from "../../../lib/screening/i18n";
import { BILLING_MODE_LABEL, money } from "../../../lib/screening/model";
import { dateLocale, requireScreening } from "../../../lib/screening/server";
import { ActionForm } from "../ui";
import * as A from "../ops-actions";
import { ScreeningNav } from "../nav";
import { BuyCredits } from "../buy-credits";
import s from "../../desempeno/desempeno.module.css";

const KIND: Record<string, string> = { charge: "Cargo", credit_purchase: "Compra de créditos", credit_consumption: "Consumo de créditos", refund: "Reembolso / reversión", adjustment: "Ajuste" };
const STATUS: Record<string, string> = { pending_pricing: "Pendiente de precio", test: "Modo prueba", manual: "Manual", posted: "Registrado", void: "Anulado" };

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ empresa?: string; cliente?: string; compra?: string }> }) {
  const { locale } = await localeContext();
  const t = (v: string) => st(locale, v);
  const sp = await searchParams;
  const ctx = await requireScreening(sp.empresa, "billing");
  const { supabase } = ctx;
  const org = ctx.current.organizationId, dl = dateLocale(locale);
  let lq = supabase.from("screening_usage_ledger").select("id,client_id,case_id,service_code,kind,credits,amount_cents,provider_cost_cents,currency,status,note,created_at")
    .eq("organization_id", org).order("created_at", { ascending: false }).limit(300);
  if (sp.cliente) lq = lq.eq("client_id", sp.cliente);
  const [settings, clients, services, ledger, quotes, discounts] = await Promise.all([
    supabase.from("screening_org_settings").select("currency,billing_mode,real_charges_enabled,tax_rate_bp").eq("organization_id", org).maybeSingle(),
    supabase.from("screening_clients").select("id,name,credit_balance").eq("organization_id", org).order("name"),
    supabase.from("screening_services").select("code,name,price_cents,currency").eq("organization_id", org).eq("active", true).order("code"),
    lq,
    supabase.from("screening_quotes").select("id,client_id,items,subtotal_cents,discount_cents,tax_cents,total_cents,currency,status,valid_until,missing_prices,created_at").eq("organization_id", org).order("created_at", { ascending: false }).limit(30),
    supabase.from("screening_volume_discounts").select("min_units,percent_bp").eq("organization_id", org).order("min_units"),
  ]);
  const cur = settings.data?.currency ?? "MXN";
  const cname = (id: string | null) => clients.data?.find(c => c.id === id)?.name ?? t("Interno");
  const clientOpts = (clients.data ?? []).map(c => ({ id: c.id, label: c.name }));
  const svcOpts = (services.data ?? []).map(v => ({ id: v.code, label: `${v.code} · ${v.name}${v.price_cents === null ? " (" + t("sin precio") + ")" : ""}` }));
  const hid = { organizationId: org };

  return (
    <main className={s.page}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t("Background Screening")}</p>
        <header className="gx-heading"><h1>{t("Facturación y créditos")}</h1></header>
        <p className={s.lead}>{t("Consumos idempotentes, créditos prepagados, cotizaciones, descuentos por volumen, cancelaciones y devoluciones.")}</p>
        <ScreeningNav locale={locale} roles={ctx.roles} current={ctx.current} active="/screening/facturacion" />
      </header>
      <p className={s.callout} role="status">
        {t("Modelo")}: {t(BILLING_MODE_LABEL[settings.data?.billing_mode ?? "per_case"])} · {t("Cobros reales")}: {settings.data?.real_charges_enabled ? t("Habilitados") : t("Deshabilitados: los movimientos se registran en modo prueba o manual hasta la autorización del propietario.")}
      </p>

      <BuyCredits locale={locale} dl={dl} clients={clientOpts} from="billing" notice={sp.compra} />

      <section className={s.panel}>
        <h2>{t("Créditos por cliente")}</h2>
        <ul className={s.list}>{(clients.data ?? []).map(c => <li key={c.id}><span>{c.name}</span><span className={s.num}>{c.credit_balance} {t("créditos")}</span></li>)}</ul>
        <ActionForm action={A.addCreditsAction} submit="Registrar créditos" hidden={hid} closable="Agregar o ajustar créditos" fields={[
          { name: "clientId", label: "Cliente", type: "select", required: true, options: clientOpts },
          { name: "credits", label: "Créditos (negativo para ajuste)", type: "number", required: true, min: -100000, max: 100000 },
          { name: "idempotencyKey", label: "Clave de operación (ej. folio de pago) para evitar duplicados", max: 160 },
          { name: "note", label: "Nota", max: 400 },
        ]} />
      </section>

      <section className={s.panel}>
        <h2>{t("Cotizaciones")}</h2>
        <ul className={s.list}>{(quotes.data ?? []).map(q => (
          <li key={q.id}>
            <span>{cname(q.client_id)} · {(q.items as { service: string; quantity: number }[]).map(i => `${i.quantity}× ${i.service}`).join(", ")}</span>
            <span className={s.muted}>{q.missing_prices ? t("Sin total: faltan precios aprobados") : `${t("Subtotal")} ${money(q.subtotal_cents, q.currency, dl)} · ${t("Descuento")} ${money(q.discount_cents, q.currency, dl)} · ${t("Impuestos")} ${money(q.tax_cents, q.currency, dl)} · ${t("Total")} ${money(q.total_cents, q.currency, dl)}`} · {t("Vigente hasta")} {q.valid_until}</span>
          </li>
        ))}</ul>
        <ActionForm action={A.createQuoteAction} submit="Crear cotización" hidden={hid} closable="Nueva cotización" fields={[
          { name: "clientId", label: "Cliente", type: "select", options: clientOpts },
          { name: "service", label: "Servicio 1", type: "select", required: true, options: svcOpts }, { name: "quantity", label: "Cantidad 1", type: "number", required: true, min: 1, defaultValue: "1" },
          { name: "service", label: "Servicio 2", type: "select", options: svcOpts }, { name: "quantity", label: "Cantidad 2", type: "number", min: 0, defaultValue: "0" },
          { name: "service", label: "Servicio 3", type: "select", options: svcOpts }, { name: "quantity", label: "Cantidad 3", type: "number", min: 0, defaultValue: "0" },
          { name: "validDays", label: "Vigencia (días)", type: "number", min: 1, max: 90, defaultValue: "15" },
        ]} />
      </section>

      <section className={s.panel}>
        <h2>{t("Descuentos por volumen")}</h2>
        <ul className={s.list}>{(discounts.data ?? []).map(d => <li key={d.min_units}><span>≥ {d.min_units} {t("unidades")}</span><span className={s.num}>{(d.percent_bp / 100).toFixed(2)}%</span></li>)}</ul>
        <ActionForm action={A.saveDiscountAction} submit="Guardar" hidden={hid} closable="Agregar descuento" fields={[
          { name: "minUnits", label: "Desde (unidades)", type: "number", required: true, min: 2 },
          { name: "percent", label: "Descuento % (0 elimina el escalón)", type: "number", required: true, min: 0, max: 90, step: "0.01" },
        ]} />
      </section>

      <section className={s.panel}>
        <h2>{t("Historial de transacciones")}</h2>
        <form className={s.inline} method="get"><input type="hidden" name="empresa" value={org} />
          <label className={s.label}>{t("Cliente")}<select className={s.input} name="cliente" defaultValue={sp.cliente ?? ""}><option value="">{t("Todos")}</option>{(clients.data ?? []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <button className={s.btn} type="submit">{t("Filtrar")}</button>
        </form>
        <div className={s.tableWrap}><table className={s.table}>
          <thead><tr><th>{t("Fecha")}</th><th>{t("Cliente")}</th><th>{t("Concepto")}</th><th>{t("Servicio")}</th><th>{t("Créditos")}</th><th>{t("Importe")}</th><th>{t("Costo proveedor")}</th><th>{t("Estado")}</th></tr></thead>
          <tbody>{(ledger.data ?? []).map(l => (
            <tr key={l.id}><td>{new Date(l.created_at).toLocaleDateString(dl)}</td><td>{cname(l.client_id)}</td><td>{t(KIND[l.kind] ?? l.kind)}{l.note ? " · " + l.note : ""}</td><td>{l.service_code ?? "—"}</td>
              <td>{l.credits || ""}</td><td>{money(l.amount_cents, l.currency ?? cur, dl)}</td><td>{money(l.provider_cost_cents, l.currency ?? cur, dl)}</td><td>{t(STATUS[l.status] ?? l.status)}</td></tr>
          ))}</tbody>
        </table></div>
      </section>
    </main>
  );
}
