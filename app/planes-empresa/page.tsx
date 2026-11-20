import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { localeContext } from "../../lib/localization/server";
import { peopleText } from "../../lib/people-intelligence/i18n";
import { planTestCheckoutEnabled, PURCHASABLE_PLANS } from "../../lib/commercial/plan-test-checkout-server";
import { createServerSupabase } from "../../lib/supabase-server";
import { PlanCheckoutForm } from "./plan-checkout-form";
import s from "../desempeno/desempeno.module.css";

export const dynamic = "force-dynamic";

export default async function CompanyPlansPage({ searchParams }: { searchParams: Promise<{ empresa?: string; pago?: string }> }) {
  if (!planTestCheckoutEnabled()) notFound();
  const { locale } = await localeContext();
  const t = (v: string) => peopleText(locale, v);
  const { empresa, pago } = await searchParams;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: memberships } = await supabase.from("organization_memberships").select("organization_id")
    .eq("user_id", user.id).eq("active", true).in("role", ["owner", "admin"]);
  const orgIds = (memberships ?? []).map(m => m.organization_id);
  if (!orgIds.length) notFound();
  const organizationId = orgIds.find(id => id === empresa) ?? orgIds[0];
  const [{ data: orgs }, { data: plans }, { data: contract }, { data: ents }] = await Promise.all([
    supabase.from("organizations").select("id,name").in("id", orgIds),
    supabase.from("commercial_plan_catalog").select("plan_key,label,proposed_annual_monthly_mxn,included_360_cycles_per_year,review_modes,min_seats").in("plan_key", [...PURCHASABLE_PLANS]),
    supabase.from("organization_contracts").select("plan_name,seat_limit,valid_until,active").eq("organization_id", organizationId).maybeSingle(),
    supabase.from("commercial_plan_entitlements").select("plan_key,entitlement_key"),
  ]);
  const orgLabel = (id: string) => orgs?.find(o => o.id === id)?.name ?? t("Empresa");
  const ordered = PURCHASABLE_PLANS.map(k => plans?.find(p => p.plan_key === k)).filter(Boolean) as NonNullable<typeof plans>;
  const MODULE: Record<string, string> = { time_off: "Ausencias", time_tracking: "Control horario", performance_reviews: "Evaluaciones", screening: "Verificación de antecedentes", learning: "Prisma", academy: "Academia", talent: "Talent" };
  const own = (k: string) => (ents ?? []).filter(e => e.plan_key === k).map(e => t(MODULE[e.entitlement_key] ?? e.entitlement_key));
  const money = (v: number) => new Intl.NumberFormat(locale === "en" ? "en-US" : locale === "pt" ? "pt-BR" : locale === "fr" ? "fr-FR" : "es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(v);
  const active = contract?.active && new Date(contract.valid_until) > new Date();

  return (
    <main className={s.page}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t("Planes de empresa")}</p>
        <header className="gx-heading"><h1>{t("Elige el plan de tu empresa")}</h1></header>
        <p className={s.lead}>{t("Modo de prueba de Stripe: no se realiza ningún cargo real. Cada plan incluye todo lo del anterior; lo incluido no se vuelve a cobrar.")}</p>
        {pago === "ok" && <p className={s.ok} role="status">{t("Pago de prueba recibido. El plan se activa en cuanto Stripe lo confirma.")}</p>}
        {pago === "cancelado" && <p className={s.muted} role="status">{t("Pago cancelado: no se hizo ningún cambio.")}</p>}
      </header>
      {orgIds.length > 1 && (
        <nav className={s.rowActions} aria-label={t("Seleccionar empresa")}>
          {orgIds.map(id => <Link key={id} className={s.link} href={"/planes-empresa?empresa=" + encodeURIComponent(id)}>{orgLabel(id)}</Link>)}
        </nav>
      )}
      <section className={s.panel}>
        <h2>{t("Plan actual")}</h2>
        <p>{active ? `${ordered.find(p => p.plan_key === contract!.plan_name)?.label ?? contract!.plan_name} · ${contract!.seat_limit} ${t("licencias")}` : t("Sin plan de pago activo")}</p>
      </section>
      <section className={s.grid2}>
        {ordered.map(p => (
          <div key={p.plan_key} className={s.panel}>
            <h2>{p.label}</h2>
            <p className={s.num}>{money(Number(p.proposed_annual_monthly_mxn))} {t("por licencia al mes, facturado anual, más IVA")}</p>
            {own(p.plan_key).length > 0 && <p className={s.muted}>{t("Agrega")}: {own(p.plan_key).join(", ")}</p>}
            <p className={s.muted}>{t("Evaluaciones")}: {((p.review_modes ?? []) as string[]).map((m: string) => m + "°").join(" · ")}{p.included_360_cycles_per_year > 0 ? ` · ${p.included_360_cycles_per_year} ${t("ciclo(s) 360° de grupo incluidos al año (mínimo 12 personas)")}` : ""}</p>
            <PlanCheckoutForm organizationId={organizationId} plan={p.plan_key} minSeats={Math.max(5, p.min_seats)} current={active && contract!.plan_name === p.plan_key} />
          </div>
        ))}
      </section>
    </main>
  );
}
