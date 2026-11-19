import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { createServerSupabase } from "../../lib/supabase-server";
import { SCREENING_CASE_STATUS } from "../../lib/screening/feature";
import { NewCaseForm } from "./new-case-form";
import s from "./screening.module.css";

export const metadata = { title: "Screening Background", robots: { index: false, follow: false } };

export default async function ScreeningPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  const { empresa } = await searchParams;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: memberships } = await supabase.from("organization_memberships")
    .select("organization_id").eq("user_id", user.id).eq("active", true).in("role", ["owner", "admin"]);
  const access = await Promise.all((memberships ?? []).map(m =>
    supabase.rpc("has_module_access", { p_org: m.organization_id, p_entitlement: "screening_background" })));
  const orgs = (memberships ?? []).filter((_, i) => access[i]?.data === true).map(m => m.organization_id);
  if (!orgs.length) notFound();
  const cookieOrg = (await cookies()).get("codezero_organization")?.value;
  const org = orgs.find(id => id === empresa) ?? orgs.find(id => id === cookieOrg) ?? orgs[0];
  const { data: cases } = await supabase.from("screening_cases")
    .select("id,candidate_name,role_name,status,consent_state,created_at")
    .eq("organization_id", org).order("created_at", { ascending: false }).limit(50);

  return <main className={s.page}>
    <header>
      <h1>Screening Background</h1>
      <p className={s.muted}>Verificación de información que la persona candidata aporta con su consentimiento explícito. Garciloga no consulta portales oficiales ni bases de datos por su cuenta: cada control lo revisa una persona de tu equipo.</p>
    </header>
    <section className={s.panel} aria-labelledby="new-h">
      <h2 id="new-h">Nuevo caso</h2>
      <NewCaseForm organizationId={org} />
    </section>
    <section className={s.panel} aria-labelledby="cases-h">
      <h2 id="cases-h">Casos</h2>
      {(cases ?? []).length === 0 ? <p className={s.muted}>Aún no hay casos.</p>
        : <ul className={s.list}>{(cases ?? []).map(c => <li key={c.id} className={s.row}>
            <Link href={`/screening/${c.id}`}>{c.candidate_name} · {c.role_name}</Link>
            <span className={s.muted}>{SCREENING_CASE_STATUS[c.status] ?? c.status} · {new Date(c.created_at).toLocaleDateString("es-MX")}</span>
          </li>)}</ul>}
    </section>
  </main>;
}
