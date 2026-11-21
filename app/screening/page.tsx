import Link from "next/link";
import { redirect } from "next/navigation";
import { localeContext } from "../../lib/localization/server";
import { peopleText } from "../../lib/people-intelligence/i18n";
import { CASE_STATUS_LABEL, CONSENT_LABEL } from "../../lib/screening/labels";
import { createServerSupabase } from "../../lib/supabase-server";
import { NewCaseForm } from "./new-case-form";
import s from "../desempeno/desempeno.module.css";

export default async function ScreeningPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  const { locale } = await localeContext();
  const t = (v: string) => peopleText(locale, v);
  const { empresa } = await searchParams;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: memberships } = await supabase.from("organization_memberships").select("organization_id")
    .eq("user_id", user.id).eq("active", true).in("role", ["owner", "admin"]);
  const licensed = await Promise.all((memberships ?? []).map(m => supabase.rpc("has_module_access", { p_org: m.organization_id, p_entitlement: "screening" })));
  const orgIds = (memberships ?? []).filter((_, i) => licensed[i]?.data === true).map(m => m.organization_id);
  const organizationId = orgIds.find(id => id === empresa) ?? orgIds[0];
  const { data: organizations } = await supabase.from("organizations").select("id,name").in("id", orgIds);
  const orgLabel = (id: string) => organizations?.find(o => o.id === id)?.name ?? t("Empresa");
  const { data: cases } = await supabase.from("screening_cases")
    .select("id,candidate_name,role_name,status,consent_state,created_at")
    .eq("organization_id", organizationId).order("created_at", { ascending: false }).limit(100);
  const fmt = (d: string) => new Date(d).toLocaleDateString(locale === "en" ? "en-US" : locale === "pt" ? "pt-BR" : locale === "fr" ? "fr-FR" : "es-MX", { day: "numeric", month: "short", year: "numeric" });

  return (
    <main className={s.page}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t("Selección")}</p>
        <header className="gx-heading"><h1>{t("Verificación de antecedentes")}</h1></header>
        <p className={s.lead}>{t("Verifica la información que aporta cada persona candidata solo después de su consentimiento. Garciloga no consulta autoridades ni terceros por ti: cada control lo revisa y documenta una persona de tu equipo.")}</p>
      </header>
      {orgIds.length > 1 && (
        <nav className={s.rowActions} aria-label={t("Seleccionar empresa")}>
          {orgIds.map(id => <Link key={id} className={s.link} href={"/screening?empresa=" + encodeURIComponent(id)}>{orgLabel(id)}</Link>)}
        </nav>
      )}
      <section className={s.panel}>
        <h2>{t("Nuevo caso")}</h2>
        <NewCaseForm organizationId={organizationId} />
      </section>
      <section className={s.panel}>
        <h2>{t("Casos")}</h2>
        {!(cases?.length) ? <p className={s.empty}>{t("Aún no hay casos.")}</p> : (
          <ul className={s.list}>
            {cases!.map(c => (
              <li key={c.id}>
                <div>
                  <p className={s.name}>{c.candidate_name}</p>
                  <p className={s.muted}>{c.role_name} · {fmt(c.created_at)}</p>
                </div>
                <div className={s.rowActions}>
                  <span className={s.badge}>{t(CASE_STATUS_LABEL[c.status] ?? c.status)}</span>
                  <span className={s.muted}>{t("Consentimiento")}: {t(CONSENT_LABEL[c.consent_state] ?? c.consent_state)}</span>
                  <Link className={s.link} href={`/screening/${c.id}`}>{t("Abrir →")}</Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
