import LocalizedServer from "../../../components/localization/server";
import {serverTranslator,localeContext} from "../../../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../../../lib/localization/shared";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminSupabase } from "../../../../lib/admin";
import { companyContext } from "../../../../lib/company-server";
import { Button, Select } from "../../../ui";
import { departmentRows, previousPeriod, rotationDelta, rotationPeriod, summarizeRotationReadModel, type RotationPeriod, type RotationSummary } from "../../../../lib/workforce/rotation-report.mjs";
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import "../team-governance.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rotación de personal", robots: { index: false, follow: false } };

const monthLabel = (month: string, tag: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString(tag, { month: "long", year: "numeric", timeZone: "UTC" });
/** Last 24 months (newest first) plus the selected one, as YYYY-MM values for the period form. */
const monthOptions = (today: string, selected?: string | null, tag="es-MX") => {
  const [y, m] = today.slice(0, 7).split("-").map(Number);
  const out: { id: string; label: string }[] = [];
  for (let i = 0; i < 24; i++) { const d = new Date(Date.UTC(y, m - 1 - i, 1)); const id = d.toISOString().slice(0, 7); out.push({ id, label: monthLabel(id, tag) }); }
  if (selected && !out.some(o => o.id === selected)) { out.push({ id: selected, label: monthLabel(selected, tag) }); }
  return out;
};
const pct = (n: number | null | undefined,tag="es-MX") => n == null ? "—" : `${n.toLocaleString(tag, { maximumFractionDigits: 1 })} %`;
const num = (n: number,tag="es-MX") => n.toLocaleString(tag, { maximumFractionDigits: 1 });
const lastDay = (p: RotationPeriod) => new Date(Date.parse(p.to) - 86_400_000).toISOString().slice(0, 10);
const periodName = (p: RotationPeriod,tag="es-MX") => {
  if (p.month) { return monthLabel(p.month, tag); }
  return `${p.from} ${tag.startsWith("es") ? "al" : "–"} ${lastDay(p)}`;
};
const REASONS: Record<string, string> = {
  MEMBERS_WITHOUT_CONTRACT: "Hay personas activas sin expediente laboral vigente, así que la plantilla está incompleta.",
  HEADCOUNT_NOT_RECONCILED: "La plantilla inicial más altas y reingresos, menos bajas, no coincide con la plantilla final.",
  NO_DATA: "No fue posible leer el expediente laboral.",
};

export default async function RotacionPage({ params, searchParams }: {
  params: Promise<{ organizationId: string }>;
  searchParams: Promise<{ mes?: string; desde?: string; hasta?: string }>;
}) {
  const t=await serverTranslator(),{locale}=await localeContext();
  const { organizationId: org } = await params;
  const session = await companyContext(org);
  if (!session?.manager) notFound();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const period = rotationPeriod(await searchParams, today);
  const admin = createAdminSupabase();
  const read = async (p: RotationPeriod) => {
    const { data, error } = await admin.rpc("hr_workforce_rotation", { p_org: org, p_actor: session.user.id, p_from: p.from, p_to: p.to });
    return error ? null : data;
  };
  const before = period ? previousPeriod(period) : null;
  const [model, prevModel] = period && before ? await Promise.all([read(period), read(before)]) : [null, null];
  const current: RotationSummary = period ? summarizeRotationReadModel(org, period, model) : { status: "UNAVAILABLE", reason: "INVALID_PERIOD" };
  const previous: RotationSummary = before ? summarizeRotationReadModel(org, before, prevModel) : { status: "UNAVAILABLE", reason: "INVALID_PERIOD" };
  const delta = rotationDelta(current, previous);
  const departments = departmentRows(model);
  const missing = Number((model as { activeMembersWithoutContract?: number } | null)?.activeMembersWithoutContract ?? 0);

  return <LocalizedServer><main className="wrap team-development-page gx-page gds-app team-governance team-rotation">
    <header className="gx-heading gds-app-heading-row"><div>
      <p className="gx-eyebrow" translate="no">{session.company.name}</p>
      <h1>Rotación de personal</h1>
      <p>Bajas, altas y reingresos del periodo según el expediente laboral de cada persona.</p>
    </div></header>
    <nav className="team-governance-nav" aria-label="Navegación"><Link href={`/teams/${org}/licenses`}>← Licencias y bajas</Link></nav>

    <form className="card gds-toolbar" method="get" aria-label="Periodo">
      <Select label="Mes" name="mes" defaultValue={period?.month ?? today.slice(0, 7)} options={monthOptions(today, period?.month, LANGUAGE_TAGS[locale])} />
      <Button variant="secondary" type="submit">Ver periodo</Button>
      <p className="muted">También puedes usar un rango de hasta 366 días con <code>?desde=AAAA-MM-DD&amp;hasta=AAAA-MM-DD</code>.</p>
    </form>

    {!period ? <section className="card" role="alert"><p>El periodo no es válido. Elige un mes o un rango de hasta 366 días.</p></section> : <>
      <section className="card" aria-labelledby="resumen-rotacion">
        <h2 id="resumen-rotacion">Resumen de {periodName(period,LANGUAGE_TAGS[locale])}</h2>
        {current.status === "AVAILABLE" ? <div className="gds-kpis">
          <div className="card gds-kpi"><span className="gds-kpi-label">Rotación</span><strong className="gds-kpi-value">{pct(current.rotationPercent,LANGUAGE_TAGS[locale])}</strong></div>
          <div className="card gds-kpi"><span className="gds-kpi-label">Bajas</span><strong className="gds-kpi-value">{current.departures}</strong></div>
          <div className="card gds-kpi"><span className="gds-kpi-label">Altas</span><strong className="gds-kpi-value">{current.hires}</strong></div>
          <div className="card gds-kpi"><span className="gds-kpi-label">Reingresos</span><strong className="gds-kpi-value">{current.rehires}</strong></div>
          <div className="card gds-kpi"><span className="gds-kpi-label">Plantilla promedio</span><strong className="gds-kpi-value">{num(current.averageHeadcount,LANGUAGE_TAGS[locale])}</strong></div>
        </div> : <div role="status">
          <p><strong>Rotación no disponible.</strong> {REASONS[current.reason] ?? "Los datos del periodo están incompletos."} No se muestra 0 % para no ocultar el faltante.</p>
          {missing > 0 && <p>Personas activas sin expediente vigente: <strong>{missing}</strong>. Regístralo desde la ficha de cada persona con «Abrir contratos y documentos».</p>}
        </div>}
        <p>Comparado con <span translate="no">{before ? periodName(before,LANGUAGE_TAGS[locale]) : t("el periodo anterior")}</span>: {delta == null ? "sin comparación (alguno de los dos periodos no está disponible)." : `${delta > 0 ? "+" : ""}${num(delta,LANGUAGE_TAGS[locale])} puntos (antes ${pct(previous.status === "AVAILABLE" ? previous.rotationPercent : null,LANGUAGE_TAGS[locale])}).`}</p>
      </section>

      <section className="card" aria-labelledby="como-se-calcula">
        <h2 id="como-se-calcula">Cómo se calcula</h2>
        <p><strong>Rotación = bajas del periodo ÷ plantilla promedio × 100</strong>, donde plantilla promedio = (plantilla inicial + plantilla final) ÷ 2.</p>
        <ul>
          <li>Plantilla inicial: expedientes vigentes al empezar el {period.from}. Plantilla final: vigentes al terminar el {lastDay(period)}.</li>
          <li>Alta: un expediente que empieza en el periodo. Reingreso: igual, pero la persona ya tuvo un expediente anterior en la empresa.</li>
          <li>Baja: un expediente cuya fecha de término cae en el periodo. Los borradores no cuentan.</li>
          <li>Los cambios de puesto, sucursal o departamento dentro del mismo expediente no son rotación.</li>
          <li>Se comprueba que inicial + altas + reingresos − bajas = final; si no cuadra, el dato se marca como no disponible.</li>
        </ul>
        {current.status === "AVAILABLE" && <p className="muted">Este periodo: inicial {current.openingHeadcount} + altas {current.hires} + reingresos {current.rehires} − bajas {current.departures} = final {current.closingHeadcount}.</p>}
      </section>

      <section className="card" aria-labelledby="por-departamento">
        <h2 id="por-departamento">Por departamento</h2>
        <p className="muted">Cada expediente cuenta en el departamento de su versión vigente al cierre del periodo o en su fecha de baja.</p>
        {departments.length === 0 ? <p>No hay expedientes en este periodo.</p> : <div className="vivo-table-scroll" tabIndex={0} role="region" aria-label="Rotación por departamento"><table>
          <thead><tr><th scope="col">Departamento</th><th scope="col">Inicial</th><th scope="col">Altas</th><th scope="col">Reingresos</th><th scope="col">Bajas</th><th scope="col">Final</th><th scope="col">Rotación</th></tr></thead>
          <tbody>{departments.map(d => <tr key={d.name}><th translate="no" scope="row">{d.name}</th><td>{d.openingHeadcount}</td><td>{d.hires}</td><td>{d.rehires}</td><td>{d.departures}</td><td>{d.closingHeadcount}</td><td>{current.status === "AVAILABLE" ? pct(d.rotationPercent,LANGUAGE_TAGS[locale]) : "—"}</td></tr>)}</tbody>
        </table></div>}
      </section>
    </>}
  </main></LocalizedServer>;
}
