import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { localeContext } from "../../lib/localization/server";
import { st } from "../../lib/screening/i18n";
import { screeningEnabled } from "../../lib/screening/feature";
import { COUNTRIES, WORKFLOW_LABEL, money } from "../../lib/screening/model";
import { dateLocale } from "../../lib/screening/server";
import { createServerSupabase } from "../../lib/supabase-server";
import { ActionForm } from "../screening/ui";
import { BuyCredits } from "../screening/buy-credits";
import { clientAnswerAction, clientRequestCaseAction } from "./actions";
import s from "../desempeno/desempeno.module.css";

export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type ClientPortal = {
  clientId: string; clientName: string; brand: { name: string; color: string | null; logo: string | null };
  canRequest: boolean; canDownload: boolean; canViewBilling: boolean; credits: number | null;
  packages: { id: string; name: string }[];
  cases: { id: string; ref: string; candidate: string; role: string; workflowStatus: string; consentState: string; dueAt: string | null; createdAt: string; progress: number;
    openClarifications: { id: string; question: string }[]; reports: { id: string; version: number; code: string; issuedAt: string }[] }[];
  usage: { kind: string; service: string | null; credits: number; amountCents: number | null; currency: string; status: string; createdAt: string }[] | null;
}[];

/** External client portal: each client sees only its own requests and authorized reports. */
export default async function ClientPortalPage({ searchParams }: { searchParams: Promise<{ cliente?: string; compra?: string }> }) {
  if (!screeningEnabled()) notFound();
  const { locale } = await localeContext();
  const t = (v: string) => st(locale, v);
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/portal-verificaciones");
  const { data } = await supabase.rpc("screening_client_portal");
  const portals = (data as ClientPortal | null) ?? [];
  const sp = await searchParams;
  const p = portals.find(x => x.clientId === sp.cliente) ?? portals[0];
  const dl = dateLocale(locale);
  if (!p) return (
    <main className={`${s.page} ${s.narrow}`}><section className={s.panel}><h1>{t("Portal de verificaciones")}</h1><p>{t("Tu cuenta no tiene acceso a ningún cliente. Pide una invitación a la empresa investigadora.")}</p></section></main>
  );
  return (
    <main className={s.page}>
      <header className={s.hero} style={p.brand.color ? { borderTop: `6px solid ${p.brand.color}` } : undefined}>
        {p.brand.logo && /^https:\/\//.test(p.brand.logo) && <img src={p.brand.logo} alt={p.brand.name} style={{ maxHeight: 48 }} referrerPolicy="no-referrer" />}
        <p className={s.eyebrow}>{p.brand.name}</p>
        <header className="gx-heading"><h1>{t("Portal de verificaciones")} · {p.clientName}</h1></header>
        {portals.length > 1 && <nav className={s.tags}>{portals.map(x => <Link key={x.clientId} className={x.clientId === p.clientId ? s.optionActive : s.option} href={"/portal-verificaciones?cliente=" + x.clientId}>{x.clientName}</Link>)}</nav>}
      </header>
      {p.canViewBilling && (
        <section className={s.kpis}>
          <div className={s.kpi}><span className={s.num}>{p.credits ?? 0}</span><span className={s.muted}>{t("Créditos disponibles")}</span></div>
          <div className={s.kpi}><span className={s.num}>{p.cases.length}</span><span className={s.muted}>{t("Solicitudes")}</span></div>
          <div className={s.kpi}><span className={s.num}>{p.cases.filter(c => c.workflowStatus === "completed").length}</span><span className={s.muted}>{t("Finalizadas")}</span></div>
        </section>
      )}
      {p.canViewBilling && <BuyCredits locale={locale} dl={dl} clients={[{ id: p.clientId, label: p.clientName }]} from="portal" notice={sp.compra} />}
      {p.canRequest && (
        <section className={s.panel}>
          <h2>{t("Solicitar investigación")}</h2>
          {!p.packages.length ? <p className={s.empty}>{t("La empresa investigadora aún no te asignó paquetes de verificación.")}</p> : (
            <ActionForm action={clientRequestCaseAction} submit="Solicitar" hidden={{ clientId: p.clientId }} fields={[
              { name: "name", label: "Nombre de la persona candidata", required: true, max: 160 },
              { name: "email", label: "Correo", type: "email", required: true, max: 254 },
              { name: "role", label: "Puesto", required: true, max: 160 },
              { name: "country", label: "País", type: "select", options: COUNTRIES.map(c => ({ id: c.code, label: c.name })) },
              { name: "packageId", label: "Paquete", type: "select", required: true, options: p.packages.map(x => ({ id: x.id, label: x.name })) },
              { name: "externalRef", label: "Tu referencia interna (opcional)", max: 80 },
            ]} />
          )}
          <p className={s.muted}>{t("Para cargas masivas, envía tu archivo a la empresa investigadora: la importación valida datos y detecta duplicados.")}</p>
        </section>
      )}
      <section className={s.panel}>
        <h2>{t("Tus solicitudes")}</h2>
        {!p.cases.length ? <p className={s.empty}>{t("Aún no hay solicitudes.")}</p> : (
          <ul className={s.list}>
            {p.cases.map(c => (
              <li key={c.id}>
                <div>
                  <p className={s.name}>{c.candidate} · {c.role} <span className={s.tag}>{c.ref}</span></p>
                  <p className={s.muted}>{t(WORKFLOW_LABEL[c.workflowStatus] ?? c.workflowStatus)} · {c.progress}% · {t("Fecha estimada")}: {c.dueAt ? new Date(c.dueAt).toLocaleDateString(dl) : "—"}</p>
                  <div className={s.track}><div className={s.fill} style={{ width: c.progress + "%" }} /></div>
                  {c.openClarifications.map(q => (
                    <div key={q.id}><p><strong>{t("Aclaración solicitada")}:</strong> {q.question}</p>
                      <ActionForm action={clientAnswerAction} submit="Responder" hidden={{ clarificationId: q.id }} fields={[{ name: "text", label: "Respuesta", type: "textarea", required: true, max: 2000 }]} /></div>
                  ))}
                </div>
                <div className={s.rowActions}>
                  {p.canDownload && c.reports.map(r => <a key={r.id} className={s.link} href={`/api/screening/report/${r.id}`}>{t("Informe")} v{r.version} ({r.code})</a>)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {p.canViewBilling && p.usage && (
        <section className={s.panel}>
          <h2>{t("Consumos e historial de servicios")}</h2>
          <ul className={s.list}>{p.usage.map((u, i) => <li key={i}><span>{new Date(u.createdAt).toLocaleDateString(dl)} · {u.service ?? u.kind}</span><span className={s.muted}>{u.credits ? `${u.credits} ${t("créditos")}` : money(u.amountCents, u.currency, dl)} · {u.status}</span></li>)}</ul>
          <p className={s.muted}>{t("Las facturas fiscales las emite la empresa investigadora.")}</p>
        </section>
      )}
    </main>
  );
}
