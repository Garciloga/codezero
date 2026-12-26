import LocalizedServer from "../../components/localization/server";
import {localeContext} from "../../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../../lib/localization/shared";
import Link from "next/link";
import {notFound} from "next/navigation";
import {offboardingActor, loadRun} from "../../../lib/offboarding/server";
import {documentsPageContext} from "../../../lib/employee-documents/page-context";
import {RunClient} from "./run-client";
import {createServerSupabase} from "../../../lib/supabase-server";
import {EmployeeChecklistClient} from "../../inventario/employee-checklist-client";
import s from "../../documentos/documentos.module.css";

export const dynamic = "force-dynamic";
const fmtDay = (day: string,tag="es-MX") => new Date(day + "T12:00:00Z").toLocaleDateString(tag, {day: "numeric", month: "long", year: "numeric", timeZone: "UTC"});

/** Una salida. Sin acceso (otro equipo, no compartida con la persona, o no existe) responde igual: 404. */
export default async function SalidaPage({params, searchParams}: {params: Promise<{runId: string}>; searchParams: Promise<{empresa?: string}>}) {
  const {locale}=await localeContext();
  const [{runId}, {empresa}] = await Promise.all([params, searchParams]);
  const ctx = await documentsPageContext(empresa);
  if (!ctx) notFound();
  const actor = await offboardingActor(null, ctx.organizationId, {mutating: false});
  if ("error" in actor) notFound();
  const run = await loadRun(actor, runId);
  if (run === null) notFound();
  const org = encodeURIComponent(ctx.organizationId);
  // Inventory Assets: only for company admins with the module; the RPC re-checks role, licence and location.
  const inventoryAssets = !("error" in run) && run.mode === "MANAGE" && ctx.isAdmin
    ? (await (await createServerSupabase()).rpc("inventory_module_access", {p_org: ctx.organizationId, p_scope: "assets"})).data === true : false;
  return <LocalizedServer><main className={s.page}>
    <section className={s.hero}>
      <p className={s.eyebrow}>GARCILOGA · PERSONAS</p>
      {"error" in run ? <h1>Checklist de salida</h1> : <h1>{run.mode === "SELF" ? "Mi checklist de salida" : "Salida de " + run.subjectName}</h1>}
      {!("error" in run) && <p className={s.lead}>Último día de trabajo: {fmtDay(run.lastDay,LANGUAGE_TAGS[locale])}.{run.mode === "MANAGE" && !run.subjectVisible && run.status === "OPEN" ? " En preparación: la persona todavía no lo ve." : ""}</p>}
      <div className={s.heroActions}>
        <Link className={s.ghostOnDark} href={"/offboarding?empresa=" + org}>Todas las salidas</Link>
        {!("error" in run) && run.mode === "MANAGE" && <Link className={s.ghostOnDark} href={"/documentos/persona/" + encodeURIComponent(run.subjectId) + "?empresa=" + org}>Archivero de la persona</Link>}
        {!("error" in run) && run.mode === "SELF" && <Link className={s.ghostOnDark} href={"/documentos?empresa=" + org}>Mi archivero</Link>}
      </div>
    </section>
    {"error" in run
      ? <section className={s.panel} role="alert"><h2>No pudimos cargar esta salida</h2><p className={s.muted}>Inténtalo de nuevo en unos minutos. No se muestra nada incompleto.</p></section>
      : <RunClient org={ctx.organizationId} run={run}/>}
    {!("error" in run) && inventoryAssets && <section className={s.panel}><EmployeeChecklistClient organizationId={ctx.organizationId} employeeId={run.subjectId} mode="offboarding"/><p className={s.muted}><Link href={"/inventario?empresa=" + org}>Abrir Inventory 360° para registrar devoluciones</Link></p></section>}
  </main></LocalizedServer>;
}
