import LocalizedServer from "../components/localization/server";
import {localeContext} from "../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../lib/localization/shared";
import Link from "next/link";
import {notFound} from "next/navigation";
import {offboardingActor, listRuns, manageablePeople} from "../../lib/offboarding/server";
import {documentsPageContext} from "../../lib/employee-documents/page-context";
import {StartForm} from "./start-form";
import s from "../documentos/documentos.module.css";
import o from "./offboarding.module.css";

export const dynamic = "force-dynamic";
const fmtDay = (day: string,tag="es-MX") => new Date(day + "T12:00:00Z").toLocaleDateString(tag, {day: "numeric", month: "short", year: "numeric", timeZone: "UTC"});
const STATUS = {OPEN: "Abierta", COMPLETED: "Cerrada", CANCELLED: "Cancelada"} as const;

/** Checklists de salida: quien gestiona bajas ve y crea; la persona ve el suyo solo si se lo compartieron. */
export default async function OffboardingPage({searchParams}: {searchParams: Promise<{empresa?: string}>}) {
  const {locale}=await localeContext();
  const {empresa} = await searchParams;
  const ctx = await documentsPageContext(empresa);
  if (!ctx) notFound();
  const actor = await offboardingActor(null, ctx.organizationId, {mutating: false});
  if ("error" in actor) notFound();
  const [runs, people] = await Promise.all([listRuns(actor), manageablePeople(actor)]);
  const canManage = Array.isArray(people) && people.length > 0;
  // Quien no es admin ni líder y no tiene una salida compartida no tiene nada que ver aquí.
  if (Array.isArray(runs) && !runs.length && !ctx.isAdmin && !ctx.isLeader) notFound();
  const org = encodeURIComponent(ctx.organizationId);
  const ordered = Array.isArray(runs) ? [...runs].sort((a, b) => (a.status === "OPEN" ? 0 : 1) - (b.status === "OPEN" ? 0 : 1) || a.lastDay.localeCompare(b.lastDay)) : [];
  return <LocalizedServer><main className={s.page}>
    <section className={s.hero}>
      <p className={s.eyebrow}>GARCILOGA · PERSONAS</p>
      <h1>Checklist de salida</h1>
      <p className={s.lead}>Que ninguna salida deje cabos sueltos: equipo, accesos, traspaso, entrevista de salida y finiquito, cada uno con responsable y fecha.</p>
      <div className={s.heroActions}>
        {canManage || ctx.isAdmin ? <Link className={s.ghostOnDark} href={"/teams/" + org + "/licenses"}>Bajas de asientos</Link> : null}
        <Link className={s.ghostOnDark} href={"/documentos?empresa=" + org}>Mi archivero</Link>
      </div>
    </section>
    {canManage && Array.isArray(people)
      ? <section className={s.panel}><StartForm org={ctx.organizationId} people={people}/></section>
      : (ctx.isAdmin || ctx.isLeader) && Array.isArray(people) && <section className={s.panel}>
          <p className={s.muted}>Todavía no puedes gestionar la salida de nadie. Un admin puede darte la concesión de bajas sobre tu equipo.</p></section>}
    <section className={s.panel} aria-label="Salidas">
      <h2>Salidas</h2>
      {!Array.isArray(runs)
        ? <p role="alert" className={s.muted}>No pudimos cargar las salidas. No se muestra nada incompleto.</p>
        : !ordered.length ? <div className={s.empty}>Aún no hay checklists de salida.</div>
        : <ul className={s.people}>{ordered.map(r => <li key={r.id}>
            <Link className={o.runCard} href={"/offboarding/" + encodeURIComponent(r.id) + "?empresa=" + org}>
              <span className={o.runMain}>
                {r.mode === "SELF" ? <b>Mi checklist de salida</b> : <b translate="no">{r.subjectName}</b>}
                <small>Último día: {fmtDay(r.lastDay,LANGUAGE_TAGS[locale])} · {r.progress.done + r.progress.skipped} de {r.progress.total} tareas</small>
                <span className={o.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={r.progress.percent} aria-label={"Avance " + r.subjectName}><span style={{width: r.progress.percent + "%"}}/></span>
              </span>
              <span className={o.runSide}>
                <span className={r.status === "OPEN" ? s.pillLock : s.pillHidden}>{STATUS[r.status]}</span>
                {r.overdue > 0 && r.status === "OPEN" && <span className={s.pillWarn}>{r.overdue} {r.overdue === 1 ? "vencida" : "vencidas"}</span>}
                {r.mode === "MANAGE" && !r.subjectVisible && r.status === "OPEN" && <span className={s.pillHidden}>En preparación</span>}
              </span>
            </Link>
          </li>)}</ul>}
    </section>
  </main></LocalizedServer>;
}
