import { localeContext } from "../../../lib/localization/server";
import { performanceText } from "../../../lib/perf/i18n";
import { createServerSupabase } from "../../../lib/supabase-server";
import { perf360CheckoutMode, perf360Packages } from "../../../lib/perf/credits-server";
import { BuyPackageButton } from "./buy-package-button";
import s from "../desempeno.module.css";

type Summary = { plan?: string | null; planLabel?: string | null; seatLimit?: number | null; includedPerYear?: number; includedUsed?: number;
  purchasedAvailable?: number; purchasedUsed?: number; purchasedExpired?: number; refunded?: number };

/** Capacidad contratada y utilizada de ciclos 360°, historial y compra de paquetes grupales. */
export async function CreditsPanel({ organizationId, summary }: { organizationId: string; summary: Record<string, unknown> | null }) {
  const { locale } = await localeContext();
  const t = (v: string) => performanceText(locale, v);
  const sm = (summary ?? {}) as Summary;
  const supabase = await createServerSupabase();
  const { data: ledger } = await supabase.from("perf_360_credit_ledger")
    .select("id,entry_kind,quantity,package_key,capacity,valid_until,cycle_id,created_at,note")
    .eq("organization_id", organizationId).order("created_at", { ascending: false }).limit(20);
  const checkout = perf360CheckoutMode();
  const packages = perf360Packages();
  const includedLeft = Math.max(0, (sm.includedPerYear ?? 0) - (sm.includedUsed ?? 0));
  return <section className={s.panel} aria-labelledby="perf-credits">
    <h2 id="perf-credits">{t("Ciclos 360° contratados")}</h2>
    <div className={s.kpis}>
      <div className={s.kpi}><strong>{sm.planLabel ?? t("Sin plan de catálogo")}</strong><span>{t("Plan vigente")}{sm.seatLimit ? ` · ${sm.seatLimit} ${t("licencias")}` : ""}</span></div>
      <div className={s.kpi}><strong>{includedLeft}/{sm.includedPerYear ?? 0}</strong><span>{t("Incluidos disponibles este año")}</span></div>
      <div className={s.kpi}><strong>{sm.purchasedAvailable ?? 0}</strong><span>{t("Paquetes comprados disponibles")}</span></div>
      <div className={s.kpi}><strong>{sm.purchasedUsed ?? 0}</strong><span>{t("Paquetes utilizados")}</span></div>
    </div>
    <p className={s.muted}>{t("Al publicar un ciclo 360° se consume primero un ciclo incluido en el plan y después un paquete comprado con capacidad suficiente. Cada ciclo consume una sola vez.")}</p>
    <h3>{t("Paquetes grupales")}</h3>
    <ul className={s.list}>{packages.map(p => <li key={p.key}>
      <div><p className={s.name}>{p.name}</p><p className={s.muted}>{t("Hasta")} {p.capacity} {t("colaboradores evaluados (mínimo 12)")}</p></div>
      {p.priceId && checkout ? <BuyPackageButton organizationId={organizationId} packageKey={p.key} testMode={checkout === "test"} />
        : <span className={s.muted}>{t("Disponible cuando Garciloga habilite el precio de este paquete")}</span>}
    </li>)}</ul>
    {!!ledger?.length && <>
      <h3>{t("Historial de créditos")}</h3>
      <div className={s.tableWrap}><table className={s.table}>
        <thead><tr><th>{t("Fecha")}</th><th>{t("Movimiento")}</th><th>{t("Paquete")}</th><th>{t("Vigencia")}</th></tr></thead>
        <tbody>{ledger.map(l => <tr key={l.id}>
          <td>{new Date(l.created_at).toLocaleDateString(locale)}</td>
          <td>{t(({ purchase: "Compra", consume: "Consumo en ciclo", refund: "Reembolso", expire: "Vencimiento", adjustment: "Ajuste" } as Record<string, string>)[l.entry_kind] ?? l.entry_kind)} ({l.quantity > 0 ? "+" : ""}{l.quantity})</td>
          <td>{l.package_key ?? "—"}{l.capacity ? ` · ${l.capacity}` : ""}</td>
          <td>{l.valid_until ? new Date(l.valid_until).toLocaleDateString(locale) : "—"}</td>
        </tr>)}</tbody>
      </table></div>
    </>}
  </section>;
}
