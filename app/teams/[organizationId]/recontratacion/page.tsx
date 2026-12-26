import LocalizedServer from "../../../components/localization/server";
import {serverTranslator,localeContext} from "../../../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../../../lib/localization/shared";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminSupabase } from "../../../../lib/admin";
import { companyContext } from "../../../../lib/company-server";
import { REHIRE_MESSAGES } from "../../../../lib/workforce/rehire.mjs";
import { Button, DatePicker, Select, TextField } from "../../../ui";
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import "../team-governance.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Recontratación", robots: { index: false, follow: false } };

const PAGE = 50;
const ROLE: Record<string, string> = { learner: "Colaborador", supervisor: "Supervisor", manager: "Gerente", admin: "Administrador" };
const day = (iso: string | null | undefined,tag="es-MX") => iso ? new Date(iso).toLocaleDateString(tag, { dateStyle: "medium", timeZone: "America/Mexico_City" }) : "—";
const dateOnly = (d: string | null,tag="es-MX") => d ? new Date(d + "T12:00:00Z").toLocaleDateString(tag, { dateStyle: "medium", timeZone: "UTC" }) : "—";

export default async function RecontratacionPage({ params, searchParams }: {
  params: Promise<{ organizationId: string }>;
  searchParams: Promise<{ result?: string; pagina?: string; q?: string }>;
}) {
  const t=await serverTranslator(),{locale}=await localeContext();
  const { organizationId: org } = await params;
  const session = await companyContext(org);
  if (!session?.manager) notFound();
  const { result, pagina, q } = await searchParams;
  const page = Math.max(0, Math.min(1000, Number.parseInt(pagina ?? "0", 10) || 0));
  const search = typeof q === "string" ? q.trim().slice(0, 80) : "";
  const admin = createAdminSupabase();

  let former = admin.from("organization_memberships").select("user_id,display_name,role", { count: "exact" })
    .eq("organization_id", org).eq("active", false).neq("role", "owner").order("display_name").order("user_id")
    .range(page * PAGE, page * PAGE + PAGE - 1);
  if (search) former = former.ilike("display_name", `%${search.replace(/[%_\\,()]/g, " ")}%`);
  const [{ data: people, count, error }, { data: pending }] = await Promise.all([
    former,
    admin.from("company_rehires").select("id,user_id,contract_start,job_title,role,created_at").eq("organization_id", org).eq("status", "PENDING").order("created_at", { ascending: false }).limit(100),
  ]);
  const ids = (people ?? []).map(p => p.user_id);
  const [{ data: departures }, { data: contracts }] = ids.length ? await Promise.all([
    admin.from("company_seat_events").select("target_id,created_at").eq("organization_id", org).eq("action", "offboarded").in("target_id", ids).order("created_at", { ascending: false }),
    admin.from("hr_employee_contracts").select("user_id,started_on,ended_on,contract_status").eq("organization_id", org).in("user_id", ids).neq("contract_status", "DRAFT").order("started_on", { ascending: false }),
  ]) : [{ data: [] }, { data: [] }];
  const lastDeparture = new Map<string, string>();
  for (const d of departures ?? []) if (d.target_id && !lastDeparture.has(d.target_id)) lastDeparture.set(d.target_id, d.created_at);
  const history = new Map<string, { started_on: string; ended_on: string | null }[]>();
  for (const c of contracts ?? []) history.set(c.user_id, [...(history.get(c.user_id) ?? []), c]);
  const pendingBy = new Map((pending ?? []).map(r => [r.user_id, r]));
  const names = new Map((people ?? []).map(p => [p.user_id, p.display_name]));
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const total = count ?? 0;

  return <LocalizedServer><main className="wrap team-development-page gx-page gds-app team-governance team-rehire">
    <header className="gx-heading gds-app-heading-row"><div>
      <p className="gx-eyebrow" translate="no">{session.company.name}</p>
      <h1>Recontratación</h1>
      <p>Recontratar conserva la misma cuenta, ficha de asistencia e historial de la persona. Se le envía una invitación a su correo verificado; al aceptarla vuelve con el rol elegido, sin equipos ni reportes directos, y se abre un contrato nuevo en su expediente desde la fecha de inicio. Usa una licencia disponible.</p>
    </div></header>
    <nav className="team-governance-nav" aria-label="Navegación"><Link href={`/teams/${org}/licenses`}>← Licencias y bajas</Link></nav>
    {result && <p role="status" className="gds-callout">{REHIRE_MESSAGES[result] ?? REHIRE_MESSAGES.failed}</p>}

    {(pending ?? []).length > 0 && <section className="card" aria-labelledby="pendientes">
      <h2 id="pendientes">Recontrataciones pendientes de aceptar</h2>
      <ul>{(pending ?? []).map(r => <li key={r.id}>
        <strong translate="no">{names.get(r.user_id) ?? t("Exempleado")}</strong> · <span translate="no">{r.job_title}</span> · {ROLE[r.role]} · inicio {dateOnly(r.contract_start,LANGUAGE_TAGS[locale])} · solicitada {day(r.created_at,LANGUAGE_TAGS[locale])}{" "}
        <form method="post" action="/api/company/rehire">
          <input type="hidden" name="organization_id" value={org} /><input type="hidden" name="action" value="cancel" /><input type="hidden" name="rehire_id" value={r.id} />
          <Button variant="secondary" type="submit">Cancelar recontratación</Button>
        </form>
      </li>)}</ul>
    </section>}

    <section className="card" aria-labelledby="exempleados">
      <h2 id="exempleados">Exempleados ({total})</h2>
      <form method="get" className="gds-toolbar" role="search"><TextField label="Buscar por nombre" name="q" defaultValue={search} maxLength={80} /><Button variant="secondary" type="submit">Buscar</Button></form>
      {error ? <p role="alert">No fue posible cargar a los exempleados.</p> : (people ?? []).length === 0 ? <p>No hay exempleados{search ? " con ese nombre" : ""}.</p> :
        <ul className="gds-row-list">{(people ?? []).map(p => {
          const periods = history.get(p.user_id) ?? [];
          const waiting = pendingBy.get(p.user_id);
          return <li key={p.user_id}>
            <p><strong translate="no">{p.display_name}</strong> · último rol {ROLE[p.role] ?? p.role} · última baja {day(lastDeparture.get(p.user_id),LANGUAGE_TAGS[locale])}</p>
            <p className="muted">Expediente: {periods.length === 0 ? "sin contratos registrados" : periods.map(c => `${dateOnly(c.started_on,LANGUAGE_TAGS[locale])} – ${c.ended_on ? dateOnly(c.ended_on,LANGUAGE_TAGS[locale]) : "abierto"}`).join(" · ")}{" "}
              <Link href={`/teams/${org}/person/${p.user_id}/contracts`}>Abrir contratos y documentos</Link></p>
            {waiting ? <p>Recontratación pendiente desde {day(waiting.created_at,LANGUAGE_TAGS[locale])}.</p> :
              <form method="post" action="/api/company/rehire" className="gds-stack-form">
                <input type="hidden" name="organization_id" value={org} /><input type="hidden" name="action" value="start" /><input type="hidden" name="user_id" value={p.user_id} />
                <DatePicker label="Fecha de inicio" name="start_date" isRequired defaultValue={today} />
                <TextField label="Puesto" name="job_title" isRequired minLength={2} maxLength={160} />
                <Select label="Rol al volver" name="role" defaultValue="learner" options={[{ id: "learner", label: t("Colaborador") }, { id: "supervisor", label: t("Supervisor") }, { id: "manager", label: t("Gerente") }]} />
                <Button type="submit">Recontratar</Button>
              </form>}
          </li>;
        })}</ul>}
      <nav className="team-governance-nav" aria-label="Paginación">{page > 0 && <Link href={`?pagina=${page - 1}${search ? `&q=${encodeURIComponent(search)}` : ""}`}>Anterior</Link>}{" "}
        {(page + 1) * PAGE < total && <Link href={`?pagina=${page + 1}${search ? `&q=${encodeURIComponent(search)}` : ""}`}>Siguiente</Link>}</nav>
    </section>
  </main></LocalizedServer>;
}
